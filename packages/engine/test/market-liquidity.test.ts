/**
 * Market liquidity (LIQUIDITY_NOTE, liquidity.ts): AI market makers and
 * investors quote around fair value, absorb player orders with explained
 * impact, sell big blocks in tranches, pull prices back to fair value, and
 * can't be farmed.
 */
import { describe, expect, it } from 'vitest';
import { produce } from 'immer';
import { fullyDiluted } from '../src/captable.js';
import { listedIn } from '../src/exchange.js';
import { LIQUIDITY, bookOf, capacityOf, fairPrice, fillPlan } from '../src/liquidity.js';
import { LIQUIDITY_NOTE, liquidityOn } from '../src/releases.js';
import { stockAnalysisFor } from '../src/stocks.js';
import { playerView } from '../src/views.js';
import type { Company, World } from '../src/types.js';
import {
  addInvestor,
  careerWorld,
  moneyByCurrency,
  negativeInternalAccounts,
  run,
  settle,
  tryRun,
} from './helpers.js';

const I = 'u_investor';

/** A London world with the liquidity note, an investor with plenty of cash. */
function world(seed = 21): World {
  let w = careerWorld(seed, ['london']);
  w = run(w, null, { type: 'system.announce', id: LIQUIDITY_NOTE, text: 'Liquidity.' }).world;
  w = addInvestor(w, I, 'london');
  w = run(w, I, { type: 'investor.tutorial', action: 'skip' }).world;
  return produce(w, (d) => {
    d.accounts[d.players[I]!.accounts.local]!.balance += 50_000_000_000;
    d.accounts[d.markets.london!.ext.genesis]!.balance -= 50_000_000_000;
  });
}

const cap = (c: Company) => (c.ipo?.price ?? 0) * fullyDiluted(c.capTable);
/** The biggest and the smallest London listing. */
const biggest = (w: World) => listedIn(w, 'london').sort((a, b) => cap(b) - cap(a))[0]!;
const smallest = (w: World) => listedIn(w, 'london').sort((a, b) => cap(a) - cap(b))[0]!;

/** Give the investor `shares` of a company from its largest non-public holder (with a cost basis). */
function give(w: World, cid: string, shares: number): World {
  return produce(w, (d) => {
    const c = d.companies[cid]!;
    const [from] = Object.entries(c.capTable.holdings)
      .filter(([h]) => !h.startsWith('pub:') && h !== I)
      .sort((a, b) => b[1].shares - a[1].shares)[0]!;
    c.capTable.holdings[from]!.shares -= shares;
    c.capTable.holdings[I] = { shares, kind: 'investor' };
    (c.ipo!.basis ??= {})[I] = Math.round(shares * c.ipo!.price!);
  });
}

const cash = (w: World) => w.accounts[w.players[I]!.accounts.local]!.balance;
const listing = (w: World, cid: string) =>
  playerView(w, I)!.capital!.market.find((x) => x.companyId === cid)!;
/** The order screen's liquidity: read with the company's analysis. */
const liqView = (w: World, cid: string) => stockAnalysisFor(w, I, cid)!.liquidity!;

