import { describe, expect, it } from 'vitest';
import {
  CITY_STYLES,
  DESIGN_STYLES,
  EXTRAS_BY_BUDGET,
  EXTRAS_BY_HOME,
  FURNITURE_SLOTS,
} from '@runway/engine';
import {
  blockedTiles,
  floorsFor,
  homeSpecOf,
  key,
  roomAt,
  wallEdges,
  withBuiltIns,
  type HomePlan,
} from '../src/home/layout';
import { findPath, type Grid } from '../src/home/path';
import { assignSpots, guestSpotList } from '../src/home/guests';
import {
  MOVABLE,
  arrange,
  arrangementFor,
  extraKey,
  withPlacements,
} from '../src/interiors3d/placement';

/**
 * Player feedback: "When I invite friends over they are sitting on top of
 * me." Every guest gets a spot of their own, apart from you and from each
 * other, in every home (the smallest studio too), with 1 to 6 guests; and
 * when you head for a guest's spot, they move.
 *
 * And the interior designer: a fully furnished home (every slot it sells,
 * plus the extras the plan may add for the size of home) still places
 * everything with the placement rules and keeps every path clear.
 */
const gridOf = (plan: HomePlan, owned: ReadonlySet<string>): Grid => ({
  w: plan.w,
  h: plan.h,
  blocked: blockedTiles(plan, owned),
  walls: wallEdges(plan),
});

const HOMES = [
  ...[1, 2, 3, 4, 5].map((tier) => ({
    tier,
    plan: floorsFor(tier, homeSpecOf(null, tier))[0]!,
  })),
  // An owner's studio, the smallest home with the fewest seats.
  { tier: 1, plan: floorsFor(1, { kind: 'studio', wealth: 0 })[0]! },
  // A mansion's ground floor (no sofa row of its own in the wing).
  { tier: 5, plan: floorsFor(5, { kind: 'mansion', wealth: 3 })[0]! },
];

describe('guests each get a spot of their own', () => {
  for (const { tier, plan } of HOMES)
    for (const sofa of [false, true])
      it(`tier ${tier} (${plan.kind}), ${sofa ? 'with' : 'without'} a sofa: 1–6 guests, never on you`, () => {
        const owned = new Set(withBuiltIns(plan, new Map(sofa ? [['sofa', 2]] : [])).keys());
        const g = gridOf(plan, owned);
        const avoid = new Set(
          Object.values(plan.slots).map((s) => key(s.interact.x, s.interact.y)),
        );
        const spots = guestSpotList(plan, g, { sofa, avoid });
        const host = plan.seats[0];
        // You: on the sofa, or standing in the room's middle.
        const youAt = [
          ...(host ? [key(host.x, host.y)] : []),
          key(Math.floor(plan.w / 2), Math.floor(plan.h / 2)),
        ];
        for (const you of youAt)
          for (let n = 1; n <= 6; n++) {
            const ids = Array.from({ length: n }, (_, i) => `g${i}`);
            const got = assignSpots(new Map(), ids, spots, new Set([you]));
            expect(got.size, `${n} guests`).toBe(n);
            const tiles = [...got.values()].map((s) => key(s.x, s.y));
            expect(new Set(tiles).size).toBe(n);
            expect(tiles).not.toContain(you);
            if (host) expect(tiles).not.toContain(key(host.x, host.y));
            expect(tiles).not.toContain(key(plan.door.x, plan.door.y));
            for (const s of got.values()) {
              // Standing: on free floor you can walk to from the door.
              if (!s.sit) expect(findPath(g, plan.door, s), key(s.x, s.y)).not.toBeNull();
              // Sitting: only on the sofa's seats.
              if (s.sit) expect(plan.seats.some((x) => x.x === s.x && x.y === s.y)).toBe(true);
            }
          }
      });

  it('a newcomer never takes a seated guest’s spot; someone leaving frees theirs', () => {
    const { plan } = HOMES[0]!;
    const owned = new Set(['sofa']);
    const spots = guestSpotList(plan, gridOf(plan, owned), { sofa: true });
    const a = assignSpots(new Map(), ['a', 'b'], spots);
    const prev = new Map([...a].map(([id, s]) => [id, key(s.x, s.y)]));
    // "a" leaves, "c" comes: "b" stays where they are, "c" doesn't land on "b".
    prev.delete('a');
    const b = assignSpots(prev, ['b', 'c'], spots);
    expect(key(b.get('b')!.x, b.get('b')!.y)).toBe(prev.get('b'));
    expect(key(b.get('c')!.x, b.get('c')!.y)).not.toBe(prev.get('b'));
  });

  it('you walk to a guest’s spot: they get another, everyone else stays put', () => {
    const { plan } = HOMES[1]!;
    const owned = new Set(['sofa']);
    const spots = guestSpotList(plan, gridOf(plan, owned), { sofa: true });
    const first = assignSpots(new Map(), ['a', 'b', 'c'], spots);
    const prev = new Map([...first].map(([id, s]) => [id, key(s.x, s.y)]));
    const yours = prev.get('b')!;
    const next = assignSpots(prev, ['a', 'b', 'c'], spots, new Set([yours]));
    expect(key(next.get('b')!.x, next.get('b')!.y)).not.toBe(yours);
    expect(key(next.get('a')!.x, next.get('a')!.y)).toBe(prev.get('a'));
    expect(key(next.get('c')!.x, next.get('c')!.y)).toBe(prev.get('c'));
    const all = [...next.values()].map((s) => key(s.x, s.y));
    expect(new Set(all).size).toBe(3);
  });

  it('two on a two-seat sofa sit side by side; the rest stand', () => {
    const { plan } = HOMES[1]!;
    const two = { ...plan, seats: plan.seats.slice(0, 2) };
    const owned = new Set(['sofa']);
    const spots = guestSpotList(two, gridOf(two, owned), { sofa: true });
    const got = assignSpots(new Map(), ['a', 'b', 'c'], spots);
    expect([...got.values()].filter((s) => s.sit)).toHaveLength(1);
    expect([...got.values()].filter((s) => !s.sit)).toHaveLength(2);
  });
});

