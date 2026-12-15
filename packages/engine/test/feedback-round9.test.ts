/**
 * Feedback round 9 (ROUND9_NOTE). A player: "company valuation is £109m but
 * in the market it's showing £50m ... the mathematics did not carry over to
 * the market", and "it says I should sell in the market tab but it doesn't
 * allow". A player's listing now anchors the market's fair price at its
 * listing value, fading as the company's own numbers take over; the
 * insiders' quiet period is the last tenth of a month and says when it ends.
 */
import { describe, expect, it } from 'vitest';
import { produce } from 'immer';
import { closePricedRound, fullyDiluted } from '../src/captable.js';
import { EXITS } from '../src/exits.js';
import { LIQUIDITY, listingAnchor } from '../src/liquidity.js';
import {
  EXITS_NOTE,
  FOUNDER_EXITS_NOTE,
  INVESTOR_NOTE,
  LIQUIDITY_NOTE,
  ROUND8_NOTE,
  ROUND9_NOTE,
} from '../src/releases.js';
import type { Company, MonthlyPnl, World } from '../src/types.js';
import { addFounder, companyOf, makeWorld, run, settle, tryRun } from './helpers.js';

const F = 'u_founder';
const DAY = 86_400_000;
const edit = (w: World, f: (d: World) => void) => produce(w, f);
const announce = (w: World, id: string) =>
  run(w, null, { type: 'system.announce', id, text: 'x' }).world;
const cap = (c: Company) => (c.ipo!.price ?? 0) * fullyDiluted(c.capTable);

/**
 * A London founder after a big Series B: about £316k a month of sales and
 * £111k profit, growing ~11% a month (the player's numbers), ready to list.
 */
function readyWorld(round9: boolean): { w: World; cid: string } {
  let w = makeWorld(42, ['london']);
  for (const id of [INVESTOR_NOTE, EXITS_NOTE, FOUNDER_EXITS_NOTE, LIQUIDITY_NOTE, ROUND8_NOTE])
    w = announce(w, id);
  if (round9) w = announce(w, ROUND9_NOTE);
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

/** Market value (cap) at listing and after each of `months` month ends. */
function path(w: World, cid: string, months: number): number[] {
  const out = [cap(w.companies[cid]!)];
  for (let i = 0; i < months; i++) {
    w = settle(w, 'london', 1);
    out.push(cap(w.companies[cid]!));
  }
  return out;
}

describe('round 9: a listing keeps its value', () => {
  it('before round 9 a fast-growing listing loses most of its value in a few months', () => {
    const { w, cid } = readyWorld(false);
    const p = path(list(w, cid), cid, 4);
    expect(p[4]! / p[0]!).toBeLessThan(0.5);
  });

  it('with round 9 it holds near its listing value as the anchor fades slowly', () => {
    const { w, cid } = readyWorld(true);
    const listed = list(w, cid);
    expect(listed.companies[cid]!.ipo!.listPrice).toBe(listed.companies[cid]!.ipo!.price);
    const p = path(listed, cid, 4);
    for (let i = 1; i <= 4; i++)
      // The anchor's fade, less the month's noise (±6%).
      expect(p[i]! / p[0]!).toBeGreaterThan(LIQUIDITY.anchorFade ** i * 0.9);
  });

  it('a company listed before round 9 climbs back toward its listing value after it', () => {
    const { w, cid } = readyWorld(false);
    let listed = list(w, cid);
    const listCap = cap(listed.companies[cid]!);
    listed = settle(listed, 'london', 3);
    const fallen = cap(listed.companies[cid]!);
    expect(fallen / listCap).toBeLessThan(0.6);
    const after = settle(announce(listed, ROUND9_NOTE), 'london', 4);
    expect(cap(after.companies[cid]!)).toBeGreaterThan(fallen * 1.25);
  });

  it('AI companies on the exchange have no anchor', () => {
    const { w } = readyWorld(true);
    const ai = Object.values(w.companies).filter((c) => c.ai && c.ipo?.status === 'listed');
    expect(ai.length).toBeGreaterThan(0);
    for (const c of ai) expect(listingAnchor(w, c)).toBe(0);
  });
});

describe('round 9: the insiders’ quiet period', () => {
  /** A listed founder past the lock-up, the month a day long (as on the live game). */
  function sellable(round9: boolean) {
    const { w, cid } = readyWorld(round9);
    let x = list(w, cid);
    x = settle(x, 'london', 2);
    x = edit(x, (d) => {
      d.markets.london!.monthMs = DAY;
    });
    const m = x.markets.london!;
    const at = (share: number) => m.settledAt! + DAY * share;
    const sell = (share: number) =>
      tryRun(x, F, { type: 'shares.sell', companyId: cid, pctBps: 1_000 }, at(share));
    return { sell };
  }

  it('before round 9 founders can’t sell in the last quarter of a month', () => {
    const { sell } = sellable(false);
    expect(sell(0.5).ok).toBe(true);
    const late = sell(0.8);
    expect(late.ok).toBe(false);
    if (!late.ok) expect(late.error.code).toBe('shares.blackout');
  });

  it('with round 9 only the last tenth is quiet, and it says when trading opens', () => {
    const { sell } = sellable(true);
    expect(sell(0.8).ok).toBe(true);
    const late = sell(0.95);
    expect(late.ok).toBe(false);
    if (!late.ok) {
      expect(late.error.code).toBe('shares.blackout');
      // 5% of a day: 72 minutes, about an hour.
      expect(late.error.message).toContain('insiders can trade again in about an hour');
    }
  });
});
