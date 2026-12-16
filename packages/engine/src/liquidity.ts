/**
 * Market liquidity (player feedback: "the stock market must have liquidity.
 * AI people should be able to buy shares to avoid companies losing money").
 *
 * Before this note a listed share traded against a passive pool: a sale
 * always "filled" at the last price, nudged the price down up to 10% with
 * nothing pushing it back until the month end, buyers were capped at a tenth
 * of the float a month, and the month's price chased a model that left out
 * the company's cash (so a new listing drifted down by its own float).
 *
 * With the note (LIQUIDITY_NOTE), every listing has AI market participants:
 *
 *  - Market makers quote a bid and an ask around a fair value worked out
 *    from fundamentals (revenue, growth, profit, the sector's multiple, net
 *    cash), blended with the valuation model so nothing jumps on the switch.
 *  - The spread is tight for large companies (0.1% for $500m and up) and
 *    wide for small ones (3% under $1m).
 *  - Depth is a typical day's volume (half a percent of market value),
 *    deeper for the side that leans against the market makers' inventory or
 *    against a price that has run away from fair value.
 *  - An order walks the book in tranches with square-root price impact: the
 *    average slippage of Q shares is κ·√(Q/ADV) beyond the half-spread, the
 *    price left behind moves 60% of that, and an order fills now only as far
 *    as 8% from the quote. The rest of a sale is a block order, sold in
 *    tranches at the next month ends.
 *  - At each month end the market makers lay off most of their inventory to
 *    AI funds, index buyers and retail; index money buys every constituent;
 *    profitable AI-run companies trading well below fair value buy back
 *    shares; the price mean-reverts toward fair value (more slowly in a
 *    month with news).
 *
 * Exploit guard: a round trip always loses (two half-spreads, the impact on
 * both legs is larger than the permanent move, two broker's fees), and the
 * market makers lean against momentum and inventory, never with it.
 *
 * Deterministic: no dice here (the month's noise stays in exits.ts, seeded).
 * State: an optional `liq` map on each city's exchange (no schema step).
 */
import { fullyDiluted } from './captable.js';
import { companyRunway } from './company.js';
import type { Company, ExchangeState, Id, LiquidityState, MarketState, World } from './types.js';
import { getMarket, isEstablished, nextStage } from './helpers.js';
import { account, transfer, withTx } from './ledger.js';
import { clamp, lerp } from './math.js';
import { liquidityOn, round10On, round9On } from './releases.js';
import { valueCompany } from './valuation.js';

/** Every number of the market makers' model in one place. */
export const LIQUIDITY = {
  /** Market value (USD) at which a listing counts as small (0) and large (1). */
  smallUsd: 1_000_000,
  largeUsd: 500_000_000,
  /** Half the bid–ask spread, small → large. */
  halfSpread: [0.015, 0.0005] as const,
  /** Impact coefficient κ: average slippage of a day's volume, small → large. */
  kappa: [0.02, 0.008] as const,
  /** A typical day's volume, share of market value. */
  turnover: 0.005,
  /** An order fills now only as far as this from the quote's mid (marginal). */
  maxImpact: 0.08,
  /** Each tranche is at most this many days of volume; at most this many tranches. */
  trancheDays: 0.5,
  maxTranches: 6,
  /** Share of the average impact left in the price after a trade. */
  permanent: 0.6,
  /** The market makers' comfortable inventory, in days of volume. */
  inventoryDays: 5,
  /** Most the quotes lean against a full inventory (fraction of the price). */
  inventoryLean: 0.004,
  /** A full inventory takes this share of the depth off the side that adds to it. */
  inventoryDepth: 0.6,
  /** How hard depth leans against a price away from fair value, and its range. */
  momentum: 1.5,
  depthRange: [0.4, 1.6] as const,
  /** Inventory still held after a month end (the rest went to AI funds, index buyers, retail). */
  inventoryKeep: 0.35,
  /** Index money a month, share of each constituent's market value. */
  indexFlow: 0.002,
  /** Monthly pull toward fair value, and in a month with news about the company. */
  reversion: 0.35,
  newsReversion: 0.15,
  /** Fair value: weight of the valuation model, P/E of a steady profitable company, growth. */
  modelWeight: 0.5,
  pe: 15,
  growthWeight: 6,
  growthRange: [0.6, 2.5] as const,
  /** Net cash counts at this share in fair value. */
  cashWeight: 0.8,
  /**
   * Round 9: a player's listing anchors fair value at its listing value, and
   * the anchor fades by this share a month (about a third left after 15
   * months) as the company's own sales and profit take over.
   */
  anchorFade: 0.93,
  /** Round 10: how far sales since the listing can move a player's listing value. */
  salesRange: [0.1, 20] as const,
  /** Buybacks: below this share of fair value, up to this much of last month's profit and cash. */
  buybackBelow: 0.9,
  buybackProfit: 0.3,
  buybackCash: 0.02,
  buybackRunway: 12,
  /** A block order works this many months before it lapses. */
  blockMonths: 24,
} as const;