describe('the designer’s fully furnished home still fits', () => {
  const sold = FURNITURE_SLOTS.filter((s) => !['laptop', 'wifi', 'power', 'gaming'].includes(s));
  const styles = { ...DESIGN_STYLES, ...CITY_STYLES };
  for (const tier of [1, 2, 3, 4, 5])
    it(`tier ${tier}: every slot it sells, plus up to ${EXTRAS_BY_HOME[tier]} extras in each style (every city’s too), placed with every path clear`, () => {
      const plan = floorsFor(tier, homeSpecOf(null, tier))[0]!;
      const owned = new Set(sold.filter((s) => plan.slots[s]));
      for (const [name, style] of Object.entries(styles)) {
        // The extras the style likes (decor that stands on the floor or hangs).
        const likes = style.extras.filter((s) => MOVABLE.has(s));
        if (!likes.length) continue;
        const extras = Array.from({ length: EXTRAS_BY_HOME[tier]! }, (_, i) =>
          extraKey(likes[i % likes.length]!, `x${i}`),
        ).filter((k) => (owned as Set<string>).has(k.split('#')[0]!));
        const out = withPlacements(plan, owned, {}, extras);
        const all = new Set([...owned, ...extras]);
        for (const k of extras) expect(out.slots[k], `${name} ${k}`).toBeDefined();
        const g = gridOf(out, all);
        for (const [k, s] of Object.entries(out.slots))
          if (all.has(k) && !s.wall)
            expect(findPath(g, out.door, s.interact), `${name} ${k} reachable`).not.toBeNull();
        // Nothing that stands on the floor stands on anything else.
        const seen = new Map<string, string>();
        for (const [k, s] of Object.entries(out.slots)) {
          if (!all.has(k) || s.wall || !s.blocked) continue;
          for (let x = s.x; x < s.x + s.w; x++)
            for (let y = s.y; y < s.y + s.h; y++) {
              const t = key(x, y);
              expect(seen.get(t), `${k} on ${seen.get(t)} at ${t}`).toBeUndefined();
              seen.set(t, k);
            }
        }
      }
    });
});

/**
 * Designer luxury: at No expense spared (and Premium) the designer adds more
 * of the style's richer decor, up to EXTRAS_BY_BUDGET for the home (at most
 * 5 of one thing). Every one of them still finds a place, stands on nothing
 * else and leaves every path clear.
 */
describe('the top budgets’ extra decor still fits', () => {
  const sold = FURNITURE_SLOTS.filter((s) => !['laptop', 'wifi', 'power', 'gaming'].includes(s));
  const styles = { ...DESIGN_STYLES, ...CITY_STYLES };
  for (const budget of ['premium', 'luxury'] as const)
    for (const tier of [1, 2, 3, 4, 5])
      it(`${budget}, tier ${tier}: up to ${EXTRAS_BY_BUDGET[budget]![tier]} extras in every style’s rich look, placed and reachable`, () => {
        const plan = floorsFor(tier, homeSpecOf(null, tier))[0]!;
        const owned = new Set(sold.filter((s) => plan.slots[s]));
        for (const [name, style] of Object.entries(styles)) {
          const look = budget === 'luxury' ? style.luxe!.extras : style.extras;
          const likes = look.filter((s) => MOVABLE.has(s) && (owned as Set<string>).has(s));
          if (!likes.length) continue;
          const n = Math.min(EXTRAS_BY_BUDGET[budget]![tier]!, likes.length * 5);
          const extras = Array.from({ length: n }, (_, i) =>
            extraKey(likes[i % likes.length]!, `x${i}`),
          );
          const out = withPlacements(plan, owned, {}, extras);
          const all = new Set([...owned, ...extras]);
          for (const k of extras) expect(out.slots[k], `${name} ${k}`).toBeDefined();
          const g = gridOf(out, all);
          for (const [k, s] of Object.entries(out.slots))
            if (all.has(k) && !s.wall)
              expect(findPath(g, out.door, s.interact), `${name} ${k} reachable`).not.toBeNull();
          const seen = new Map<string, string>();
          for (const [k, s] of Object.entries(out.slots)) {
            if (!all.has(k) || s.wall || !s.blocked) continue;
            for (let x = s.x; x < s.x + s.w; x++)
              for (let y = s.y; y < s.y + s.h; y++) {
                const t = key(x, y);
                expect(seen.get(t), `${name}: ${k} on ${seen.get(t)} at ${t}`).toBeUndefined();
                seen.set(t, k);
              }
          }
        }
      });
});

