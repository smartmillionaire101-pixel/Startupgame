/**
 * Selling your company (FOUNDER_EXITS_NOTE). Player feedback: "I want to
 * sell my business, there's no way to do so" and "it will be great to have
 * acquisition offers from bigger AI corporate companies … especially if the
 * fundamentals are great".
 *
 *  - Buyers are fictional (data/acquirers.ts): conglomerates, sector
 *    strategics and private equity, global and per city.
 *  - A founder puts the company up for sale (`company.sale.start`) and the
 *    buyers who fit bid at once; a company doing well also gets inbound
 *    offers at month end (a phone alert). Every offer is a deal card: the
 *    founder accepts, counters (the buyer meets you once, up to its hidden
 *    walk-away price, or walks) or walks away.
 *  - Price: the company's fair value (the valuation model, never below the
 *    last round's post-money) × the buyer's premium for fundamentals and
 *    strategic fit. Strategics and conglomerates add a retention package for
 *    the founders (taxed as income).
 *  - Closing runs the existing path: a shareholder vote when there are other
 *    holders, then the liquidation waterfall (founder loans first, then
 *    investors' preferences, then common), the founder's share to their
 *    personal account after capital gains tax, the company leaves your
 *    control, an exit record, news. Other bids lapse.
 *
 * Determinism: every draw comes from `deriveRng(seed, 'sale-…', …)`.
 */
import { ACQUIRERS, acquirersIn, type Acquirer, type AcquirerKind } from './data/acquirers.js';
import { closePricedRound, fullyDiluted, waterfall } from './captable.js';
import { transfer } from './ledger.js';
import { openDeal } from './deals.js';
import { ensure, fail } from './errors.js';
import {
  getCompany,
  getMarket,
  isEstablished,
  lastPnl,
  nextStage,
  notify,
  usdToLocal,
} from './helpers.js';
import { clamp } from './math.js';
import { formatMoney } from './money.js';
import { founderExitsOn, round10On } from './releases.js';
import { fairPrice } from './liquidity.js';
import { deriveRng } from './rng.js';
import { monthlyGrowth, valueCompany } from './valuation.js';
import type { MarketId } from './data/markets.js';
import type { AcquisitionTerms, Company, DealCard, Id, Player, World } from './types.js';

export const SALE = {
  /** Bids gathered when a company goes up for sale (fewer when few buyers fit). */
  bids: [2, 4] as const,
  /** Months a bid stays open. */
  bidMonths: 2,
  /** Months before you can ask for a fresh round of bids. */
  rebidMonths: 3,
  /** A company for sale may draw one more bid a month at this chance. */
  forSaleMonthly: 0.35,
  inbound: {
    /** Fundamentals score a company needs before buyers call unprompted. */
    minScore: 0.45,
    /** Monthly chance at that score, and how fast it grows with the score. */
    base: 0.05,
    slope: 0.5,
    /** Months between inbound offers. */
    cooldownMonths: 3,
  },
  /** Premiums over fair value, as [at score 0, at score 1]. */
  premium: {
    conglomerate: [1.0, 1.6],
    strategic: [0.95, 1.45],
    pe: [0.8, 1.05],
    /** A buyer outside its own sectors. */
    offSector: [0.75, 0.95],
  } as Record<AcquirerKind | 'offSector', readonly [number, number]>,
  /** Private equity buys only profitable companies or ones with this much ARR (US$). */
  peMinArrUsd: 1_000_000,
  /** Retention package for the founders from a strategic or conglomerate, share of price. */
  retentionShare: 0.03,
  /** The buyer's walk-away over its offer: 5% plus up to 15% for fundamentals. */
  walkAway: [1.05, 0.15] as const,
} as const;

// ---------------------------------------------------------------- fundamentals

export interface Fundamentals {
  /** 0–1: what buyers see. */
  score: number;
  growth: number;
  /** Net margin last month (−1…1). */
  margin: number;
  /** Customers lost last month, share of customers. */
  churn: number;
  fit: number;
  arr: number;
  stars: number;
}