const L = LIQUIDITY;

// ---------------------------------------------------------------- fair value

/** Revenue and profit over the last year: 12 months of accounts, or the last month × 12. */
function yearOf(c: Company) {
  const h = c.finance.history;
  if (h.length >= 12) {
    const y = h.slice(-12);
    return {
      revenue: y.reduce((a, x) => a + x.revenue, 0),
      profit: y.reduce((a, x) => a + x.net, 0),
    };
  }
  const last = h[h.length - 1];
  return { revenue: (last?.revenue ?? 0) * 12, profit: (last?.net ?? 0) * 12 };
}

/** Monthly revenue growth over the last half year (compound), within −10% and +15%. */
export function steadyGrowth(c: Company): number {
  const h = c.finance.history;
  if (h.length < 2) return 0;
  const n = Math.min(6, h.length - 1);
  const now = h[h.length - 1]!.revenue;
  const then = h[h.length - 1 - n]!.revenue;
  if (then <= 0) return now > 0 ? 0.05 : 0;
  return clamp(Math.pow(Math.max(1, now) / then, 1 / n) - 1, -0.1, 0.15);
}

/**
 * What the valuation model says a listed company is worth. After the
 * founder-exits note the model holds a price up at the last round's
 * post-money × a growth step-up (up to 2.5×); a listed company's "last
 * round" is rewritten to its market price every month, so the model would
 * chase the price: fair value ran ahead of every growing listing and pulled
 * the price after it, month after month (a bubble), and a price knocked down
 * dragged fair value down with it. The market's own price is no round: the
 * model values a listing on its revenue and comparables alone.
 */
export function listedModelValue(world: World, c: Company): number {
  const stage = nextStage(c.lastRound);
  if (c.ipo?.status !== 'listed') return Math.max(1, valueCompany(world, c, stage).value);
  const noRound = { ...c, capTable: { ...c.capTable, lastPostMoney: 0 } };
  return Math.max(1, valueCompany(world, noRound, stage).value);
}

/** Cash in the company less what it owes (never below zero). */
const netCash = (world: World, c: Company) =>
  Math.max(
    0,
    account(world, c.account).balance - c.finance.loans.reduce((a, l) => a + l.outstanding, 0),
  );

/**
 * What a share is worth on fundamentals (local minor units, fractional):
 * half the valuation model, half revenue × the sector's sales multiple and
 * (when profitable) profit × a P/E, both scaled for growth, plus net cash.
 */
