/**
 * Feedback round 10 (ROUND10_NOTE). The player after round 9: "I have raised and
 * been valued privately at £109m, then obviously at public I should be valued
 * higher, unless my sales reduce", and "at least let me have offers from a
 * conglomerate". A player's listing is worth its listing value moved with its
 * sales since; listings below that are repriced when the note lands; listed
 * companies get takeover bids.
 */
import { describe, expect, it } from 'vitest';
import { produce } from 'immer';
import { closePricedRound, fullyDiluted } from '../src/captable.js';
import { EXITS } from '../src/exits.js';
import { fairPrice, salesSinceListing } from '../src/liquidity.js';
import { fairValue, saleBlocker } from '../src/companysale.js';
import { playerView } from '../src/views.js';
import {
  EXITS_NOTE,
  FOUNDER_EXITS_NOTE,
  INVESTOR_NOTE,
  LIQUIDITY_NOTE,
  ROUND8_NOTE,
  ROUND9_NOTE,
  ROUND10_NOTE,
} from '../src/releases.js';
import type { Company, MonthlyPnl, World } from '../src/types.js';
import { addFounder, companyOf, makeWorld, run, settle } from './helpers.js';

const F = 'u_founder';
const edit = (w: World, f: (d: World) => void) => produce(w, f);
const announce = (w: World, id: string) =>
  run(w, null, { type: 'system.announce', id, text: 'x' }).world;
const cap = (c: Company) => (c.ipo!.price ?? 0) * fullyDiluted(c.capTable);

/**
 * A London founder after a big Series B: about £316k a month of sales and
 * £111k profit, growing ~11% a month (the player's numbers), ready to list.
 */
function readyWorld(round10: boolean): { w: World; cid: string } {
  let w = makeWorld(42, ['london']);
  for (const id of [INVESTOR_NOTE, EXITS_NOTE, FOUNDER_EXITS_NOTE, LIQUIDITY_NOTE, ROUND8_NOTE])
    w = announce(w, id);
  w = announce(w, ROUND9_NOTE);
  if (round10) w = announce(w, ROUND10_NOTE);
  w = addFounder(w, F, 'london');
  w = edit(w, (d) => {
    const c = companyOf(d, F);
    const m = d.markets.london!;
    const fund = Object.values(d.funds).find((f) => f.market === 'london' && f.ai)!;
    const amount = 20_000_000_00;
    closePricedRound(c.capTable, {
      investorId: fund.id,
      amount,
      preMoney: 80_000_000_00,
      poolTopUpBps: 0,
      multiple: 1,
      participating: false,
    });
    c.lastRound = 'series-b';
    c.board = [fund.id];
    c.distress = null;
    const row: MonthlyPnl = {
      month: 0,
      revenue: 0,
      playerRevenue: 0,
      suppliers: 0,
      payroll: 0,
      founderSalary: 0,
      office: 0,
      marketing: 0,
      cloud: 0,
      compliance: 0,
      interest: 0,
      tax: 0,
      net: 0,
      cashEnd: 0,
      customers: 0,
    };
    c.finance.history = Array.from({ length: 12 }, (_, i) => ({
      ...row,
      month: i,
      revenue: Math.round(316_000_00 / 1.114 ** (11 - i)),
      net: Math.round(111_000_00 / 1.114 ** (11 - i)),
    }));
    d.accounts[m.ext.genesis]!.balance -= amount * 2;
    d.accounts[c.account]!.balance += amount * 2;
  });
  return { w, cid: companyOf(w, F).id };
}

function list(w: World, cid: string): World {
  w = run(w, F, { type: 'ipo.prepare', companyId: cid }).world;
  w = edit(w, (d) => {
    d.markets.london!.month += EXITS.ipo.prepMonths;
  });
  return run(w, F, { type: 'ipo.list', companyId: cid }).world;
}

/** Sales in the last three months of the P&L multiplied by `k` (sales since the listing). */
const grow = (w: World, cid: string, k: number) =>
  edit(w, (d) => {
    const h = d.companies[cid]!.finance.history;
    const base = h.filter((r) => r.month < d.companies[cid]!.ipo!.listedMonth!).slice(-1)[0]!;
    for (const r of h.slice(-3)) {
      r.revenue = Math.round(base.revenue * k);
      r.net = Math.round(base.net * k);
    }
  });