describe('market liquidity: the switch', () => {
  it('is on with the note, and the stock market list shows bid, ask, depth and volume', () => {
    const w = world();
    expect(liquidityOn(w)).toBe(true);
    const c = biggest(w);
    const liq = liqView(w, c.id);
    // The list carries the quote; the analysis carries the book.
    const quote = listing(w, c.id).trade!.liquidity!;
    expect(quote.bid).toBeCloseTo(liq.book.bid, -1);
    expect(quote.ask).toBeGreaterThan(quote.bid);
    expect(liq.book.bid).toBeLessThan(liq.book.ask);
    expect(liq.book.bid).toBeLessThan(c.ipo!.price!);
    expect(liq.advMoney).toBeGreaterThan(0);
    expect(liq.bids.length).toBe(4);
    expect(liq.bids[3]!.price).toBeLessThan(liq.bids[0]!.price);
    expect(liq.asks[3]!.price).toBeGreaterThan(liq.asks[0]!.price);
  });

  it('is off without it: a sale fills at the last price, as before', () => {
    let w = careerWorld(21, ['london']);
    w = addInvestor(w, I, 'london');
    w = run(w, I, { type: 'investor.tutorial', action: 'skip' }).world;
    expect(liquidityOn(w)).toBe(false);
    const c = biggest(w);
    w = give(w, c.id, 1_000);
    const r = run(w, I, { type: 'shares.sell', companyId: c.id, pctBps: 10_000 });
    expect(r.result.gross).toBe(Math.round(1_000 * c.ipo!.price!));
    expect(r.result.tranches).toBeUndefined();
    expect(listing(r.world, c.id).trade!.liquidity).toBeNull();
    expect(stockAnalysisFor(r.world, I, c.id)!.liquidity).toBeNull();
  });

  it('spreads are tight for large companies and wide for small ones', () => {
    const w = world();
    const big = bookOf(w, biggest(w));
    const small = bookOf(w, smallest(w));
    expect(big.halfSpread).toBeLessThan(small.halfSpread);
    expect(big.kappa).toBeLessThan(small.kappa);
    expect(small.halfSpread * 2).toBeLessThanOrEqual(LIQUIDITY.halfSpread[0] * 2 + 1e-9);
    expect(big.halfSpread * 2).toBeLessThan(0.02);
  });
});

describe('market liquidity: selling', () => {
  it('a player selling 5% of the float fills in full, near the quoted bid', () => {
    let w = world();
    const c = biggest(w);
    const float = c.capTable.holdings[`pub:${c.id}`]!.shares;
    const shares = Math.floor(float * 0.05);
    w = give(w, c.id, shares);
    const money0 = moneyByCurrency(w);
    const before = liqView(w, c.id);
    // The preview the UI shows is the fill.
    const preview = fillPlan(before.book, 'sell', shares);
    const cash0 = cash(w);
    const r = run(w, I, { type: 'shares.sell', companyId: c.id, pctBps: 10_000 });
    expect(r.result.shares).toBe(shares);
    expect(r.result.remainder).toBe(0);
    expect(r.result.gross).toBe(preview.gross);
    expect(r.result.avgPrice).toBeCloseTo(preview.avgPrice, 6);
    // Within a small spread of the bid: under 2% below it.
    expect(r.result.avgPrice).toBeGreaterThan(before.book.bid * 0.98);
    expect(r.result.avgPrice).toBeLessThanOrEqual(before.book.bid);
    // The price moves a little, not a crash.
    const after = r.world.companies[c.id]!.ipo!.price!;
    expect(after / c.ipo!.price! - 1).toBeGreaterThan(-0.02);
    expect(after).toBeLessThan(c.ipo!.price!);
    expect(cash(r.world) - cash0).toBe(r.result.net);
    expect(moneyByCurrency(r.world)).toEqual(money0);
    expect(negativeInternalAccounts(r.world)).toEqual([]);
    // Volume and the makers' inventory show.
    const liq = liqView(r.world, c.id);
    expect(liq.volumeMonth).toBe(r.result.gross);
    expect(liq.inventoryDays).toBeGreaterThan(0);
  });

  it('a huge block shows its impact first, fills in tranches, and sells the rest at month ends', () => {
    let w = world();
    const c = smallest(w);
    const fd = fullyDiluted(c.capTable);
    const shares = Math.floor(fd * 0.3);
    w = give(w, c.id, shares);
    const money0 = moneyByCurrency(w);
    const book = liqView(w, c.id).book;
    const preview = fillPlan(book, 'sell', shares);
    // The preview says how far the price moves and what waits for later.
    expect(preview.remainder).toBeGreaterThan(0);
    expect(preview.tranches.length).toBeGreaterThan(1);
    expect(preview.endImpact).toBeLessThanOrEqual(LIQUIDITY.maxImpact + 1e-9);
    expect(preview.move).toBeLessThan(0);
    const p0 = c.ipo!.price!;
    const r = run(w, I, { type: 'shares.sell', companyId: c.id, pctBps: 10_000 });
    expect(r.result.shares).toBe(preview.shares);
    expect(r.result.tranches.length).toBe(preview.tranches.length);
    // Each tranche a little lower than the one before.
    const prices = r.result.tranches.map((t: { price: number }) => t.price);
    for (let i = 1; i < prices.length; i++) expect(prices[i]).toBeLessThan(prices[i - 1]);
    expect(r.result.block.shares).toBe(preview.remainder);
    w = r.world;
    // No crash: the price moved by the permanent part of the impact only.
    expect(w.companies[c.id]!.ipo!.price! / p0).toBeGreaterThan(1 - LIQUIDITY.maxImpact);
    const order = w.orders![r.result.block.orderId]!;
    expect(order.block!.shares).toBe(preview.remainder);
    expect(listing(w, c.id).trade!.block!.left).toBe(preview.remainder);
    // Month ends sell the rest in tranches.
    const left0 = order.block!.shares;
    w = settle(w, 'london', 1);
    const sold1 = w.orders![order.id]!.block!.sold;
    expect(sold1).toBeGreaterThan(0);
    expect(sold1).toBeLessThan(left0);
    w = settle(w, 'london', 24);
    const o = w.orders![order.id]!;
    expect(o.status).toBe('filled');
    expect(w.companies[c.id]!.capTable.holdings[I]!.shares).toBe(0);
    expect(w.companies[c.id]!.ipo!.price! / p0).toBeGreaterThan(0.5);
    expect(negativeInternalAccounts(w)).toEqual([]);
    expect(moneyByCurrency(r.world)).toEqual(money0);
  });

  it('a block order can be cancelled', () => {
    let w = world();
    const c = smallest(w);
    w = give(w, c.id, Math.floor(fullyDiluted(c.capTable) * 0.3));
    const r = run(w, I, { type: 'shares.sell', companyId: c.id, pctBps: 10_000 });
    const x = run(r.world, I, { type: 'shares.cancel', orderId: r.result.block.orderId });
    w = settle(x.world, 'london', 1);
    expect(w.orders![r.result.block.orderId]!.status).toBe('cancelled');
    expect(w.companies[c.id]!.capTable.holdings[I]!.shares).toBe(r.result.block.shares);
  });
});