export function fairPrice(world: World, c: Company): number {
  const fd = fullyDiluted(c.capTable);
  if (fd <= 0) return 0;
  const m = getMarket(world, c.market);
  const model = listedModelValue(world, c);
  const { revenue, profit } = yearOf(c);
  const growth = clamp(1 + L.growthWeight * steadyGrowth(c), ...L.growthRange);
  const sales = revenue * m.multiples[c.industry] * m.data.multipleDiscount * m.climate * growth;
  const pe = L.pe * (m.data.multipleDiscount / 0.9) * m.climate * growth;
  const fundamentals =
    profit > 0
      ? (sales + profit * pe) / 2
      : sales * clamp(1 + profit / Math.max(1, revenue), 0.4, 1);
  // Before there are sales to speak of, the model's view of team and market carries it.
  const op = Math.max(fundamentals, model * 0.6);
  const equity =
    L.modelWeight * model + (1 - L.modelWeight) * op + L.cashWeight * netCash(world, c);
  return Math.max(equity, listingAnchor(world, c)) / fd;
}

/**
 * Round 9: what a player's listing still holds up (local minor units): the
 * company's value at its listing price, fading month by month. A listing is
 * priced on the same model as its funding rounds, so without this its price
 * fell to sales and profit alone at the first month end ("£109m, then £50m
 * on the market"). Zero for AI companies and before round 9.
 */
export function listingAnchor(world: World, c: Company): number {
  const ipo = c.ipo;
  if (!round9On(world) || c.ai || ipo?.status !== 'listed') return 0;
  // Listings before round 9 kept the listing price as the first of their history.
  const listPrice = ipo.listPrice ?? ipo.history?.[0] ?? 0;
  if (listPrice <= 0) return 0;
  // Round 10: no fade. The listing value moves with sales since the listing.
  if (round10On(world)) {
    const base = Math.max(listPrice, ipo.listValue ?? 0);
    return base * fullyDiluted(c.capTable) * salesSinceListing(c);
  }
  const months = Math.max(0, getMarket(world, c.market).month - (ipo.listedMonth ?? 0));
  return listPrice * fullyDiluted(c.capTable) * L.anchorFade ** months;
}

const avgRevenue = (rows: { revenue: number }[]) =>
  rows.length ? rows.reduce((a, r) => a + r.revenue, 0) / rows.length : 0;

/** Average monthly sales over the three months before a listing (local minor units). */
export function revenueBeforeListing(c: Company, listedMonth: number): number {
  return avgRevenue(c.finance.history.filter((r) => r.month < listedMonth).slice(-3));
}

/**
 * Round 10: sales now (the last three months) over sales at the listing, the
 * factor a player's listing value moves by. 1 when there were no sales to
 * compare (a listing before its first sales, or one older than the P&L kept).
 */
export function salesSinceListing(c: Company): number {
  const ipo = c.ipo;
  if (!ipo) return 1;
  const before = ipo.listRevenue ?? revenueBeforeListing(c, ipo.listedMonth ?? 0);
  const now = avgRevenue(c.finance.history.slice(-3));
  return before > 0 ? clamp(now / before, L.salesRange[0], L.salesRange[1]) : 1;
}

// ---------------------------------------------------------------- the book

/** What the market makers quote for one listing (prices in local minor units, fractional). */
export interface Book {
  /** The last price, the quotes' mid (the price leaning against inventory), bid and ask. */
  price: number;
  mid: number;
  bid: number;
  ask: number;
  halfSpread: number;
  kappa: number;
  /** A typical day's volume, in shares. */
  advShares: number;
  /** Depth multipliers for buying and selling (inventory and momentum). */
  buyDepth: number;
  sellDepth: number;
  maxImpact: number;
  permanent: number;
  /** Shares buyers can take (the public float). */
  floatShares: number;
  fair: number;
  /** 0 small … 1 large. */
  size: number;
}

/** The liquidity state of a listing on its city's exchange. */
export function liqOf(ex: ExchangeState | undefined, companyId: Id, month: number): LiquidityState {
  const blank: LiquidityState = { inv: 0, vol: 0, month, lastVol: 0 };
  if (!ex) return blank;
  const s = ((ex.liq ??= {})[companyId] ??= blank);
  if (s.month !== month) {
    s.lastVol = s.month === month - 1 ? s.vol : 0;
    s.vol = 0;
    s.month = month;
  }
  return s;
}

