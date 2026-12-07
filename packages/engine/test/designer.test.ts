import { describe, expect, it } from 'vitest';
import { produce } from 'immer';
import {
  BUDGETS,
  CITY_STYLES,
  DESIGN_STYLES,
  EXTRAS_BY_HOME,
  FEE_MIN_COL,
  designPlan,
} from '../src/designer.js';
import { EXTRAS_PER_SLOT, finishSpec } from '../src/data/home-style.js';
import { OPTION_GROUPS } from '../src/data/catalog.js';
import { MARKET_IDS } from '../src/data/markets.js';
import { furnitureItem } from '../src/data/lifestyle-shop.js';
import { col } from '../src/helpers.js';
import { scale } from '../src/money.js';
import { FEEDBACK_NOTE, GAMEPLAY_NOTE, SHOP_NOTE } from '../src/releases.js';
import { playerView } from '../src/views.js';
import type { World } from '../src/types.js';
import { addFounder, careerWorld, moneyByCurrency, run, T0, tryRun } from './helpers.js';

/**
 * The interior designer (player feedback: "an AI assistant in my house that
 * can decorate for me if I want and pay them"): a plan in a style for a
 * budget, another take, accept (bought the ordinary way) or decline.
 */
const F = 'u_founder';
const me = (w: World) => w.players[F]!;
const cash = (w: World) => w.accounts[me(w).accounts.local]!.balance;
const STYLES = ['modern', 'afro', 'luxury', 'scandi', 'industrial', 'local'] as const;
const BUDGET_IDS = ['essentials', 'comfort', 'premium', 'luxury'] as const;
const ROOMS = ['0:living', '0:bedroom', '0:kitchen', '0:bathroom'];

function world(note = GAMEPLAY_NOTE, money = 50_000_000_00): World {
  const w0 = run(careerWorld(42, ['lagos']), null, {
    type: 'system.announce',
    id: note,
    text: 'Notes.',
  }).world;
  return produce(addFounder(w0), (d) => {
    d.accounts[d.players[F]!.accounts.local]!.balance += money;
  });
}

const propose = (
  w: World,
  o: Partial<{
    style: (typeof STYLES)[number];
    budget: (typeof BUDGET_IDS)[number];
    keep: boolean;
    reroll: boolean;
  }> = {},
) =>
  run(w, F, {
    type: 'home.designer.propose',
    style: o.style ?? 'afro',
    budget: o.budget ?? 'comfort',
    rooms: ROOMS,
    ...(o.keep !== undefined ? { keep: o.keep } : {}),
    ...(o.reroll ? { reroll: true } : {}),
  });

