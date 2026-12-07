/**
 * Founder exits (FOUNDER_EXITS_NOTE), round 7 feedback at Series A: "when I
 * try to sell to investors valuation sucks". Realistic, explained round
 * valuations; worlds without the note price exactly as before.
 */
import { describe, expect, it } from 'vitest';
import { produce } from 'immer';
import { usdToLocal } from '../src/helpers.js';
import { BRANCHES_NOTE } from '../src/releases.js';
import { valueCompany } from '../src/valuation.js';
import { companyOf } from './helpers.js';
import { F, co, seriesA, world } from './founder-exits-helpers.js';

describe('valuation (founder-exits rebalance)', () => {
  it('prices a healthy Series A company realistically, and says why', () => {
    const w = seriesA(world(true));
    const c = co(w);
    const m = w.markets.london!;
    const v = valueCompany(w, c, 'series-b');
    // ~US$1.4m ARR growing 7% a month, after a US$30m post-money Series A.
    expect(v.value).toBeGreaterThan(usdToLocal(w, m, 30_000_000));
    expect(v.drivers).toBeDefined();
    expect(v.drivers!.growth).toBeGreaterThan(0.06);
    expect(v.drivers!.anchor).toBeGreaterThanOrEqual(c.capTable.lastPostMoney);
    // The pre-money a Series A company sees for its A (fresh, no round yet) is realistic too.
    const fresh = produce(w, (x) => {
      const cc = companyOf(x, F);
      cc.capTable.lastPostMoney = 0;
    });
    const a = valueCompany(fresh, co(fresh), 'series-a').value;
    expect(a).toBeGreaterThan(usdToLocal(w, m, 20_000_000));
    // Before the note the same company was priced off revenue alone, far lower.
    const old = produce(fresh, (x) => {
      x.announcements = [BRANCHES_NOTE];
    });
    expect(valueCompany(old, co(old), 'series-a').value).toBeLessThan(a * 0.8);
  });

  it('holds a growing company up against its last round; a shrinking one can fall', () => {
    const w = seriesA(world(true));
    const post = co(w).capTable.lastPostMoney;
    const shrinking = produce(w, (x) => {
      const h = companyOf(x, F).finance.history;
      for (let i = 0; i < 4; i++) h[h.length - 1 - i]!.revenue = Math.round(1000_00 * (1 + i));
    });
    const v = valueCompany(shrinking, co(shrinking), 'series-b');
    expect(v.drivers!.stepUp).toBeLessThan(1);
    expect(v.value).toBeLessThan(post);
    expect(valueCompany(w, co(w), 'series-b').value).toBeGreaterThan(post);
  });

  it('is deterministic', () => {
    const a = seriesA(world(true));
    const b = seriesA(world(true));
    expect(valueCompany(a, co(a), 'series-b')).toEqual(valueCompany(b, co(b), 'series-b'));
  });
});