const sizeOf = (m: MarketState, cap: number) => {
  const usd = cap / 100 / m.data.unitsPerUsd;
  if (usd <= 0) return 0;
  return clamp(
    (Math.log10(usd) - Math.log10(L.smallUsd)) / (Math.log10(L.largeUsd) - Math.log10(L.smallUsd)),
    0,
    1,
  );
};

/** The market makers' book for a listed company now. */
export function bookOf(world: World, c: Company): Book {
  const m = getMarket(world, c.market);
  const fd = fullyDiluted(c.capTable);
  const price = c.ipo?.price ?? 0;
  const size = sizeOf(m, price * fd);
  const fair = fairPrice(world, c) || price;
  const advShares = Math.max(1, L.turnover * fd);
  const s = m.exchange?.liq?.[c.id];
  const inv = s ? s.inv : 0;
  const invRatio = clamp(inv / (L.inventoryDays * advShares), -1, 1);
  // Lean against momentum: a price above fair value is harder to buy and easier to sell.
  const away = fair > 0 ? price / fair - 1 : 0;
  const [lo, hi] = L.depthRange;
  let buyDepth = clamp(1 - L.momentum * away, lo, hi);
  let sellDepth = clamp(1 + L.momentum * away, lo, hi);
  // Lean against inventory: long makers take less, sell more readily (and the reverse).
  if (invRatio > 0) {
    sellDepth *= 1 - L.inventoryDepth * invRatio;
    buyDepth *= 1 + 0.5 * invRatio;
  } else if (invRatio < 0) {
    buyDepth *= 1 + L.inventoryDepth * invRatio;
    sellDepth *= 1 - 0.5 * invRatio;
  }
  const halfSpread = lerp(L.halfSpread[0], L.halfSpread[1], size);
  const mid = price * (1 - L.inventoryLean * invRatio);
  return {
    price,
    mid,
    bid: mid * (1 - halfSpread),
    ask: mid * (1 + halfSpread),
    halfSpread,
    kappa: lerp(L.kappa[0], L.kappa[1], size),
    advShares,
    buyDepth,
    sellDepth,
    maxImpact: L.maxImpact,
    permanent: L.permanent,
    floatShares: c.capTable.holdings[`pub:${c.id}`]?.shares ?? 0,
    fair,
    size,
  };
}

export interface FillPlan {
  side: 'buy' | 'sell';
  /** Shares that fill now, and what is left (a sale's block order). */
  shares: number;
  remainder: number;
  tranches: { shares: number; price: number }[];
  /** Money for the shares that fill now, before the broker's fee. */
  gross: number;
  avgPrice: number;
  /** Average distance from the mid, including the half-spread (fraction). */
  slippage: number;
  /** The last tranche's distance from the mid (fraction). */
  endImpact: number;
  /** The last price after the trade, and its move (fraction, signed). */
  priceAfter: number;
  move: number;
}

/** Most shares one side takes now, staying inside `maxImpact` from the mid. */
export function capacityOf(b: Book, side: 'buy' | 'sell'): number {
  const adv = b.advShares * (side === 'buy' ? b.buyDepth : b.sellDepth);
  const room = b.maxImpact - b.halfSpread;
  if (room <= 0 || b.kappa <= 0) return 0;
  const cap = Math.floor(adv * Math.pow(room / (1.5 * b.kappa), 2));
  return side === 'buy' ? Math.min(cap, b.floatShares) : cap;
}

/**
 * Walk the book: `shares` (whole) bought or sold now in tranches, each at
 * the average price of its slice. Pure, shared by the engine and the UI's
 * preview, so the preview is what fills.
 */