/** What a buyer sees in the numbers: growth, margins, retention, product fit, scale, stars. */
export function fundamentals(world: World, c: Company): Fundamentals {
  const m = getMarket(world, c.market);
  const pnl = lastPnl(c);
  const revenue = pnl?.revenue ?? 0;
  const growth = monthlyGrowth(c);
  const margin = revenue > 0 ? clamp((pnl?.net ?? 0) / revenue, -1, 1) : -1;
  const segs = Object.values(c.segments);
  const churned = segs.reduce((a, s) => a + s.churned, 0);
  const paying = segs.reduce((a, s) => a + s.paying, 0);
  const churn = paying + churned > 0 ? churned / (paying + churned) : 0;
  const arr = revenue * 12;
  const arrUsd = arr / Math.max(1e-9, usdToLocal(world, m, 1));
  const score =
    0.3 * clamp(growth / 0.08, 0, 1) +
    0.15 * clamp((margin + 0.5) / 1, 0, 1) +
    0.15 * (paying > 0 ? 1 - clamp(churn / 0.1, 0, 1) : 0) +
    0.2 * clamp(c.product.fit, 0, 1) +
    0.1 * clamp(arrUsd / 2_000_000, 0, 1) +
    0.1 * clamp(c.stars.value / 5, 0, 1);
  return {
    score: Math.round(score * 1000) / 1000,
    growth,
    margin,
    churn,
    fit: c.product.fit,
    arr,
    stars: c.stars.value,
  };
}

/**
 * Fair value for a sale: the valuation model, never below the last round's
 * post-money. Round 10: a listed company's is its stock market value (or
 * the market's fair value, if higher), so a takeover bid is a premium to
 * the share price.
 */
export function fairValue(world: World, c: Company): number {
  if (c.ipo?.status === 'listed' && round10On(world)) {
    const fd = fullyDiluted(c.capTable);
    return Math.round(Math.max(c.ipo.price ?? 0, fairPrice(world, c)) * fd);
  }
  return Math.max(valueCompany(world, c, nextStage(c.lastRound)).value, c.capTable.lastPostMoney);
}

// ---------------------------------------------------------------- bids

const openBids = (world: World, c: Company) =>
  Object.values(world.deals).filter(
    (d) => d.companyId === c.id && d.status === 'open' && d.terms.kind === 'acquisition',
  );

/** Buyers who would look at this company, best fit first (deterministic). */
export function likelyBuyers(world: World, c: Company): Acquirer[] {
  const m = getMarket(world, c.market);
  const f = fundamentals(world, c);
  const arrUsd = f.arr / Math.max(1e-9, usdToLocal(world, m, 1));
  const profitable = (lastPnl(c)?.net ?? 0) > 0;
  const value = fairValue(world, c);
  return acquirersIn(c.market)
    .filter((a) => usdToLocal(world, m, a.maxUsd) >= value * 0.8)
    .filter((a) => a.kind !== 'pe' || profitable || arrUsd >= SALE.peMinArrUsd)
    .sort((a, b) => {
      const fa = a.sectors.includes(c.industry) ? 0 : 1;
      const fb = b.sectors.includes(c.industry) ? 0 : 1;
      const ka = a.kind === 'pe' ? 1 : 0;
      const kb = b.kind === 'pe' ? 1 : 0;
      return fa - fb || ka - kb || (a.id < b.id ? -1 : 1);
    });
}

/** One buyer's bid: price, walk-away and retention. */
function priceBid(world: World, c: Company, a: Acquirer, rngKey: string) {
  const m = getMarket(world, c.market);
  const rng = deriveRng(world.seed, 'sale-bid', c.id, a.id, rngKey);
  const f = fundamentals(world, c);
  const inSector = a.sectors.includes(c.industry);
  const band =
    a.kind === 'pe' ? SALE.premium.pe : inSector ? SALE.premium[a.kind] : SALE.premium.offSector;
  const premium = band[0] + (band[1] - band[0]) * f.score;
  const cap = usdToLocal(world, m, a.maxUsd);
  const price = Math.min(cap, Math.round(fairValue(world, c) * premium * rng.range(0.94, 1.06)));
  const walk = Math.min(
    cap,
    Math.round(price * (SALE.walkAway[0] + SALE.walkAway[1] * f.score + rng.range(0, 0.04))),
  );
  const retention =
    a.kind !== 'pe' && inSector && c.founderIds.some((id) => !world.players[id]?.ai)
      ? Math.round(price * SALE.retentionShare)
      : 0;
  return { price, walk, retention, inSector };
}

