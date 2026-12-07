/** Shared set-up for the founder-exits tests (FOUNDER_EXITS_NOTE). */
import { produce } from 'immer';
import { BRANCHES_NOTE, FOUNDER_EXITS_NOTE } from '../src/releases.js';
import type { Company, World } from '../src/types.js';
import { companyOf, makeWorld, run } from './helpers.js';

export const F = 'u_founder';
export const co = (w: World): Company => companyOf(w, F);
export const announce = (w: World, id: string) =>
  run(w, null, { type: 'system.announce', id, text: 'Update.' }).world;

/** A London SaaS founder; the founder-exits note logged when `on`. */
export function world(on: boolean, seed = 21): World {
  let w = makeWorld(seed, ['london', 'lagos']);
  w = announce(w, on ? FOUNDER_EXITS_NOTE : BRANCHES_NOTE);
  w = run(w, F, {
    type: 'player.create',
    handle: 'h_sidi',
    name: 'Sidi Founder',
    role: 'founder',
    backgroundId: 'f-engineer',
    market: 'london',
    company: {
      name: 'Alafia',
      industry: 'saas',
      revenueModel: 'subscription',
      idea: 'Software for clinics',
      incorporation: 'local',
    },
  }).world;
  return w;
}

/** The same company at Series A (a year of growth, a Series A from an AI fund). */
export const seriesA = (w: World, scenario: 'series-a' | 'offer' = 'series-a') =>
  run(w, null, { type: 'company.devScenario', companyId: co(w).id, scenario }).world;

/** Put money in the company from outside the books. */
export const fund = (w: World, amount: number) =>
  produce(w, (x) => {
    const c = companyOf(x, F);
    const m = x.markets[c.market]!;
    x.accounts[m.ext.genesis]!.balance -= amount;
    x.accounts[c.account]!.balance += amount;
  });

export const cash = (w: World, id: string) => w.accounts[id]!.balance;
export const personal = (w: World) => cash(w, w.players[F]!.accounts.local);