export function fillPlan(b: Book, side: 'buy' | 'sell', shares: number): FillPlan {
  const want = Math.max(0, Math.floor(shares));
  const q = Math.min(want, capacityOf(b, side));
  const adv = b.advShares * (side === 'buy' ? b.buyDepth : b.sellDepth);
  const sign = side === 'buy' ? 1 : -1;
  const n = q > 0 ? clamp(Math.ceil(q / (L.trancheDays * adv)), 1, L.maxTranches) : 0;
  const tranches: FillPlan['tranches'] = [];
  let done = 0;
  let value = 0;
  for (let i = 1; i <= n; i++) {
    const to = i === n ? q : Math.floor((q * i) / n);
    const k = to - done;
    if (k <= 0) continue;
    // Average marginal slippage over the slice: h + κ (b^1.5 − a^1.5) / (√ADV (b − a)).
    const slip =
      b.halfSpread + (b.kappa * (Math.pow(to, 1.5) - Math.pow(done, 1.5))) / (Math.sqrt(adv) * k);
    const price = b.mid * (1 + sign * slip);
    tranches.push({ shares: k, price });
    value += k * price;
    done = to;
  }
  const avg = q > 0 ? value / q : side === 'buy' ? b.ask : b.bid;
  const avgImpact = q > 0 ? b.kappa * Math.sqrt(q / adv) : 0;
  const move = sign * b.permanent * avgImpact;
  return {
    side,
    shares: q,
    remainder: want - q,
    tranches,
    gross: Math.round(value),
    avgPrice: avg,
    slippage: b.mid > 0 ? Math.abs(avg / b.mid - 1) : 0,
    endImpact: q > 0 ? b.halfSpread + 1.5 * b.kappa * Math.sqrt(q / adv) : b.halfSpread,
    priceAfter: b.price * (1 + move),
    move,
  };
}

/** Most shares `amount` buys (the broker's fee on top), inside the book's capacity. */
export function sharesForAmount(b: Book, amount: number, brokerBps: number): number {
  const cost = (n: number) => {
    const g = fillPlan(b, 'buy', n).gross;
    return g + Math.round((g * brokerBps) / 10_000);
  };
  let lo = 0;
  let hi = capacityOf(b, 'buy');
  if (b.ask <= 0) return 0;
  hi = Math.min(hi, Math.floor(amount / b.ask) + 1);
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    if (cost(mid) <= amount) lo = mid;
    else hi = mid - 1;
  }
  return lo;
}

/** A filled plan moves the last price and the market makers' inventory and volume. */
export function applyFill(world: World, c: Company, plan: FillPlan) {
  if (plan.shares <= 0) return;
  const m = getMarket(world, c.market);
  const ipo = c.ipo!;
  ipo.price = plan.priceAfter;
  c.capTable.lastPrice = plan.priceAfter;
  const s = liqOf(m.exchange, c.id, m.month);
  s.inv += plan.side === 'sell' ? plan.shares : -plan.shares;
  s.vol += plan.gross;
}

// ---------------------------------------------------------------- month end

/** The monthly pull toward fair value: slower when the company was in the news. */
export function reversionOf(world: World, c: Company, month: number): number {
  const m = getMarket(world, c.market);
  const news = m.news.some(
    (n) => n.subject.kind === 'company' && n.subject.id === c.id && n.month === month,
  );
  return news ? L.newsReversion : L.reversion;
}

/**
 * Month end on one exchange (after the month's prices): index money and AI
 * funds take most of the market makers' inventory, and profitable AI-run
 * companies trading well below fair value buy back shares.
 */
export function settleLiquidity(world: World, m: MarketState, listed: Company[], month: number) {
  if (!liquidityOn(world) || !m.exchange) return;
  for (const c of listed) {
    const s = liqOf(m.exchange, c.id, month);
    const fd = fullyDiluted(c.capTable);
    // Index buyers put in a slice of each constituent's value; the makers sell them inventory first.
    const flow = Math.round(L.indexFlow * fd);
    if (s.inv > 0) s.inv = Math.max(0, s.inv - flow);
    s.inv = Math.round(s.inv * L.inventoryKeep);
    buyback(world, m, c, s, month);
  }
}

