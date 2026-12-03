import { describe, expect, it } from 'vitest';
import { produce } from 'immer';
import {
  AWAY_GRACE_MIN,
  MAX_HOME_GUESTS,
  VISIT_MIN,
  homeMinute,
  liveHomeGuests,
} from '../src/homeguests.js';
import { FEEDBACK_NOTE } from '../src/releases.js';
import { playerView } from '../src/views.js';
import type { HomeGuest, World } from '../src/types.js';
import { addFounder, careerWorld, run, settle, T0, tryRun } from './helpers.js';

/**
 * Player feedback: "The friends are not leaving my house. I even left and
 * came back, they are still there." A visit has an end now, and every way
 * out of it ends it.
 */
const F = 'u_founder';
const me = (w: World) => w.players[F]!;
/** A real millisecond count that is `min` game minutes (a day-long test month). */
const MIN_MS = 86_400_000 / (30 * 24 * 60);
const at = (min: number) => T0 + Math.round(min * MIN_MS);

function world(): World {
  const w0 = run(careerWorld(42, ['lagos']), null, {
    type: 'system.announce',
    id: FEEDBACK_NOTE,
    text: 'Notes.',
  }).world;
  return produce(addFounder(w0), (d) => {
    d.accounts[d.players[F]!.accounts.local]!.balance += 5_000_000_00;
  });
}

const invite = (w: World, personId: string, now = T0) =>
  run(w, F, { type: 'home.invite', personId }, now).world;
const guestsView = (w: World, now: number) =>
  (
    playerView(w, F, { now, monthMs: 86_400_000 })!.me as unknown as {
      homeGuests: { now: number; guests: HomeGuest[] } | null;
    }
  ).homeGuests!;

describe('home guests: a visit has an end', () => {
  it('an invite records the guest until VISIT_MIN game minutes from now', () => {
    const w = invite(world(), 'npc:lagos:1');
    const g = me(w).homeGuests!;
    expect(g).toHaveLength(1);
    expect(g[0]!.personId).toBe('npc:lagos:1');
    expect(g[0]!.until - g[0]!.since).toBe(VISIT_MIN);
    const v = guestsView(w, T0);
    expect(v.guests.map((x) => x.personId)).toEqual(['npc:lagos:1']);
    expect(v.now).toBe(homeMinute(w, me(w), T0));
  });

  it('after the visit is over they are gone from the view, with no command needed', () => {
    const w = invite(world(), 'npc:lagos:1');
    expect(guestsView(w, at(VISIT_MIN - 2)).guests).toHaveLength(1);
    expect(guestsView(w, at(VISIT_MIN + 2)).guests).toHaveLength(0);
  });

  it('two or three friends each get their own visit; asking again extends it', () => {
    let w = invite(world(), 'npc:lagos:1');
    w = invite(w, 'npc:lagos:2', at(10));
    w = invite(w, 'npc:lagos:3', at(20));
    expect(guestsView(w, at(25)).guests.map((g) => g.personId)).toEqual([
      'npc:lagos:1',
      'npc:lagos:2',
      'npc:lagos:3',
    ]);
    // The first goes home first.
    expect(guestsView(w, at(VISIT_MIN + 5)).guests.map((g) => g.personId)).toEqual([
      'npc:lagos:2',
      'npc:lagos:3',
    ]);
  });

  it('at most MAX_HOME_GUESTS at once: whoever came first leaves to make room', () => {
    let w = world();
    const g = Array.from({ length: MAX_HOME_GUESTS + 1 }, (_, i) => ({
      personId: `npc:lagos:${i + 1}`,
      name: `Guest ${i + 1}`,
      kind: 'local' as const,
      since: 0,
      until: 0,
    }));
    const now = homeMinute(w, me(w), T0);
    w = produce(w, (d) => {
      d.players[F]!.homeGuests = g.map((x) => ({ ...x, since: now, until: now + 100 }));
    });
    const live = liveHomeGuests(w, me(w), T0);
    expect(live).toHaveLength(MAX_HOME_GUESTS);
    expect(live[0]!.personId).toBe('npc:lagos:2');
  });
});

