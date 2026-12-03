/**
 * Founder exits (FOUNDER_EXITS_NOTE), round 7 feedback at Series A: "the
 * company is valued at that much but when I want to sell my shares I get
 * unfair pricing; also restricts me on how much I can sell". Secondaries
 * anchor on the last round price with a modest momentum discount and a cap
 * by stage; one sale a month and the year's cap stop round-tripping.
 */
import { describe, expect, it } from 'vitest';
import { produce } from 'immer';
import { sharesOf } from '../src/captable.js';
import { referencePrice, SECONDARY, secondaryCap } from '../src/exits.js';
import { usdToLocal } from '../src/helpers.js';
import { wealthView } from '../src/wealth.js';
import type { World } from '../src/types.js';
import { companyOf, run, tryRun } from './helpers.js';
import { F, co, personal, seriesA, world } from './founder-exits-helpers.js';

describe('founder secondaries', () => {
  /** A Series A company a few months after its round (no round alongside). */
  const later = (w: World) =>
    produce(w, (x) => {
      companyOf(x, F).lastRaiseMonth = x.markets.london!.month - 6;
    });

  it('a Series A founder sells 20% of a stake worth millions at 75–90% of the last round price', () => {
    const w = later(seriesA(world(true)));
    const c = co(w);
    const shares = sharesOf(c.capTable, F);
    const mark = shares * referencePrice(c);
    expect(mark).toBeGreaterThan(usdToLocal(w, w.markets.london!, 9_000_000));
    // The wealth card marks the stake at the same price a sale starts from.
    const item = wealthView(w, w.players[F]!).shares.items.find((x) => x.companyId === c.id)!;
    expect(item.secondary).toBeDefined();
    expect(item.secondary!.blocked).toBeNull();
    expect(item.secondary!.capBps).toBeGreaterThanOrEqual(2_500);
    const before = personal(w);
    const r = run(w, F, {
      type: 'exit.secondary',
      companyId: c.id,
      pctBps: 2_000,
      buyerKind: 'fund',
    });
    const price = r.result.price as number;
    const slice = (mark * 2_000) / 10_000;
    expect(price / slice).toBeGreaterThanOrEqual(0.75);
    expect(price / slice).toBeLessThanOrEqual(0.9);
    expect(personal(r.world) - before).toBe(r.result.net);
    // The cap table moved: the founder holds 20% fewer shares; nobody else is diluted.
    expect(sharesOf(co(r.world).capTable, F)).toBe(shares - Math.floor((shares * 2_000) / 10_000));
  });

  it('caps by stage, adds room alongside a round, halves when cooling', () => {
    const fresh = seriesA(world(true));
    expect(secondaryCap(fresh, co(fresh)).bps).toBe(
      SECONDARY.capBps['series-a'] + SECONDARY.alongsideCapBps,
    );
    const w = later(fresh);
    expect(secondaryCap(w, co(w)).bps).toBe(SECONDARY.capBps['series-a']);
    const cooling = produce(w, (x) => {
      const h = companyOf(x, F).finance.history;
      h[h.length - 1]!.revenue = Math.round(h[h.length - 4]!.revenue * 0.8);
    });
    expect(secondaryCap(cooling, co(cooling)).bps).toBe(SECONDARY.capBps['series-a'] / 2);
    const early = world(true);
    expect(secondaryCap(early, co(early)).bps).toBe(SECONDARY.capBps.early);
  });

  it('no infinite money: one sale a month, and the year’s cap holds', () => {
    let w = later(seriesA(world(true)));
    const c = co(w).id;
    w = run(w, F, { type: 'exit.secondary', companyId: c, pctBps: 2_000, buyerKind: 'fund' }).world;
    const again = tryRun(w, F, {
      type: 'exit.secondary',
      companyId: c,
      pctBps: 500,
      buyerKind: 'fund',
    });
    expect(again.ok).toBe(false);
    if (!again.ok) expect(again.error.message).toMatch(/next month/);
    // Next month, only what is left of the 30% a year.
    w = produce(w, (x) => {
      x.markets.london!.month += 1;
      companyOf(x, F).lastRaiseMonth! -= 0;
    });
    const over = tryRun(w, F, {
      type: 'exit.secondary',
      companyId: c,
      pctBps: 1_500,
      buyerKind: 'fund',
    });
    expect(over.ok).toBe(false);
    if (!over.ok) expect(over.error.message).toMatch(/at most 30%/);
  });

  it('without the note the old rules stand', () => {
    const w = seriesA(world(false));
    expect(secondaryCap(w, co(w)).bps).toBe(2_500);
  });
});
