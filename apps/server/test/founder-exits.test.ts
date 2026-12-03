/**
 * Founder exits through the API (FOUNDER_EXITS_NOTE): the dev scenario route,
 * selling a company from an offer, founder loans and secondaries, and the
 * guard that keeps the dev-only command away from clients.
 */
import { describe, expect, it } from 'vitest';
import { RELEASE_NOTE } from '../src/release.js';
import { api, founderSetup, makeApp, playAsGuest, signIn } from './helpers.js';

async function setup(env: Record<string, string> = {}) {
  const { app, game } = await makeApp({ env });
  await game.execute(null, { type: 'system.announce', ...RELEASE_NOTE });
  const s = api(app, await playAsGuest(app));
  expect((await s.command(founderSetup('sidi_exits'))).statusCode).toBe(200);
  const view = (await s.get('/api/state')).json().view;
  return { app, game, s, companyId: view.companies[0].id as string };
}

describe('founder exits over the API', () => {
  it('sets a company up at Series A with an offer (dev tools), and the founder sells it', async () => {
    const { app, s, companyId } = await setup();
    const r = await s.post('/api/dev/scenario', { companyId, scenario: 'offer' });
    expect(r.statusCode).toBe(200);
    let view = (await s.get('/api/state')).json().view;
    const sale = view.companies[0].sale;
    expect(view.companies[0].lastRound).toBe('series-a');
    expect(sale.offers.length).toBe(1);
    expect(sale.offers[0].waterfall[0].you).toBe(true);
    // Someone else can't set up another founder's company.
    const other = api(app, await signIn(app, '+2348030000009'));
    await other.command(founderSetup('other_one'));
    expect(
      (await other.post('/api/dev/scenario', { companyId, scenario: 'offer' })).statusCode,
    ).toBe(404);
    // Accept: the fund votes yes, the sale closes, the founder is paid and has an exit record.
    const before = view.accounts.local.balance;
    const acc = await s.command({
      type: 'deal.act',
      dealId: sale.offers[0].dealId,
      action: 'accept',
    });
    expect(acc.statusCode).toBe(200);
    view = (await s.get('/api/state')).json().view;
    expect(view.companies[0].status).toBe('acquired');
    expect(view.accounts.local.balance).toBeGreaterThan(before);
    expect(view.exits[0].companyId).toBe(companyId);
  });

  it('puts a company up for sale, records founder loans and repays them, sells a secondary', async () => {
    const { s, companyId } = await setup();
    await s.post('/api/dev/scenario', { companyId, scenario: 'series-a' });
    const start = await s.command({ type: 'company.sale.start', companyId });
    expect(start.statusCode).toBe(200);
    expect(start.json().result.bids).toBeGreaterThan(0);
    // Asking again at once is refused with the reason (a rule error, 422).
    expect((await s.command({ type: 'company.sale.start', companyId })).statusCode).toBe(422);
    const inj = await s.command({ type: 'company.inject', companyId, amount: 100_000 });
    expect(inj.json().result.message).toMatch(/founder loan/);
    let view = (await s.get('/api/state')).json().view;
    const loan = view.companies[0].founderFinance.founderLoans[0];
    expect(loan.owed).toBe(100_000);
    const rep = await s.command({ type: 'company.repayFounder', companyId, amount: loan.maxRepay });
    expect(rep.statusCode).toBe(200);
    const sec = await s.command({
      type: 'exit.secondary',
      companyId,
      pctBps: 2_000,
      buyerKind: 'fund',
    });
    expect(sec.statusCode).toBe(200);
    view = (await s.get('/api/state')).json().view;
    expect(view.me.wealth.realised.proceeds).toBeGreaterThan(0);
  });

  it('never accepts the dev-only command from a client, and the route needs dev tools', async () => {
    const { s, companyId } = await setup();
    const r = await s.command({ type: 'company.devScenario', companyId, scenario: 'offer' });
    expect(r.statusCode).toBeGreaterThanOrEqual(400);
    const off = await setup({ DEV_TOOLS: '0' });
    const route = await off.s.post('/api/dev/scenario', {
      companyId: off.companyId,
      scenario: 'offer',
    });
    expect(route.statusCode).toBe(404);
  });
});