/** Put a bid on the table as a deal card (and tell the founders). */
export function placeBid(
  world: World,
  c: Company,
  a: Acquirer,
  rngKey: string,
  inbound: boolean,
): DealCard {
  const m = getMarket(world, c.market);
  const b = priceBid(world, c, a, rngKey);
  const terms: AcquisitionTerms = {
    kind: 'acquisition',
    price: b.price,
    buyer: a.name,
    acquirerId: a.id,
    acquirerKind: a.kind,
    ...(b.retention ? { retention: b.retention } : {}),
  };
  const d = openDeal(world, {
    companyId: c.id,
    proposer: { kind: 'corporate', id: a.name },
    counterparty: { kind: 'company', id: c.id },
    terms,
    by: a.name,
    aiLimit: { maxValuation: b.walk },
  });
  d.expiresMonth = m.month + SALE.bidMonths;
  for (const fid of c.founderIds) {
    const f = world.players[fid];
    if (!f || f.ai) continue;
    notify(world, fid, {
      month: m.month,
      kind: 'deal',
      text: inbound
        ? `${a.name} wants to buy ${c.name}: an offer to buy for ${formatMoney(b.price, m.data.currency)}. See it in Company → Sell.`
        : `${a.name} bid ${formatMoney(b.price, m.data.currency)} for ${c.name}. See the offers in Company → Sell.`,
      ref: { kind: 'company', id: c.id },
    });
  }
  return d;
}

/** Why this player can't put the company up for sale now (null: they can). */
export function saleBlocker(world: World, p: Player, c: Company): string | null {
  if (!founderExitsOn(world)) return 'Not available yet.';
  if (c.status !== 'active') return 'This company is no longer operating.';
  if (!c.founderIds.includes(p.id)) return 'Only a founder can sell the company.';
  if (c.ipo?.status === 'listed' && !round10On(world))
    return 'Your company is listed: buyers make offers on the market.';
  if (isEstablished(c)) return 'This company trades on the exchange.';
  if (c.setup && !c.setup.doneMonth) return 'Finish setting up the company first.';
  const m = getMarket(world, c.market);
  const last = c.sale?.lastBidsMonth;
  if (last !== undefined && m.month - last < SALE.rebidMonths)
    return `You asked buyers ${m.month - last === 0 ? 'this month' : 'recently'}: ask again from month ${last + SALE.rebidMonths}.`;
  return null;
}

/**
 * `company.sale.start`: put the company up for sale. The buyers who fit bid
 * at once (two to four); while it stays for sale, more may come monthly.
 */
export function startSale(world: World, p: Player, companyId: Id) {
  const c = getCompany(world, companyId);
  const why = saleBlocker(world, p, c);
  if (why) fail('sale.blocked', why);
  const m = getMarket(world, c.market);
  const rng = deriveRng(world.seed, 'sale-start', c.id, m.month);
  const taken = new Set(openBids(world, c).map((d) => (d.terms as AcquisitionTerms).acquirerId));
  const pool = likelyBuyers(world, c).filter((a) => !taken.has(a.id));
  const want = rng.int(SALE.bids[0], SALE.bids[1]);
  // The best-fitting buyers, with one surprise from further down the list.
  const chosen = pool.slice(0, Math.max(0, want - 1));
  const rest = pool.slice(chosen.length);
  if (rest.length && chosen.length < want) chosen.push(rest[rng.int(0, rest.length - 1)]!);
  for (const a of chosen) placeBid(world, c, a, `start-${m.month}`, false);
  c.forSale = true;
  c.sale = { ...(c.sale ?? {}), since: c.sale?.since ?? m.month, lastBidsMonth: m.month };
  return {
    bids: chosen.length,
    message: chosen.length
      ? `${c.name} is for sale: ${chosen.length} buyer${chosen.length === 1 ? '' : 's'} bid.`
      : `${c.name} is for sale, but no buyer bid yet: buyers want revenue and growth.`,
  };
}