describe('market liquidity: prices recover toward fair value', () => {
  it('a listing knocked 30% under fair value climbs back within a few months', () => {
    let w = world();
    const ids = listedIn(w, 'london').map((c) => c.id);
    w = produce(w, (d) => {
      for (const id of ids) {
        const c = d.companies[id]!;
        c.ipo!.price = fairPrice(w, w.companies[id]!) * 0.7;
      }
    });
    const gap = (x: World, id: string) => {
      const c = x.companies[id]!;
      return Math.abs(c.ipo!.price! / fairPrice(x, c) - 1);
    };
    const later = settle(w, 'london', 4);
    let closer = 0;
    for (const id of ids) {
      if (!later.companies[id]?.ipo || later.companies[id]!.ipo!.status !== 'listed') continue;
      if (gap(later, id) < 0.2) closer++;
    }
    expect(closer / ids.length).toBeGreaterThan(0.8);
  });

  it('fair value doesn’t chase the market price (a listing’s price is no funding round)', () => {
    let w = world();
    const ids = listedIn(w, 'london').map((c) => c.id);
    w = settle(w, 'london', 3);
    for (const id of ids) {
      const c = w.companies[id]!;
      if (c.ipo?.status !== 'listed') continue;
      const before = fairPrice(w, c);
      // The month end writes the price into the last post-money: double both.
      const pumped = produce(w, (d) => {
        const x = d.companies[id]!;
        x.ipo!.price = x.ipo!.price! * 2;
        x.capTable.lastPrice = x.ipo!.price;
        x.capTable.lastPostMoney *= 2;
      });
      expect(fairPrice(pumped, pumped.companies[id]!)).toBeCloseTo(before, 6);
    }
  });

  it('after a sale the market makers lay off their inventory at month end', () => {
    let w = world();
    const c = biggest(w);
    w = give(w, c.id, Math.floor(c.capTable.holdings[`pub:${c.id}`]!.shares * 0.05));
    w = run(w, I, { type: 'shares.sell', companyId: c.id, pctBps: 10_000 }).world;
    const inv0 = w.markets.london!.exchange!.liq![c.id]!.inv;
    w = settle(w, 'london', 1);
    const inv1 = w.markets.london!.exchange!.liq![c.id]!.inv;
    expect(inv1).toBeLessThan(inv0 * LIQUIDITY.inventoryKeep + 1);
  });
});