describe('round 10: a listing is worth its listing value, moved with its sales', () => {
  it('records the bankers’ price and the sales at the listing', () => {
    const { w, cid } = readyWorld(true);
    const ipo = list(w, cid).companies[cid]!.ipo!;
    expect(ipo.listValue).toBeGreaterThan(0);
    expect(ipo.listRevenue).toBeGreaterThan(0);
  });

  it('holds its value while sales hold, and doubles when they double', () => {
    const { w, cid } = readyWorld(true);
    const listed = list(w, cid);
    const c = listed.companies[cid]!;
    const listCap = cap(c);
    // Sales flat since the listing: the market's value is the listing value (no fade).
    const flat = grow(
      edit(listed, (d) => void (d.markets.london!.month += 12)),
      cid,
      1,
    );
    const fc = flat.companies[cid]!;
    expect(fairPrice(flat, fc) * fullyDiluted(fc.capTable)).toBeGreaterThanOrEqual(listCap * 0.85);
    // Sales doubled: about twice the listing value.
    const doubled = grow(listed, cid, 2);
    const dc = doubled.companies[cid]!;
    expect(salesSinceListing(dc)).toBeGreaterThan(1.7);
    expect(fairPrice(doubled, dc) * fullyDiluted(dc.capTable)).toBeGreaterThan(listCap * 1.7);
  });

  it('reprices a listing that fell before round 10, straight away, and every screen shows it', () => {
    const { w, cid } = readyWorld(false);
    let x = list(w, cid);
    const listCap = cap(x.companies[cid]!);
    // Before round 10 the anchor fades: about half the value a few years on.
    x = edit(x, (d) => void (d.markets.london!.month += 10));
    x = settle(x, 'london', 3);
    x = grow(x, cid, 1);
    const fallen = cap(x.companies[cid]!);
    expect(fallen / listCap).toBeLessThan(0.7);
    x = announce(x, ROUND10_NOTE);
    const c = x.companies[cid]!;
    expect(cap(c)).toBeGreaterThan(listCap * 0.85);
    expect(x.inbox[F]!.some((i) => i.text.includes('is repriced on the stock market'))).toBe(true);
    // One value: the Money screen's valuation is the stock market value.
    const view = playerView(x, F)!.companies.find((v) => v.id === cid)!;
    expect(view.valuation.value).toBe(view.listed!.marketCap);
  });
});

describe('round 10: takeover bids for a listed company', () => {
  it('before round 10 a listed company can’t be put up for sale', () => {
    const { w, cid } = readyWorld(false);
    const x = list(w, cid);
    expect(saleBlocker(x, x.players[F]!, x.companies[cid]!)).toMatch(/listed/);
  });

  it('buyers bid a premium to the share price, and accepting takes the company off the market', () => {
    const { w, cid } = readyWorld(true);
    let x = list(w, cid);
    const c = x.companies[cid]!;
    expect(saleBlocker(x, x.players[F]!, c)).toBeNull();
    const marketCap = cap(c);
    // The Sell tab shows the same value as every other screen.
    expect(fairValue(x, c)).toBe(Math.round(marketCap));
    x = run(x, F, { type: 'company.sale.start', companyId: cid }).world;
    const sale = playerView(x, F)!.companies.find((v) => v.id === cid)!.sale!;
    expect(sale.offers.length).toBeGreaterThan(0);
    for (const o of sale.offers) expect(o.price).toBeGreaterThan(marketCap * 0.7);
    const best = [...sale.offers].sort((a, b) => b.price - a.price)[0]!;
    expect(best.price).toBeGreaterThan(marketCap);
    x = run(x, F, { type: 'deal.act', dealId: best.dealId, action: 'accept' }).world;
    // Shareholders may vote first; settle the month so a vote can close.
    if (x.companies[cid]!.status === 'active') x = settle(x, 'london', 1);
    expect(x.companies[cid]!.status).toBe('acquired');
    x = settle(x, 'london', 1);
    expect(x.companies[cid]!.ipo!.status).toBe('delisted');
  });
});