/**
 * Designer luxury ("chandeliers land in the hallway and look like they
 * float"): a Designer-tier chandelier hangs from the ceiling over the dining
 * table or the living room, never in a hall or the bathroom, blocks no floor
 * and keeps every path clear; a gallery wall goes on a wall that faces you.
 */
describe('chandeliers hang over the room, gallery walls face you', () => {
  const sold = FURNITURE_SLOTS.filter((s) => !['laptop', 'wifi', 'power', 'gaming'].includes(s));
  for (const tier of [1, 2, 3, 4, 5])
    it(`tier ${tier}: the chandelier and two more over the living or dining room, reachable`, () => {
      const base = floorsFor(tier, homeSpecOf(null, tier))[0]!;
      const owned = new Set(sold.filter((s) => base.slots[s]));
      if (!owned.has('lights')) return;
      const extras = [extraKey('lights', 'a'), extraKey('lights', 'b')];
      const art = owned.has('art') ? [extraKey('art', 'g')] : [];
      const plan = {
        ...base,
        hanging: ['lights', ...extras],
        ...(owned.has('art') ? { showcase: ['art', ...art] } : {}),
      };
      const out = withPlacements(plan, owned, {}, [...extras, ...art]);
      const all = new Set([...owned, ...extras, ...art]);
      const hung = ['lights', ...extras].filter((k) => out.slots[k]);
      expect(hung.length).toBeGreaterThanOrEqual(1);
      for (const k of hung) {
        const s = out.slots[k]!;
        expect(s.blocked, k).toBe(false);
        const room = roomAt(out, s.x, s.y);
        expect(['hall', 'landing', 'bathroom', 'balcony'], `${k} in ${room}`).not.toContain(room);
      }
      const g = gridOf(out, all);
      for (const [k, s] of Object.entries(out.slots))
        if (all.has(k) && !s.wall)
          expect(findPath(g, out.door, s.interact), `${k} reachable`).not.toBeNull();
      // The gallery faces the camera (on the back wall, or standing against a
      // low inner wall on free floor), or hangs on the right outer wall.
      if (out.slots.art) {
        const a = out.slots.art as { x: number; y: number; rot?: number };
        const rot = a.rot ?? 0;
        expect(
          rot === 0 || (rot === 3 && a.x === out.w - 1),
          `art at ${a.x},${a.y} rot ${rot}`,
        ).toBe(true);
        if (rot === 0 && a.y > 0)
          expect(blockedTiles(out, all).has(key(a.x, a.y)), 'standing on free floor').toBe(false);
      }
    });
});

describe('each city arranges its luxury home its own way', () => {
  const sold = FURNITURE_SLOTS.filter((s) => !['laptop', 'wifi', 'power', 'gaming'].includes(s));
  const cities = Object.keys(CITY_STYLES);
  for (const tier of [1, 2, 3, 4, 5])
    it(`tier ${tier}: every arrangement is reachable, chandeliers over the room`, () => {
      const base0 = floorsFor(tier, homeSpecOf(null, tier))[0]!;
      const owned = new Set<string>(sold.filter((s) => base0.slots[s]));
      const base = {
        ...base0,
        ...(owned.has('lights') ? { hanging: ['lights'] } : {}),
        ...(owned.has('art') ? { showcase: ['art'] } : {}),
      };
      const looks = new Set<string>();
      for (const c of cities) {
        const out = withPlacements(arrange(base, owned, arrangementFor(c)), owned, {}, []);
        const g = gridOf(out, owned);
        for (const [k, s] of Object.entries(out.slots))
          if (owned.has(k) && !s.wall)
            expect(findPath(g, out.door, s.interact), `${c}: ${k} reachable`).not.toBeNull();
        expect(blockedTiles(out, owned).has(key(out.door.x, out.door.y)), `${c}: the door`).toBe(
          false,
        );
        if (out.slots.lights && base.hanging)
          expect(['hall', 'landing', 'bathroom', 'balcony']).not.toContain(
            roomAt(out, out.slots.lights.x, out.slots.lights.y),
          );
        looks.add(
          Object.entries(out.slots)
            .filter(([k]) => owned.has(k))
            .map(([k, s]) => `${k}${s.x},${s.y},${(s as { rot?: number }).rot ?? '-'}`)
            .sort()
            .join(' '),
        );
      }
      // The luxury flat: ten cities, ten arrangements.
      if (tier === 2) expect(looks.size).toBe(cities.length);
    });
});
