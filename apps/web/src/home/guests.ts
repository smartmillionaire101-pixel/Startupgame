/**
 * Where your guests sit or stand (player feedback: "When I invite friends
 * over they are sitting on top of me").
 *
 * Before: guests took `[seats[1], seats[2], seats[0], dining]` by their
 * index in the guest list, so the third guest sat in your seat on the sofa
 * (`seats[0]`, where "Sit" puts you), a two-seat sofa or a home with no
 * seats (a house's upper floor, a plan without a sofa row) stacked everyone
 * on the dining table's one tile, a guest who replaced one who left took
 * the same index as someone still seated, and nothing moved a guest when
 * you walked to their spot.
 *
 * Now every guest holds a spot of their own (`assignSpots`, stable while
 * they stay): a sofa seat beside yours (sitting when you own a sofa), else a
 * free floor tile of their own near the sofa, never the door, never your
 * seat, never a tile you're standing on or walking to, and never where you
 * use something (unless the home has no other floor left). When you head
 * for a guest's spot, they get up and move to another (`HomeScene`).
 */
import { useEffect, useMemo, useState } from 'react';
import { MONTH_MIN } from '../gameClock';
import { key, roomAt, type HomePlan } from './layout';
import { walkable, type Grid, type Tile } from './path';

export interface GuestSpot extends Tile {
  /** On the sofa (sit); else standing. */
  sit: boolean;
  /** How good a spot it is (lower is better): the sofa first, then nearest the sofa. */
  rank?: number;
}

const DIRS = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
] as const;

/** Tiles you can walk to from the front door. */
function reachable(g: Grid, from: Tile): Set<string> {
  const seen = new Set<string>([key(from.x, from.y)]);
  const queue: Tile[] = [from];
  while (queue.length) {
    const t = queue.shift()!;
    for (const [dx, dy] of DIRS) {
      const x = t.x + dx;
      const y = t.y + dy;
      const k = key(x, y);
      if (seen.has(k) || !walkable(g, x, y)) continue;
      if (g.walls.has(`${key(t.x, t.y)}|${k}`)) continue;
      seen.add(k);
      queue.push({ x, y });
    }
  }
  return seen;
}

/**
 * Every spot a guest could take, best first: the sofa's seats beside yours
 * (`seats[0]` is yours and never offered), then free floor nearest the
 * sofa (the living room first), then the tiles where you use things.
 */
export function guestSpotList(
  plan: Pick<HomePlan, 'w' | 'h' | 'door' | 'seats' | 'rooms'>,
  grid: Grid,
  opts: {
    sofa: boolean;
    avoid?: ReadonlySet<string>;
    /** Where the room gathers (in front of the sofa): standing guests stand near it. */
    front?: Tile;
  },
): GuestSpot[] {
  const out: GuestSpot[] = [];
  const taken = new Set<string>();
  const host = plan.seats[0];
  if (host) taken.add(key(host.x, host.y));
  const door = key(plan.door.x, plan.door.y);
  taken.add(door);
  const reach = reachable(grid, plan.door);
  // The sofa's other seats (sitting on it when you own one; standing on the
  // cushions or the empty floor where it would go when you don't).
  for (const s of plan.seats.slice(1)) {
    const k = key(s.x, s.y);
    if (taken.has(k)) continue;
    if (!opts.sofa && !reach.has(k)) continue;
    taken.add(k);
    out.push({ x: s.x, y: s.y, sit: opts.sofa, rank: out.length - 100 });
  }
  // Free floor, nearest the front of the sofa (or the middle of the home without one).
  const c = opts.front ?? host ?? { x: Math.floor(plan.w / 2), y: Math.floor(plan.h / 2) };
  const living = roomAt(plan as HomePlan, (host ?? c).x, (host ?? c).y);
  const inside = (x: number, y: number) =>
    // Not in the doorway: the tile inside the front door stays clear to come in.
    !(Math.abs(x - plan.door.x) + Math.abs(y - plan.door.y) <= 1);
  const floor: (GuestSpot & { d: number })[] = [];
  for (let y = 0; y < plan.h; y++)
    for (let x = 0; x < plan.w; x++) {
      const k = key(x, y);
      if (taken.has(k) || !reach.has(k) || !inside(x, y)) continue;
      const sameRoom = living && roomAt(plan as HomePlan, x, y) === living ? 0 : 6;
      const use = opts.avoid?.has(k) ? 100 : 0;
      // Not in a doorway between rooms (the way through stays clear).
      const here = roomAt(plan as HomePlan, x, y);
      const doorway = DIRS.some(([dx, dy]) => {
        const nx = x + dx;
        const ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= plan.w || ny >= plan.h) return false;
        return roomAt(plan as HomePlan, nx, ny) !== here && !grid.walls.has(`${k}|${key(nx, ny)}`);
      })
        ? 8
        : 0;
      floor.push({
        x,
        y,
        sit: false,
        d: Math.hypot(x - c.x, y - c.y) + sameRoom + use + doorway,
      });
    }
  floor.sort((a, b) => a.d - b.d || a.y - b.y || a.x - b.x);
  for (const f of floor) out.push({ x: f.x, y: f.y, sit: false, rank: f.d });
  return out;
}