/** `company.sale.stop`: take the company off the market; open bids lapse. */
export function stopSale(world: World, p: Player, companyId: Id) {
  const c = getCompany(world, companyId);
  ensure(c.founderIds.includes(p.id), 'company.forbidden', 'Only a founder can do that.');
  const m = getMarket(world, c.market);
  for (const d of openBids(world, c)) {
    if (d.proposer.kind !== 'corporate') continue;
    d.status = 'withdrawn';
    d.history.push({
      month: m.month,
      by: p.id,
      action: 'withdraw',
      summary: 'Taken off the market.',
    });
  }
  c.forSale = false;
  if (c.sale) delete c.sale.since;
  return { message: `${c.name} is off the market.` };
}

/**
 * Month end (founder-exits worlds): buyers call companies doing well, and a
 * company for sale may draw another bid. Player-run companies only (AI
 * startups keep their own exits).
 */
export function settleSaleOffers(world: World, market: MarketId, month: number) {
  if (!founderExitsOn(world)) return;
  const rng = deriveRng(world.seed, 'sale-inbound', market, month);
  for (const c of Object.values(world.companies)) {
    if (c.market !== market || c.status !== 'active' || c.ai || isEstablished(c)) continue;
    if (
      (c.ipo?.status === 'listed' && !round10On(world)) ||
      !c.founderIds.some((id) => world.players[id] && !world.players[id]!.ai)
    )
      continue;
    if ((lastPnl(c)?.revenue ?? 0) <= 0) continue;
    const f = fundamentals(world, c);
    const roll = rng.next();
    const open = openBids(world, c);
    const taken = new Set(open.map((d) => (d.terms as AcquisitionTerms).acquirerId));
    const pool = likelyBuyers(world, c).filter((a) => !taken.has(a.id));
    if (!pool.length) continue;
    if (c.forSale && c.sale?.since !== undefined) {
      if (roll < SALE.forSaleMonthly) placeBid(world, c, pool[0]!, `more-${month}`, true);
      continue;
    }
    if (open.length || f.score < SALE.inbound.minScore) continue;
    const last = c.sale?.lastInboundMonth;
    if (last !== undefined && month - last < SALE.inbound.cooldownMonths) continue;
    const chance = SALE.inbound.base + SALE.inbound.slope * (f.score - SALE.inbound.minScore);
    if (roll >= chance) continue;
    // Strategic fit first; a conglomerate when fundamentals are strong.
    const pick = pool[Math.floor(rng.next() * Math.min(3, pool.length))]!;
    placeBid(world, c, pick, `inbound-${month}`, true);
    c.sale = { ...(c.sale ?? {}), lastInboundMonth: month };
  }
}

// ---------------------------------------------------------------- the payout

/** A holder's name for a payout or cap table line (never a raw id). */
export function holderName(world: World, c: Company, holderId: Id): string {
  const p = world.players[holderId];
  if (p) return p.name;
  const f = world.funds[holderId];
  if (f) return f.name;
  const s = c.staff.find((x) => x.id === holderId);
  if (s) return s.name;
  const co = world.companies[holderId];
  if (co) return co.name;
  const syn = world.syndicates?.[holderId];
  if (syn) return syn.name;
  if (holderId === 'pool') return 'Option pool';
  const city = (id: string) => world.markets[id as MarketId]?.data.name;
  if (holderId.startsWith('sec:')) {
    const rest = holderId.slice(4);
    const where = city(rest) ?? city(world.companies[rest]?.market ?? '');
    return where ? `Secondary buyers (${where})` : 'Secondary buyers';
  }
  if (holderId.startsWith('bank:'))
    return `${world.markets[holderId.slice(5) as MarketId]?.bankName ?? 'The bank'} (seized)`;
  if (holderId.startsWith('pbank:')) return world.banks[holderId.slice(6)]?.name ?? 'A bank';
  if (holderId.startsWith('accel:')) return 'Accelerator';
  return 'Other holders';
}

export interface NamedLine {
  holderId: Id;
  name: string;
  total: number;
  preference: number;
  common: number;
  converted: boolean;
  you: boolean;
}

/**
 * The waterfall at `price` with real names: two people with the same name
 * are told apart by their role, and your own line comes first.
 */
