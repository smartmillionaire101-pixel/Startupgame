/**
 * Founder exits (FOUNDER_EXITS_NOTE), round 7 feedback: "when I acquire a
 * company I don't see them to be able to manage them". A company you buy
 * stays a subsidiary you see and run; merge it in when you choose.
 */
import { describe, expect, it } from 'vitest';
import type { World } from '../src/types.js';
import { produce } from 'immer';
import { playerView } from '../src/views.js';
import { addFounder, companyOf, run } from './helpers.js';
import { F, cash, co, fund, world } from './founder-exits-helpers.js';

describe('acquired companies stay visible and manageable', () => {
  const B = 'u_buyer';
  function pair(on: boolean) {
    let w = world(on);
    w = addFounder(w, B, 'london', 'Buyco');
    w = fund(w, 0);
    // The buyer has money for the deal.
    w = produce(w, (x) => {
      const b = companyOf(x, B);
      const m = x.markets.london!;
      x.accounts[m.ext.genesis]!.balance -= 500_000_000_00;
      x.accounts[b.account]!.balance += 500_000_000_00;
    });
    return w;
  }

  function buy(w: World): World {
    const target = co(w);
    const r = run(w, B, {
      type: 'acquire.propose',
      buyerCompanyId: companyOf(w, B).id,
      targetCompanyId: target.id,
      price: 10_000_000_00,
      retention: 0,
    } as never);
    const deal = Object.values(r.world.deals).find(
      (d) => d.companyId === target.id && d.terms.kind === 'acquisition',
    )!;
    return run(r.world, F, { type: 'deal.act', dealId: deal.id, action: 'accept' }).world;
  }

  it('a same-city acquisition is a subsidiary the buyer sees and runs (not merged away)', () => {
    const w = buy(pair(true));
    const targetId = Object.values(w.companies).find((c) => c.name === 'Alafia')!.id;
    const t = w.companies[targetId]!;
    expect(t.status).toBe('active');
    expect(t.parentId).toBe(companyOf(w, B).id);
    const v = playerView(w, B)!;
    const sub = v.companies.find((c) => c.id === targetId)!;
    expect(sub).toBeDefined();
    expect(sub.parentName).toBe('Buyco');
    expect(sub.canMerge).toBe(true);
    expect(v.companies.find((c) => c.name === 'Buyco')!.subsidiaries.map((s) => s.id)).toContain(
      targetId,
    );
    // The seller no longer runs it.
    expect(w.players[F]!.companyIds).not.toContain(targetId);
    // The buyer can run it like any company it founded.
    const r = run(w, B, {
      type: 'company.strategy',
      companyId: targetId,
      marketingBudget: 1000_00,
    });
    expect(r.world.companies[targetId]!.marketingBudget).toBe(1000_00);
  });

  it('merges a subsidiary in on request', () => {
    let w = buy(pair(true));
    const targetId = Object.values(w.companies).find((c) => c.name === 'Alafia')!.id;
    const buyer = companyOf(w, B);
    const cashBefore = cash(w, buyer.account) + cash(w, w.companies[targetId]!.account);
    w = run(w, B, { type: 'company.merge', companyId: targetId }).world;
    expect(w.companies[targetId]!.status).toBe('acquired');
    expect(w.players[B]!.companyIds).not.toContain(targetId);
    expect(cash(w, companyOf(w, B).account)).toBe(cashBefore);
  });

  it('before the note a same-city target is merged at once (as before)', () => {
    const w = buy(pair(false));
    const t = Object.values(w.companies).find((c) => c.name === 'Alafia')!;
    expect(t.status).toBe('acquired');
  });
});
