/**
 * Round 11 (player feedback on the interior designer: "I'd like to just click
 * on it, let it do designs and give me options, I select the design I want
 * for all floors and pays"): `home.designer.options` draws up three designs
 * for the whole home at once, nothing bought; picking one is `propose` with
 * its style and take, the same plan, then accept.
 */
import { describe, expect, it } from 'vitest';
import { budgetForCash, OPTION_STYLES } from '../src/designer.js';
import { DESIGNER_LUXURY_NOTE } from '../src/releases.js';
import type { World } from '../src/types.js';
import { addFounder, careerWorld, run } from './helpers.js';

const F = 'u_lagos';
const ROOMS = ['0:living', '0:bedroom', '0:kitchen', '1:bedroom', '1:bathroom'];
const cash = (w: World) => w.accounts[w.players[F]!.accounts.local]!.balance;

function world(): World {
  let w = careerWorld(42, ['lagos']);
  w = run(w, null, { type: 'system.announce', id: DESIGNER_LUXURY_NOTE, text: 'Notes.' }).world;
  return addFounder(w, F, 'lagos');
}

interface Options {
  budget: string;
  set: number;
  options: { style: string; take: number; total: number; things: number; rooms: string[] }[];
}
const options = (w: World, set = 0) =>
  run(w, F, { type: 'home.designer.options', rooms: ROOMS, set }).result as Options;

describe('round 11: three designs for the whole home', () => {
  it('draws up three designs in three styles, at the budget you can pay, buying nothing', () => {
    const w = world();
    const before = cash(w);
    const r = run(w, F, { type: 'home.designer.options', rooms: ROOMS, set: 0 });
    const o = r.result as Options;
    expect(o.options).toHaveLength(3);
    expect(new Set(o.options.map((x) => x.style)).size).toBe(3);
    expect(o.budget).toBe(budgetForCash(w, w.players[F]!));
    for (const x of o.options) {
      expect(x.things).toBeGreaterThan(0);
      expect(x.total).toBeGreaterThan(0);
      expect(x.total).toBeLessThanOrEqual(before);
      // Every room on both floors.
      expect(x.rooms.sort()).toEqual([...ROOMS].sort());
    }
    expect(cash(r.world)).toBe(before);
    expect(r.world.players[F]!.designerJob).toBeUndefined();
  });

  it('three more designs are the next three styles, then fresh takes', () => {
    const w = world();
    const a = options(w, 0).options.map((x) => x.style);
    const b = options(w, 1).options.map((x) => x.style);
    expect([...a, ...b].sort()).toEqual([...OPTION_STYLES].sort());
    const c = options(w, 2).options;
    expect(c.map((x) => x.style)).toEqual(a);
    expect(c[0]!.take).toBe(1);
  });

  it('picking a design is the same plan, and accepting pays for it', () => {
    let w = world();
    const o = options(w);
    const pick = o.options[1]!;
    w = run(w, F, {
      type: 'home.designer.propose',
      style: pick.style as never,
      budget: o.budget as never,
      rooms: ROOMS,
      take: pick.take,
    }).world;
    const job = w.players[F]!.designerJob!;
    expect(job.style).toBe(pick.style);
    expect(job.total).toBe(pick.total);
    const before = cash(w);
    w = run(w, F, { type: 'home.designer.accept' }).world;
    expect(cash(w)).toBe(before - pick.total);
    expect(w.players[F]!.designerJob!.status).toBe('done');
  });
});
