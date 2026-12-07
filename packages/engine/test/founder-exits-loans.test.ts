/**
 * Founder exits (FOUNDER_EXITS_NOTE), round 7 feedback: "the company owes me
 * money that I loaned it, there's no way to be repaid back". Money put in
 * without shares is a founder loan; the company repays it from the bank (a
 * month of costs kept), from an equity round, or from a sale.
 */
import { describe, expect, it } from 'vitest';
import { produce } from 'immer';
import * as deals from '../src/deals.js';
import { FOUNDER_LOANS } from '../src/founderfinance.js';
import { FOUNDER_EXITS_NOTE, founderExitsOn } from '../src/releases.js';
import { playerView } from '../src/views.js';
import { companyOf, moneyByCurrency, run, tryRun } from './helpers.js';
import { F, announce, co, fund, personal, world } from './founder-exits-helpers.js';

describe('founder loans', () => {
  it('records money put in without shares as a founder loan (only with the note)', () => {
    let w = world(true);
    const before = personal(w);
    w = run(w, F, { type: 'company.inject', companyId: co(w).id, amount: 1_000_000 }).world;
    expect(co(w).founderLoans?.[F]).toBe(1_000_000);
    expect(personal(w)).toBe(before - 1_000_000);
    let old = world(false);
    old = run(old, F, { type: 'company.inject', companyId: co(old).id, amount: 1_000_000 }).world;
    expect(co(old).founderLoans?.[F]).toBeUndefined();
  });

  it('repays what the company can spare, keeping a month of costs, and conserves money', () => {
    let w = world(true);
    w = run(w, F, {
      type: 'company.contribute',
      companyId: co(w).id,
      amount: 5_000_000,
      as: 'loan',
    }).world;
    const view = playerView(w, F)!.companies[0]!.founderFinance;
    const loan = view.founderLoans[0]!;
    expect(loan.owed).toBe(5_000_000);
    expect(loan.maxRepay).toBeLessThanOrEqual(loan.owed);
    const start = moneyByCurrency(w);
    // More than it can spare is refused with the reason.
    if (loan.maxRepay < loan.owed) {
      const r = tryRun(w, F, {
        type: 'company.repayFounder',
        companyId: co(w).id,
        amount: loan.owed,
      });
      expect(r.ok).toBe(false);
      if (!r.ok) expect(r.error.code).toBe('repay.keep');
    }
    const amt = Math.max(1, Math.min(loan.maxRepay, 1_000_000));
    const before = personal(w);
    w = run(w, F, { type: 'company.repayFounder', companyId: co(w).id, amount: amt }).world;
    expect(personal(w)).toBe(before + amt);
    expect(co(w).founderLoans?.[F] ?? 0).toBe(5_000_000 - amt);
    expect(moneyByCurrency(w)).toEqual(start);
  });

  it('refuses repayment while wages are owed (no paying yourself first)', () => {
    let w = world(true);
    w = run(w, F, {
      type: 'company.contribute',
      companyId: co(w).id,
      amount: 5_000_000,
      as: 'loan',
    }).world;
    w = produce(w, (x) => {
      companyOf(x, F).finance.unpaidPayroll = 100_00;
    });
    const r = tryRun(w, F, { type: 'company.repayFounder', companyId: co(w).id, amount: 100 });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error.code).toBe('repay.blocked');
  });

  it('lend-and-repay is never a money machine: the founder ends where they started', () => {
    let w = fund(world(true), 50_000_000_00);
    const start = personal(w);
    for (let i = 0; i < 5; i++) {
      w = run(w, F, { type: 'company.inject', companyId: co(w).id, amount: 2_000_000 }).world;
      w = run(w, F, { type: 'company.repayFounder', companyId: co(w).id, amount: 2_000_000 }).world;
    }
    expect(personal(w)).toBe(start);
    expect(co(w).founderLoans?.[F] ?? 0).toBe(0);
  });

  it('an equity round repays founder loans, up to a quarter of the round', () => {
    let w = produce(world(true), (x) => {
      const m = x.markets.london!;
      x.accounts[m.ext.genesis]!.balance -= 50_000_000;
      x.accounts[x.players[F]!.accounts.local]!.balance += 50_000_000;
    });
    w = run(w, F, {
      type: 'company.contribute',
      companyId: co(w).id,
      amount: 50_000_000,
      as: 'loan',
    }).world;
    const c = co(w);
    const fundId = Object.values(w.funds).find((f) => f.market === 'london' && !f.managerId)!.id;
    w = produce(w, (x) => {
      const m = x.markets.london!;
      x.accounts[m.ext.genesis]!.balance -= 100_000_000;
      x.accounts[x.funds[fundId]!.account]!.balance += 100_000_000;
    });
    const before = personal(w);
    // A priced round from the fund, executed through the deal card.
    const { openDeal, executeDeal } = deals;
    w = produce(w, (x) => {
      const d = openDeal(x, {
        companyId: c.id,
        proposer: { kind: 'fund', id: fundId },
        counterparty: { kind: 'company', id: c.id },
        terms: {
          kind: 'investment',
          instrument: 'priced',
          stage: 'seed',
          amount: 100_000_000,
          valuation: 400_000_000,
          liquidationMultiple: 1,
          participating: false,
          proRata: true,
          boardSeat: false,
          vetoOnSale: false,
          poolTopUpBps: 0,
        },
        by: fundId,
      });
      executeDeal(x, d, F, { approved: true });
    });
    const repaid = personal(w) - before;
    expect(repaid).toBe(Math.floor(100_000_000 * FOUNDER_LOANS.roundShare));
    expect(co(w).founderLoans?.[F]).toBe(50_000_000 - repaid);
  });

  it('saved games: money put in before the note becomes a founder loan when it is logged', () => {
    let w = world(false);
    w = run(w, F, { type: 'company.inject', companyId: co(w).id, amount: 3_000_000 }).world;
    expect(co(w).founderLoans?.[F]).toBeUndefined();
    w = announce(w, FOUNDER_EXITS_NOTE);
    expect(founderExitsOn(w)).toBe(true);
    expect(co(w).founderLoans?.[F]).toBe(3_000_000);
    // Re-announcing (every server boot) doesn't count it twice.
    w = announce(w, FOUNDER_EXITS_NOTE);
    expect(co(w).founderLoans?.[F]).toBe(3_000_000);
  });
});