/**
 * Give each guest a spot of their own. A guest keeps the spot they have
 * while it's still offered and not `reserved` (your tile, where you're
 * going); the others take the best free one, in the order they came.
 */
export function assignSpots(
  prev: ReadonlyMap<string, string>,
  ids: readonly string[],
  spots: readonly GuestSpot[],
  reserved: ReadonlySet<string> = new Set(),
): Map<string, GuestSpot> {
  const byKey = new Map(spots.map((s) => [key(s.x, s.y), s]));
  const used = new Set<string>(reserved);
  const out = new Map<string, GuestSpot>();
  /** A standing spot right next to someone (you, or another guest) is a last resort. */
  const crowded = (s: GuestSpot) => {
    if (s.sit) return false;
    for (let dx = -1; dx <= 1; dx++)
      for (let dy = -1; dy <= 1; dy++)
        if ((dx || dy) && used.has(key(s.x + dx, s.y + dy))) return true;
    return false;
  };
  // Keep what's still good first, so nobody already seated is moved for a newcomer.
  for (const id of ids) {
    const k = prev.get(id);
    if (!k || used.has(k) || !byKey.has(k)) continue;
    used.add(k);
    out.set(id, byKey.get(k)!);
  }
  for (const id of ids) {
    if (out.has(id)) continue;
    const free = (x: GuestSpot) => !used.has(key(x.x, x.y));
    // The best free spot, a crowded one counting as a little further off (so
    // nobody stands right beside someone when there's room nearby, but nobody
    // is sent to the far corner either).
    let s: GuestSpot | undefined;
    let best = Infinity;
    spots.forEach((x, i) => {
      if (!free(x)) return;
      const score = (x.rank ?? i) + (crowded(x) ? 2.5 : 0);
      if (score < best) {
        best = score;
        s = x;
      }
    });
    if (!s) continue;
    used.add(key(s.x, s.y));
    out.set(id, s);
  }
  return out;
}

/** A guest at your home as the server has them (`view.me.homeGuests`). */
export interface GuestRow {
  personId: string;
  name: string;
  kind?: string;
}

/**
 * Who's over right now, as the server sent it, minus anyone whose visit has
 * ended since (the server's game minute then, plus the game minutes gone by
 * on this device). Ticks every couple of seconds while anyone's over; the
 * list only changes (a new array) when someone comes or goes.
 */
export function useGuestsHere(
  hg: { now: number; guests: readonly (GuestRow & { until: number })[] } | null | undefined,
  clock: { serverNow: number; monthMs: number } | null,
): GuestRow[] {
  const serverNow = clock?.serverNow;
  const monthMs = clock?.monthMs ?? 0;
  const any = !!hg?.guests.length;
  const [tick, setTick] = useState(() => ({ key: serverNow, at: Date.now(), now: Date.now() }));
  useEffect(() => {
    if (!any) return;
    const at = Date.now();
    const update = () => setTick({ key: serverNow, at, now: Date.now() });
    const first = setTimeout(update, 0);
    const id = setInterval(update, 2000);
    return () => {
      clearTimeout(first);
      clearInterval(id);
    };
  }, [serverNow, any]);
  const elapsed = tick.key === serverNow ? tick.now - tick.at : 0;
  const nowMin = (hg?.now ?? 0) + (monthMs > 0 ? (elapsed / monthMs) * MONTH_MIN : 0);
  const live = (hg?.guests ?? []).filter((g) => g.until > nowMin);
  const k = JSON.stringify(live.map((g) => [g.personId, g.name, g.kind ?? '']));
  return useMemo(
    () =>
      (JSON.parse(k) as [string, string, string][]).map(([personId, name, kind]) => ({
        personId,
        name,
        ...(kind ? { kind } : {}),
      })),
    [k],
  );
}
