import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { AWAY_GRACE_MIN, VISIT_MIN } from '@runway/engine';
import { RELEASE_NOTE } from '../src/release.js';
import { T0, api, founderSetup, makeApp, playAsGuest } from './helpers.js';

/**
 * Player feedback: "The friends are not leaving my house. I even left and
 * came back, they are still there." Through the API: a visit shows in the
 * state with its end, ends on its own, on goodbye and soon after you go
 * out, and a saved world read back after its guests' time is over shows
 * nobody (and the designer comes and goes the same way).
 */
const dirs: string[] = [];
afterEach(() => {
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});

/** Real ms per game minute with the server's month (MONTH_MINUTES default 1440). */
const MS_PER_MIN = 86_400_000 / (30 * 24 * 60);

type Guests = { now: number; guests: { personId: string; until: number; kind: string }[] };

async function setup(path?: string) {
  let now = T0;
  const made = await makeApp({ now: () => now, ...(path ? { path } : {}) });
  await made.game.execute(null, { type: 'system.announce', ...RELEASE_NOTE });
  const cookie = await playAsGuest(made.app);
  const call = api(made.app, cookie);
  const r = await call.command(founderSetup('host_hana'));
  expect(r.statusCode, r.body).toBe(200);
  const guests = async () => (await call.get('/api/state')).json().view.me.homeGuests as Guests;
  return {
    ...made,
    call,
    guests,
    cookie,
    at: (min: number) => (now = T0 + Math.round(min * MS_PER_MIN)),
  };
}

describe('home visits through the API', () => {
  it('invite → in the state with an end; gone after it with no command; goodbye ends it early', async () => {
    const s = await setup();
    for (const n of [1, 2, 3])
      expect(
        (await s.call.command({ type: 'home.invite', personId: `npc:lagos:${n}` })).statusCode,
      ).toBe(200);
    let g = await s.guests();
    expect(g.guests.map((x) => x.personId)).toEqual(['npc:lagos:1', 'npc:lagos:2', 'npc:lagos:3']);
    for (const x of g.guests) expect(x.until - g.now).toBe(VISIT_MIN);

    s.at(10);
    const bye = await s.call.command({ type: 'home.guests.leave', personId: 'npc:lagos:2' });
    expect(bye.statusCode).toBe(200);
    expect(bye.json().result.left).toEqual(['npc:lagos:2']);
    g = await s.guests();
    expect(g.guests.map((x) => x.personId)).toEqual(['npc:lagos:1', 'npc:lagos:3']);

    s.at(VISIT_MIN + 5);
    expect((await s.guests()).guests).toEqual([]);
  });

  it('going out: back soon they’re still there, back later they’ve gone', async () => {
    const s = await setup();
    await s.call.command({ type: 'home.invite', personId: 'npc:lagos:1' });
    s.at(5);
    expect((await s.call.command({ type: 'home.guests.leave', away: true })).statusCode).toBe(200);
    s.at(5 + AWAY_GRACE_MIN - 3);
    expect((await s.guests()).guests).toHaveLength(1);
    s.at(5 + AWAY_GRACE_MIN + 3);
    expect((await s.guests()).guests).toHaveLength(0);
  });

  it('a saved world read back after the visit shows nobody, and the next command cleans it', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'runway-visits-'));
    dirs.push(dir);
    const path = join(dir, 'w.db');
    const a = await setup(path);
    await a.call.command({ type: 'home.invite', personId: 'npc:lagos:1' });
    await a.call.command({ type: 'home.invite', personId: 'npc:lagos:2' });
    const id = Object.values(a.game.current.players).find((p) => !p.ai)!.id;
    expect(a.game.current.players[id]!.homeGuests).toHaveLength(2);
    await a.app.close();

    // The server restarts much later: the world loads (snapshot + replay) with the guests in it…
    let now = T0 + Math.round((VISIT_MIN + 60) * MS_PER_MIN);
    const b = await makeApp({ path, now: () => now });
    expect(b.game.current.players[id]!.homeGuests).toHaveLength(2);
    // …and the player sees nobody.
    const call = api(b.app, a.cookie);
    const v = (await call.get('/api/state')).json().view.me.homeGuests as Guests;
    expect(v.guests).toEqual([]);
    // The next home command writes the clean list back.
    now += 1000;
    expect((await call.command({ type: 'home.guests.leave' })).statusCode).toBe(200);
    expect(b.game.current.players[id]!.homeGuests).toBeUndefined();
    await b.app.close();
  });

  it('the designer comes over with a plan, then goes when you decline', async () => {
    const s = await setup();
    const p = await s.call.command({
      type: 'home.designer.propose',
      style: 'scandi',
      budget: 'essentials',
      rooms: ['0:living'],
    });
    expect(p.statusCode, p.body).toBe(200);
    const view = (await s.call.get('/api/state')).json().view.me;
    expect(view.designer.job.status).toBe('proposed');
    expect(view.homeGuests.guests.map((g: { kind: string }) => g.kind)).toEqual(['designer']);
    expect((await s.call.command({ type: 'home.designer.decline' })).statusCode).toBe(200);
    expect((await s.guests()).guests).toEqual([]);
  });
});