describe('designer: plans that fit the home and the budget', () => {
  it('every style and budget: within budget, real catalogue items, one per slot, sums right', () => {
    const w = world();
    const m = w.markets.lagos!;
    for (const style of STYLES)
      for (const budget of BUDGET_IDS)
        for (const seed of [0, 1, 2]) {
          const p = designPlan(w, me(w), { style, budget, seed, rooms: ROOMS });
          const tag = `${style}/${budget}/${seed}`;
          expect(p.total, tag).toBeLessThanOrEqual(scale(col(m), BUDGETS[budget].capCol));
          expect(p.lines.length, tag).toBeGreaterThan(0);
          const mains = p.lines.filter((l) => l.action !== 'extra');
          expect(new Set(mains.map((l) => l.slot)).size, tag).toBe(mains.length);
          for (const l of p.lines) {
            const f = furnitureItem(l.itemId);
            expect(f, `${tag} ${l.itemId}`).toBeDefined();
            expect(f!.slot).toBe(l.slot);
            expect(l.price).toBeGreaterThan(0);
            // Never the things that are yours to choose.
            expect(['laptop', 'wifi', 'power', 'gaming']).not.toContain(l.slot);
          }
          // Extras: only for slots the plan has a first one of, within the home's room.
          const extras = p.lines.filter((l) => l.action === 'extra');
          expect(extras.length, tag).toBeLessThanOrEqual(EXTRAS_BY_HOME[me(w).lifestyleTier]!);
          for (const e of extras) expect(mains.some((l) => l.slot === e.slot)).toBe(true);
          for (const s of new Set(extras.map((e) => e.slot)))
            expect(extras.filter((e) => e.slot === s).length).toBeLessThanOrEqual(EXTRAS_PER_SLOT);
          const items = p.lines.reduce((n, l) => n + l.price, 0);
          expect(p.fee).toBeGreaterThanOrEqual(scale(col(m), FEE_MIN_COL));
          expect(p.total).toBe(items + p.finishCost + p.fee - p.credit);
          // Floors for each room asked, paint for the walls.
          expect(Object.keys(p.floors).sort()).toEqual([...ROOMS].sort());
          expect(p.wall).toBeTruthy();
        }
  });

  it('every city’s own style × budget × take: within budget, real items, one per slot, its own finishes', () => {
    let w = careerWorld(42, [...MARKET_IDS]);
    w = run(w, null, { type: 'system.announce', id: GAMEPLAY_NOTE, text: 'Notes.' }).world;
    for (const market of MARKET_IDS) {
      const id = `u_${market}`.replace(/-/g, '_');
      w = produce(addFounder(w, id, market), (d) => {
        d.accounts[d.players[id]!.accounts.local]!.balance += 50_000_000_00;
      });
      const p0 = w.players[id]!;
      const m = w.markets[market]!;
      const city = CITY_STYLES[market];
      for (const budget of BUDGET_IDS)
        for (const seed of [0, 1, 2, 3]) {
          const p = designPlan(w, p0, { style: 'local', budget, seed, rooms: ROOMS });
          const tag = `${market}/${budget}/${seed}`;
          expect(p.total, tag).toBeLessThanOrEqual(scale(col(m), BUDGETS[budget].capCol));
          const mains = p.lines.filter((l) => l.action !== 'extra');
          expect(mains.length, tag).toBeGreaterThan(0);
          expect(new Set(mains.map((l) => l.slot)).size, tag).toBe(mains.length);
          for (const l of p.lines) {
            const f = furnitureItem(l.itemId);
            expect(f, `${tag} ${l.itemId}`).toBeDefined();
            expect(f!.slot).toBe(l.slot);
            expect(['laptop', 'wifi', 'power', 'gaming']).not.toContain(l.slot);
          }
          const extras = p.lines.filter((l) => l.action === 'extra');
          expect(extras.length, tag).toBeLessThanOrEqual(EXTRAS_BY_HOME[p0.lifestyleTier]!);
          for (const e of extras) expect(city.extras, tag).toContain(e.slot);
          const items = p.lines.reduce((n, l) => n + l.price, 0);
          expect(p.total, tag).toBe(items + p.finishCost + p.fee - p.credit);
          // The city's own paint and floors (or, when money's short, the free ones).
          const free = (surface: 'floor' | 'wall', f: string) =>
            finishSpec(surface, f)?.priceCol === 0;
          if (!free('wall', p.wall!)) expect(city.walls, tag).toContain(p.wall);
          const allowed = [...city.floors, ...city.bedFloors, ...city.wetFloors];
          for (const f of Object.values(p.floors))
            if (!free('floor', f)) expect(allowed, tag).toContain(f);
          if (budget !== 'essentials') {
            expect(city.walls, tag).toContain(p.wall);
            for (const f of Object.values(p.floors)) expect(allowed, tag).toContain(f);
          }
        }
    }
  });

  it('each city’s style is its own: real finishes, small extras, no two alike', () => {
    const woods = OPTION_GROUPS.woodFinish.options.map((o) => o.id);
    for (const market of MARKET_IDS) {
      const s = CITY_STYLES[market];
      expect(s.label.length, market).toBeGreaterThan(3);
      expect(s.blurb.length, market).toBeGreaterThan(60);
      expect(s.swatch, market).toMatch(/^#[0-9a-f]{6}$/i);
      for (const f of s.finishes) expect(woods, market).toContain(f);
      for (const f of [...s.floors, ...s.bedFloors, ...s.wetFloors])
        expect(finishSpec('floor', f), `${market} ${f}`).toBeDefined();
      for (const f of s.walls) expect(finishSpec('wall', f), `${market} ${f}`).toBeDefined();
      expect(s.extras, market).not.toContain('rug');
      for (const x of [...s.focus, ...s.extras])
        expect(['laptop', 'wifi', 'power', 'gaming'], market).not.toContain(x);
    }
    const all = MARKET_IDS.map((k) => CITY_STYLES[k]);
    const generic = Object.values(DESIGN_STYLES).map((s) => s.label);
    expect(new Set(all.map((s) => s.label)).size).toBe(all.length);
    for (const s of all) expect(generic).not.toContain(s.label);
    expect(new Set(all.map((s) => s.swatch)).size).toBe(all.length);
    const look = (s: (typeof all)[number]) =>
      `${s.walls.join()}|${s.floors.join()}|${s.finishes.join()}|${s.focus.join()}`;
    expect(new Set(all.map(look)).size).toBe(all.length);
  });

  it('a bigger budget buys better things', () => {
    const w = world();
    const avg = (b: (typeof BUDGET_IDS)[number]) => {
      const p = designPlan(w, me(w), { style: 'modern', budget: b, seed: 0 });
      const mains = p.lines.filter((l) => l.action !== 'extra');
      return mains.reduce((n, l) => n + furnitureItem(l.itemId)!.tier, 0) / mains.length;
    };
    expect(avg('essentials')).toBeLessThan(avg('comfort'));
    expect(avg('comfort')).toBeLessThan(avg('luxury'));
    expect(avg('luxury')).toBe(3);
  });

  it('nothing the home already comes with as good (fitted), and the bathroom things only with round 7', () => {
    const w = world();
    const p = designPlan(w, me(w), {
      style: 'scandi',
      budget: 'comfort',
      seed: 0,
      fitted: { kitchen: 2, fridge: 2 },
    });
    expect(p.lines.some((l) => l.slot === 'kitchen' || l.slot === 'fridge')).toBe(false);
    const old = world(FEEDBACK_NOTE);
    const q = designPlan(old, me(old), { style: 'scandi', budget: 'comfort', seed: 0 });
    expect(q.lines.some((l) => ['towels', 'shoes', 'runner'].includes(l.slot))).toBe(false);
  });

  it('keep: what you have that is as good stays; swap: it goes, for resale credit', () => {
    const w = produce(world(), (d) => {
      d.players[F]!.home = {
        items: [
          { slot: 'sofa', itemId: 'sofa-3', paid: 100_000_00 },
          { slot: 'bed', itemId: 'bed-1', paid: 10_000_00 },
        ],
      };
    });
    const keep = designPlan(w, me(w), { style: 'modern', budget: 'comfort', seed: 0 });
    expect(keep.lines.some((l) => l.slot === 'sofa' && l.action !== 'extra')).toBe(false);
    const bed = keep.lines.find((l) => l.slot === 'bed')!;
    expect(bed.action).toBe('replace');
    expect(keep.credit).toBe(Math.round(10_000_00 * 0.4));
    const swap = designPlan(w, me(w), { style: 'modern', budget: 'comfort', seed: 0, keep: false });
    expect(swap.lines.find((l) => l.slot === 'sofa')!.action).toBe('replace');
    expect(swap.credit).toBe(Math.round(110_000_00 * 0.4));
  });

  it('seeded: the same take is the same plan; another take differs', () => {
    const w = world();
    const a = designPlan(w, me(w), { style: 'afro', budget: 'premium', seed: 0, rooms: ROOMS });
    const b = designPlan(w, me(w), { style: 'afro', budget: 'premium', seed: 0, rooms: ROOMS });
    expect(a).toEqual(b);
    const takes = [1, 2, 3, 4, 5].map((seed) =>
      JSON.stringify(
        designPlan(w, me(w), { style: 'afro', budget: 'premium', seed, rooms: ROOMS }),
      ),
    );
    expect(takes.some((t) => t !== JSON.stringify(a))).toBe(true);
  });
});

describe('designer: the job', () => {
  it('propose → the designer is over; accept → bought, placed, fee paid, money conserved', () => {
    const w0 = world();
    const money0 = moneyByCurrency(w0);
    const p = propose(w0);
    const job = me(p.world).designerJob!;
    expect(job.status).toBe('proposed');
    expect(me(p.world).homeGuests!.some((g) => g.kind === 'designer')).toBe(true);
    // Nothing paid for a plan.
    expect(cash(p.world)).toBe(cash(w0));
    const view = (
      playerView(p.world, F, { now: T0, monthMs: 86_400_000 })!.me as never as {
        designer: { job: { lines: { label: string }[]; total: number }; styles: unknown[] };
      }
    ).designer;
    expect(view.styles).toHaveLength(6);
    expect(view.job.total).toBe(job.total);
    expect(view.job.lines[0]!.label).toBeTruthy();

    const a = run(p.world, F, { type: 'home.designer.accept' }, T0 + 60_000);
    const after = a.world;
    expect(cash(w0) - cash(after)).toBe(job.total);
    expect(a.result.spent).toBe(job.total);
    const items = new Map(me(after).home!.items.map((x) => [x.slot, x]));
    for (const l of job.lines.filter((x) => x.action !== 'extra')) {
      expect(items.get(l.slot)!.itemId).toBe(l.itemId);
      if (l.finish) expect(items.get(l.slot)!.finish).toBe(l.finish);
    }
    expect(me(after).homeExtras?.length ?? 0).toBe(
      job.lines.filter((x) => x.action === 'extra').length,
    );
    expect(me(after).homeStyle?.wall).toBe(job.wall);
    expect(me(after).homeStyle?.floors).toMatchObject(job.floors);
    expect(me(after).designerJob!.status).toBe('done');
    // Money moved, none made or lost.
    expect(moneyByCurrency(after)).toEqual(money0);
  });

  it('another take is another seed; decline sends them home with nothing bought', () => {
    const p = propose(world());
    const r = propose(p.world, { reroll: true });
    expect(me(r.world).designerJob!.seed).toBe(1);
    const d = run(r.world, F, { type: 'home.designer.decline' });
    expect(me(d.world).designerJob).toBeUndefined();
    expect(me(d.world).homeGuests?.some((g) => g.kind === 'designer') ?? false).toBe(false);
    expect(cash(d.world)).toBe(cash(p.world));
    expect(me(d.world).home?.items.length ?? 0).toBe(0);
  });

  it('can’t afford it: refused, nothing changes', () => {
    const w = produce(world(), (d) => {
      d.accounts[d.players[F]!.accounts.local]!.balance = 0;
    });
    const p = propose(w);
    const r = tryRun(p.world, F, { type: 'home.designer.accept' });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error.code).toBe('home.funds');
  });

  it('accept with no plan, or before the feedback round: refused', () => {
    expect(tryRun(world(), F, { type: 'home.designer.accept' }).ok).toBe(false);
    const old = world(SHOP_NOTE);
    const r = tryRun(old, F, {
      type: 'home.designer.propose',
      style: 'modern',
      budget: 'comfort',
    });
    expect(r.ok).toBe(false);
  });
});