describe('market liquidity: no free money from the market makers', () => {
  it('buying and selling straight back always loses, at every size', () => {
    const w0 = world();
    for (const c of [biggest(w0), smallest(w0)]) {
      const most = capacityOf(bookOf(w0, c), 'buy');
      for (const f of [0.01, 0.2, 0.6, 1]) {
        const n = Math.max(1, Math.floor(most * f));
        const amount = Math.ceil(n * bookOf(w0, c).ask * 1.2);
        const b = tryRun(w0, I, { type: 'shares.buy', companyId: c.id, amount });
        if (!b.ok) continue; // over the month's depth cap
        const s = run(b.world, I, { type: 'shares.sell', companyId: c.id, pctBps: 10_000 });
        expect(cash(s.world)).toBeLessThan(cash(w0));
      }
    }
  });

  it('pumping with many buys and dumping loses, now or after a month end', () => {
    const w0 = world();
    const c = smallest(w0);
    let w = w0;
    for (let i = 0; i < 8; i++) {
      const r = tryRun(w, I, {
        type: 'shares.buy',
        companyId: c.id,
        amount: Math.round(bookOf(w, w.companies[c.id]!).ask * 2_000),
      });
      if (!r.ok) break;
      w = r.world;
    }
    expect(w.companies[c.id]!.ipo!.price!).toBeGreaterThan(c.ipo!.price!);
    const now = run(w, I, { type: 'shares.sell', companyId: c.id, pctBps: 10_000 }).world;
    expect(cash(now)).toBeLessThan(cash(w0));
    // Waiting for the month end doesn't help: the price is pulled back to fair value.
    const later = settle(w, 'london', 1);
    const sold = run(later, I, { type: 'shares.sell', companyId: c.id, pctBps: 10_000 });
    const dividends = later.markets.london!.exchange!.dividends[I] ?? 0;
    expect(cash(sold.world) - dividends).toBeLessThan(cash(w0));
  });

  it('selling down and buying back loses too', () => {
    let w = world();
    const c = biggest(w);
    const n = Math.floor(c.capTable.holdings[`pub:${c.id}`]!.shares * 0.05);
    w = give(w, c.id, n);
    const cash0 = cash(w);
    const s = run(w, I, { type: 'shares.sell', companyId: c.id, pctBps: 10_000 });
    const b = run(s.world, I, { type: 'shares.buy', companyId: c.id, amount: s.result.net });
    // Fewer shares back for the same money, and only change left over.
    expect(b.result.shares).toBeLessThan(n);
    expect(cash(b.world) - cash0).toBeLessThan(c.ipo!.price! * 2);
  });
});

describe('market liquidity: determinism', () => {
  it('the same commands give the same world, trades and month ends included', () => {
    const play = () => {
      let w = world(33);
      const c = smallest(w);
      w = give(w, c.id, Math.floor(fullyDiluted(c.capTable) * 0.2));
      w = run(w, I, { type: 'shares.sell', companyId: c.id, pctBps: 6_000 }).world;
      const b = biggest(w);
      w = run(w, I, { type: 'shares.buy', companyId: b.id, amount: 5_000_000 }).world;
      return settle(w, 'london', 3);
    };
    const a = play();
    const b = play();
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
  });
});