function buyback(world: World, m: MarketState, c: Company, s: LiquidityState, month: number) {
  s.buyback = 0;
  if (!(c.ai || isEstablished(c) || c.aiCeo)) return;
  const last = c.finance.history[c.finance.history.length - 1];
  const price = c.ipo?.price ?? 0;
  if (!last || last.net <= 0 || price <= 0) return;
  const fair = fairPrice(world, c);
  if (price >= fair * L.buybackBelow) return;
  if (companyRunway(world, c) < L.buybackRunway) return;
  const pub = c.capTable.holdings[`pub:${c.id}`];
  const cash = account(world, c.account).balance;
  const budget = Math.min(Math.round(last.net * L.buybackProfit), Math.round(cash * L.buybackCash));
  const shares = Math.min(pub?.shares ?? 0, Math.floor(budget / price));
  if (!pub || shares <= 0) return;
  const cost = Math.round(shares * price);
  withTx(world, { kind: 'investment' }, () =>
    transfer(world, c.account, m.ext.lps, cost, `Share buyback: ${c.name}`, month),
  );
  // Bought back from the market and cancelled: every other holder owns a little more.
  pub.shares -= shares;
  if (s.inv > 0) s.inv = Math.max(0, s.inv - shares);
  s.buyback = cost;
}

// ---------------------------------------------------------------- view

export type LiquidityLabel = 'deep' | 'good' | 'thin';

/** Cumulative depth by price on one side: what the makers and AI investors take at each level. */
export function bookLevels(b: Book, side: 'buy' | 'sell') {
  const adv = b.advShares * (side === 'buy' ? b.buyDepth : b.sellDepth);
  const sign = side === 'buy' ? 1 : -1;
  return [0.25, 1, 3, 8].map((days) => {
    const shares = Math.min(Math.floor(adv * days), capacityOf(b, side));
    const slip = b.halfSpread + 1.5 * b.kappa * Math.sqrt(shares / adv);
    return { shares, price: b.mid * (1 + sign * slip) };
  });
}

/** Four significant figures (a compact view). */
const sig = (x: number) => (x === 0 ? 0 : Number(x.toPrecision(4)));

const labelOf = (b: Book): LiquidityLabel =>
  b.size >= 0.6 ? 'deep' : b.size >= 0.3 ? 'good' : 'thin';

/** The quote in the stock market list: bid, ask and how liquid (every listing, every state). */
export function liquidityQuote(world: World, c: Company) {
  if (!liquidityOn(world)) return null;
  const b = bookOf(world, c);
  return { bid: sig(b.bid), ask: sig(b.ask), label: labelOf(b) };
}

/**
 * Everything the order screen needs, read with a company's analysis: the
 * book (for the fill preview), its depth, volume and the makers' inventory.
 */
export function liquidityView(world: World, c: Company) {
  if (!liquidityOn(world)) return null;
  const m = getMarket(world, c.market);
  const b = bookOf(world, c);
  const s = m.exchange?.liq?.[c.id];
  const thisMonth = !!s && s.month === m.month;
  return {
    book: b,
    label: labelOf(b),
    spreadPct: Math.round(b.halfSpread * 2 * 10_000) / 100,
    /** A typical day's volume (local minor units). */
    advMoney: Math.round(b.advShares * b.price),
    /** Money players traded this month and last. */
    volumeMonth: thisMonth ? s.vol : 0,
    volumeLastMonth: thisMonth ? s.lastVol : s && s.month === m.month - 1 ? s.vol : 0,
    /** The market makers' inventory, as days of volume (positive: they bought). */
    inventoryDays: s ? Math.round((s.inv / b.advShares) * 10) / 10 : 0,
    buybackLastMonth: s?.buyback ?? 0,
    bids: bookLevels(b, 'sell'),
    asks: bookLevels(b, 'buy'),
    capacity: { buy: capacityOf(b, 'buy'), sell: capacityOf(b, 'sell') },
  };
}
