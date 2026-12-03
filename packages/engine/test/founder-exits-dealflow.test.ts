/**
 * Founder exits and investor deal flow (CI regression, investor-dealflow e2e):
 * an AI founder met at a tech event pitches at its model valuation and
 * accepts an offer at that valuation. The rebalanced valuation once priced a
 * pre-revenue company raising a Series A at nothing (comparables capped at
 * 2.5× zero revenue), so its pitch read "ask 0, valuation 1" and no offer
 * could be made.
 */
import { describe, expect, it } from 'vitest';
import { produce } from 'immer';
import { usdToLocal } from '../src/helpers.js';
import { FOUNDER_EXITS_NOTE } from '../src/releases.js';
import { STAGE_FLOOR_USD, valueCompany } from '../src/valuation.js';
import { playerView } from '../src/views.js';
import type { World } from '../src/types.js';
import { makeWorld, run, tryRun } from './helpers.js';

const I = 'u_inv';

function investorWorld(seed: number): World {
  let w = makeWorld(seed, ['lagos', 'nairobi', 'london']);
  w = run(w, null, { type: 'system.announce', id: FOUNDER_EXITS_NOTE, text: 'x' }).world;
  w = run(w, I, {
    type: 'player.create',
    name: 'Ife Angel',
    handle: 'df_angelone',
    role: 'investor',
    backgroundId: 'i-exited',
    market: 'lagos',
    investor: { sectors: ['fintech', 'saas'], stages: ['pre-seed', 'seed'], checkSize: 2_000_000 },
  }).world;
  return run(w, I, { type: 'investor.tutorial', action: 'skip' }).world;
}

describe('deal flow under the founder-exits valuation', () => {
  it('a pre-revenue company raising a Series A is worth at least a seed company', () => {
    const w = investorWorld(1);
    const c = Object.values(w.companies).find((x) => x.ai && x.market === 'lagos')!;
    const pre = produce(w, (x) => {
      const cc = x.companies[c.id]!;
      cc.lastRound = 'seed';
      cc.capTable.lastPostMoney = 0;
      cc.finance.history = [];
    });
    const v = valueCompany(pre, pre.companies[c.id]!, 'series-a').value;
    const m = pre.markets.lagos!;
    const seedComps = usdToLocal(
      pre,
      m,
      STAGE_FLOOR_USD.seed * (m.data.multipleDiscount / 0.9) * m.climate,
    );
    expect(v).toBeGreaterThan(seedComps * 0.25);
  });

  it.each([1, 2, 3])(
    'AI founders met at events accept offers at their own pitch (seed %i)',
    (seed) => {
      let w = investorWorld(seed);
      const events = (playerView(w, I)!.market.techEvents ?? [])
        .filter((x) => x.status === 'on' && x.founderPitches !== false)
        .sort((a, b) => a.ticket - b.ticket);
      for (const x of events.slice(0, 2))
        w = run(w, I, { type: 'techevent.attend', eventId: x.id }).world;
      const pitches = playerView(w, I)!.investorDealFlow!.pitches.filter((x) => !x.hot);
      expect(pitches.length).toBeGreaterThanOrEqual(3);
      for (const p of pitches) {
        expect(p.pitch.valuation).toBeGreaterThan(p.pitch.ask * 1.5);
        const r = tryRun(w, I, {
          type: 'invest.propose',
          companyId: p.companyId,
          instrument: p.pitch.instrument,
          amount: Math.min(p.pitch.ask, 2_000_000),
          valuation: p.pitch.valuation,
          proRata: true,
          boardSeat: false,
          vetoOnSale: false,
        });
        expect(r.ok, r.ok ? '' : r.error.message).toBe(true);
        if (r.ok) expect((r.result as { status: string }).status).toBe('accepted');
      }
    },
  );

  it('a founder stands by the terms they pitched this month, even after another round moved the model', () => {
    let w = investorWorld(2);
    const events = (playerView(w, I)!.market.techEvents ?? [])
      .filter((x) => x.status === 'on' && x.founderPitches !== false)
      .sort((a, b) => a.ticket - b.ticket);
    w = run(w, I, { type: 'techevent.attend', eventId: events[0]!.id }).world;
    const p = playerView(w, I)!.investorDealFlow!.pitches.find((x) => !x.hot)!;
    // Another investor's round lands first: the company's last post-money triples.
    const moved = produce(w, (x) => {
      x.companies[p.companyId]!.capTable.lastPostMoney = p.pitch.valuation * 3;
    });
    const offer = {
      type: 'invest.propose' as const,
      companyId: p.companyId,
      instrument: p.pitch.instrument,
      amount: Math.min(p.pitch.ask, 2_000_000),
      valuation: p.pitch.valuation,
      proRata: true,
      boardSeat: false,
      vetoOnSale: false,
    };
    const r = run(moved, I, offer);
    expect(r.result.status).toBe('accepted');
  });
});