export function namedWaterfall(
  world: World,
  c: Company,
  price: number,
  viewerId: Id | null,
): NamedLine[] {
  const lines = waterfall(c.capTable, price).filter((l) => l.total > 0);
  const named = lines.map((l) => ({
    ...l,
    name: holderName(world, c, l.holderId),
    you: l.holderId === viewerId,
  }));
  const count = new Map<string, number>();
  for (const l of named) count.set(l.name, (count.get(l.name) ?? 0) + 1);
  const seen = new Map<string, number>();
  for (const l of named) {
    if ((count.get(l.name) ?? 0) < 2) continue;
    const staff = c.staff.find((x) => x.id === l.holderId);
    const n = (seen.get(l.name) ?? 0) + 1;
    seen.set(l.name, n);
    l.name = staff ? `${l.name} (${staff.role}${n > 1 ? ` ${n}` : ''})` : `${l.name} (${n})`;
  }
  return named.sort((a, b) => Number(b.you) - Number(a.you) || b.total - a.total);
}

/** What a sale at `price` pays this founder: loan back, their share after preferences, tax. */
export function founderTake(world: World, c: Company, price: number, p: Player) {
  const m = getMarket(world, c.market);
  const loans = Object.values(c.founderLoans ?? {}).reduce((a, x) => a + x, 0);
  const loanBack = Math.min(c.founderLoans?.[p.id] ?? 0, price);
  const left = Math.max(0, price - Math.min(loans, price));
  const line = waterfall(c.capTable, left).find((l) => l.holderId === p.id);
  const share = line?.total ?? 0;
  const basis = world.positions[`${p.id}:${c.id}`]?.invested ?? 0;
  const tax = Math.max(0, Math.round((share - basis) * m.data.tax.capitalGains));
  return { loanBack, share, tax, net: share - tax + loanBack, forShareholders: left };
}

// ---------------------------------------------------------------- the view

const round3 = (v: number) => Math.round(v * 1000) / 1000;

/** `companies[].sale`: the Sell section of the Company tab. */
export function saleView(world: World, p: Player, c: Company) {
  if (!founderExitsOn(world) || c.status !== 'active') return null;
  const m = getMarket(world, c.market);
  const f = fundamentals(world, c);
  const fair = fairValue(world, c);
  const offers = Object.values(world.deals)
    .filter((d) => d.companyId === c.id && d.terms.kind === 'acquisition')
    .filter((d) => d.status === 'open' || d.createdMonth >= m.month - SALE.bidMonths)
    .sort((a, b) => (a.id < b.id ? 1 : -1))
    .slice(0, 8)
    .map((d) => {
      const t = d.terms as AcquisitionTerms;
      const acq = ACQUIRERS.find((a) => a.id === t.acquirerId);
      const take = founderTake(world, c, t.price, p);
      const counters = d.history.filter((h) => h.action === 'counter').length;
      return {
        dealId: d.id,
        buyer: t.buyer,
        kind: t.acquirerKind ?? (t.buyerCompanyId ? ('player' as const) : ('strategic' as const)),
        about: acq?.about ?? (t.buyerCompanyId ? 'A company run by another player' : ''),
        inSector: acq ? acq.sectors.includes(c.industry) : false,
        price: t.price,
        premiumPct: fair > 0 ? Math.round((t.price / fair - 1) * 100) : 0,
        retention: t.retention ?? 0,
        status: d.status,
        yourTurn: d.status === 'open' && d.awaiting.kind === 'company',
        /** The buyer has made its best offer: another counter and it walks. */
        final: counters >= 2 || d.history.some((h) => h.summary.startsWith('Our best')),
        voting: !!d.pendingVoteId,
        expiresMonth: d.expiresMonth,
        last: d.history.at(-1)?.summary ?? '',
        take,
        waterfall: namedWaterfall(world, c, take.forShareholders, p.id),
      };
    });
  return {
    companyId: c.id,
    forSale: !!c.forSale && c.sale?.since !== undefined,
    since: c.sale?.since ?? null,
    blocked: saleBlocker(world, p, c),
    rebidMonth:
      c.sale?.lastBidsMonth !== undefined ? c.sale.lastBidsMonth + SALE.rebidMonths : null,
    fairValue: fair,
    lastPostMoney: c.capTable.lastPostMoney,
    fundamentals: {
      score: f.score,
      growth: round3(f.growth),
      margin: round3(f.margin),
      churn: round3(f.churn),
      fit: round3(f.fit),
      arr: f.arr,
      stars: Math.round(f.stars * 10) / 10,
    },
    inboundAt: SALE.inbound.minScore,
    buyers: likelyBuyers(world, c)
      .slice(0, 6)
      .map((a) => ({
        id: a.id,
        name: a.name,
        kind: a.kind,
        about: a.about,
        inSector: a.sectors.includes(c.industry),
      })),
    offers,
    /** Partial sales: a secondary of your own shares (Capital → Exit), up to the cap. */
    month: m.month,
  };
}