describe('home guests: every way a visit ends', () => {
  it('say goodbye to one guest, then ask everyone to leave', () => {
    let w = invite(world(), 'npc:lagos:1');
    w = invite(w, 'npc:lagos:2');
    w = invite(w, 'npc:lagos:3');
    const one = run(w, F, { type: 'home.guests.leave', personId: 'npc:lagos:2' }, at(5));
    expect(one.result.left).toEqual(['npc:lagos:2']);
    expect(me(one.world).homeGuests!.map((g) => g.personId)).toEqual([
      'npc:lagos:1',
      'npc:lagos:3',
    ]);
    const all = run(one.world, F, { type: 'home.guests.leave' }, at(6));
    expect(all.result.left).toHaveLength(2);
    expect(all.result.message).toMatch(/said goodbye/);
    expect(me(all.world).homeGuests).toBeUndefined();
    expect(guestsView(all.world, at(7)).guests).toHaveLength(0);
  });

  it('going out: they stay a little, and are gone once you’re out long enough', () => {
    const w = invite(world(), 'npc:lagos:1');
    const out = run(w, F, { type: 'home.guests.leave', away: true }, at(10)).world;
    // Back quickly: still there.
    expect(guestsView(out, at(10 + AWAY_GRACE_MIN - 5)).guests).toHaveLength(1);
    // Back after a while (still well inside the visit's own end): gone.
    expect(guestsView(out, at(10 + AWAY_GRACE_MIN + 5)).guests).toHaveLength(0);
    expect(10 + AWAY_GRACE_MIN + 5).toBeLessThan(VISIT_MIN);
  });

  it('going to bed ends the day: everyone goes home', () => {
    const w = invite(world(), 'npc:lagos:1');
    const r = run(w, F, { type: 'home.act', act: 'sleep' }, at(5));
    expect(me(r.world).homeGuests).toBeUndefined();
    expect(r.result.guestsLeft).toBe(true);
  });

  it('flying to another city: nobody is over at yours', () => {
    let w = invite(world(), 'npc:lagos:1');
    w = produce(w, (d) => {
      d.players[F]!.location = { market: 'nairobi', since: T0 } as never;
    });
    expect(liveHomeGuests(w, me(w), at(5))).toHaveLength(0);
  });

  it('the month’s end clears everyone', () => {
    const w = settle(invite(world(), 'npc:lagos:1'), 'lagos', 1);
    expect(me(w).homeGuests).toBeUndefined();
  });

  it('saved games with stuck guests are clean when read: malformed, past or duplicated', () => {
    let w = world();
    const now = homeMinute(w, me(w), T0);
    w = produce(w, (d) => {
      d.players[F]!.homeGuests = [
        // The stuck one: a visit from long ago.
        { personId: 'npc:lagos:1', name: 'Old', kind: 'local', since: 0, until: 10 },
        // Malformed.
        { personId: '', name: 'X', kind: 'local', since: now, until: now + 5 },
        { personId: 'npc:lagos:3', name: 'Y', kind: 'local' } as unknown as HomeGuest,
        // A real one, listed twice: once.
        { personId: 'npc:lagos:4', name: 'Z', kind: 'local', since: now, until: now + 50 },
        { personId: 'npc:lagos:4', name: 'Z', kind: 'local', since: now, until: now + 60 },
      ];
    });
    expect(guestsView(w, T0).guests.map((g) => g.personId)).toEqual(['npc:lagos:4']);
    // The next home command writes the clean list back.
    const r = run(w, F, { type: 'home.guests.leave', personId: 'nobody' }, T0);
    expect(me(r.world).homeGuests!.map((g) => g.personId)).toEqual(['npc:lagos:4']);
  });

  it('bookkeeping only: the invite costs and lifts exactly what it did', () => {
    const w = world();
    const r = tryRun(w, F, { type: 'home.invite', personId: 'npc:lagos:1' });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const before = w.accounts[me(w).accounts.local]!.balance;
    const after = r.world.accounts[me(r.world).accounts.local]!.balance;
    expect(before - after).toBe((r.result as { cost: number }).cost);
  });

  it('deterministic: the same commands give the same guests', () => {
    const a = invite(invite(world(), 'npc:lagos:1'), 'npc:lagos:2', at(3));
    const b = invite(invite(world(), 'npc:lagos:1'), 'npc:lagos:2', at(3));
    expect(me(a).homeGuests).toEqual(me(b).homeGuests);
  });
});