/** Exits this player has had (sold companies), newest first. */
export function exitsView(p: Player) {
  return [...(p.exits ?? [])].reverse();
}

// ---------------------------------------------------------------- dev tools

/**
 * Dev tools only (`company.devScenario`, issued by the server's dev route):
 * the company as it would be at Series A, so the exit flows can be tried
 * without playing a year: a year of growing revenue (about US$120k a month
 * by now, 7% a month), customers, product fit and stars, and a Series A
 * from an AI fund. 'offer' adds an inbound offer from the best-fitting
 * buyer. Money moves through the ledger from the outside world.
 */
export function devScenario(world: World, companyId: Id, scenario: 'series-a' | 'offer') {
  const c = getCompany(world, companyId);
  const m = getMarket(world, c.market);
  if (c.lastRound !== 'series-a') {
    const mrr = usdToLocal(world, m, 120_000);
    for (let i = 11; i >= 0; i--) {
      const revenue = Math.round(mrr / Math.pow(1.07, i));
      c.finance.history.push({
        month: m.month - i - 1,
        revenue,
        playerRevenue: 0,
        suppliers: 0,
        payroll: Math.round(revenue * 0.55),
        founderSalary: c.founderSalary * c.founderIds.length,
        office: Math.round(revenue * 0.08),
        marketing: Math.round(revenue * 0.12),
        cloud: Math.round(revenue * 0.05),
        compliance: 0,
        interest: 0,
        tax: 0,
        net: Math.round(revenue * 0.1),
        cashEnd: 0,
        customers: 400 - i * 20,
      });
    }
    const seg = Object.values(c.segments)[0];
    if (seg) {
      seg.paying = Math.max(seg.paying, 400);
      seg.churned = 8;
    }
    c.product.fit = Math.max(c.product.fit, 0.65);
    c.stars.value = Math.max(c.stars.value, 3.2);
    c.stars.anchor = Math.max(c.stars.anchor, 3.2);
    if (c.setup && !c.setup.doneMonth) c.setup.doneMonth = m.month;
    // A Series A from an AI fund in the city.
    const fund = Object.values(world.funds)
      .filter((f) => f.market === c.market && !f.managerId)
      .sort((a, b) => (a.id < b.id ? -1 : 1))[0];
    if (fund) {
      const amount = usdToLocal(world, m, 6_000_000);
      const preMoney = usdToLocal(world, m, 24_000_000);
      transfer(world, m.ext.genesis, fund.account, amount, 'Dev tools: fund top-up', m.month);
      transfer(
        world,
        fund.account,
        c.account,
        amount,
        `Investment in ${c.name} (series-a)`,
        m.month,
      );
      closePricedRound(c.capTable, {
        investorId: fund.id,
        amount,
        preMoney,
        poolTopUpBps: 1000,
        multiple: 1,
        participating: false,
      });
      const pos = (world.positions[`${fund.id}:${c.id}`] ??= {
        investorId: fund.id,
        companyId: c.id,
        invested: 0,
        returned: 0,
        month: m.month,
        writtenOff: false,
      });
      pos.invested += amount;
      if (!c.board.includes(fund.id)) c.board.push(fund.id);
    }
    c.lastRound = 'series-a';
    c.lastRaiseMonth = m.month;
  }
  if (scenario === 'offer') {
    const a = likelyBuyers(world, c)[0];
    if (a) placeBid(world, c, a, `dev-${m.month}`, true);
  }
  return { lastRound: c.lastRound };
}
