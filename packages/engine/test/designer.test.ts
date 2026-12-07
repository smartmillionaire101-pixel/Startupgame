import { describe, expect, it } from 'vitest';
import { produce } from 'immer';
import {
  BUDGETS,
  BUDGETS_LUXE,
  CITY_STYLES,
  DESIGNER_FINANCE,
  DESIGN_STYLES,
  EXTRAS_BY_BUDGET,
  EXTRAS_BY_HOME,
  FEE_MIN_COL,
  designPlan,
} from '../src/designer.js';
import { settlePersonalLoans } from '../src/credit.js';
import { EXTRAS_PER_SLOT, finishSpec } from '../src/data/home-style.js';
import { OPTION_GROUPS } from '../src/data/catalog.js';
import { MARKET_IDS } from '../src/data/markets.js';
import { furnitureItem, topTierOf } from '../src/data/lifestyle-shop.js';
import { col } from '../src/helpers.js';
import { scale } from '../src/money.js';
import {
  DESIGNER_LUXURY_NOTE,
  FEEDBACK_NOTE,
  GAMEPLAY_NOTE,
  LIQUIDITY_NOTE,
  SHOP_NOTE,
} from '../src/releases.js';
import { playerView } from '../src/views.js';
import type { World } from '../src/types.js';
import { addFounder, careerWorld, moneyByCurrency, run, settle, T0, tryRun } from './helpers.js';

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

// ---------------------------------------------------------------- Designer luxury

/**
 * Designer luxury (player feedback on No expense spared: "so a founder can
 * never afford it? ... That isn't good enough", "this does not look
 * luxurious enough", "how can we allow no expense spared for a new founder
 * in Lagos? I need that option"): plans fitted to your cash, the full budget
 * on instalments, a Designer tier, richer finishes and more decor.
 */
const fid = (market: string) => `u_${market}`.replace(/-/g, '_');
function freshWorld(note: string = DESIGNER_LUXURY_NOTE) {
  let w = careerWorld(42, [...MARKET_IDS]);
  w = run(w, null, { type: 'system.announce', id: note, text: 'Notes.' }).world;
  for (const market of MARKET_IDS) w = addFounder(w, fid(market), market);
  return w;
}
const cashOf = (w: World, id: string) => w.accounts[w.players[id]!.accounts.local]!.balance;
const who = (w: World, id: string) => w.players[id]!;
const proposeAs = (
  w: World,
  id: string,
  budget: (typeof BUDGET_IDS)[number],
  instalments = false,
) =>
  run(w, id, {
    type: 'home.designer.propose',
    style: 'local',
    budget,
    rooms: ROOMS,
    ...(instalments ? { instalments: true } : {}),
  });
const designerViewOf = (w: World, id: string) =>
  (
    playerView(w, id, { now: T0, monthMs: 86_400_000 })!.me as never as {
      designer: {
        money: { cash: number; instalments: { months: number } } | null;
        budgets: { id: string; max: number; monthly?: number }[];
      };
    }
  ).designer;

describe('designer luxury: what you can pay for', () => {
  const w = freshWorld();

  it('every market × budget, a brand-new founder: never more than their cash or the budget, and they can accept it', () => {
    for (const market of MARKET_IDS) {
      const id = fid(market);
      const m = w.markets[market]!;
      const have = cashOf(w, id);
      for (const budget of BUDGET_IDS) {
        const tag = `${market}/${budget}`;
        const p = designPlan(w, who(w, id), { style: 'local', budget, seed: 0, rooms: ROOMS });
        const cap = scale(col(m), BUDGETS_LUXE[budget].capCol);
        expect(p.total, tag).toBeLessThanOrEqual(Math.min(cap, have));
        expect(p.lines.length, tag).toBeGreaterThan(0);
        if (cap > have) expect(p.fittedTo, tag).toBe(have);
        const r = proposeAs(w, id, budget);
        const a = run(r.world, id, { type: 'home.designer.accept' }, T0 + 60_000);
        expect(have - cashOf(a.world, id), tag).toBe(who(r.world, id).designerJob!.total);
        expect(cashOf(a.world, id), tag).toBeGreaterThanOrEqual(0);
      }
    }
  });

  it('No expense spared for a new founder: fitted to their cash, the Designer tier where it counts', () => {
    for (const market of MARKET_IDS) {
      const p = designPlan(w, who(w, fid(market)), {
        style: 'local',
        budget: 'luxury',
        seed: 0,
        rooms: ROOMS,
      });
      const tiers = p.lines
        .filter((l) => l.action !== 'extra')
        .map((l) => furnitureItem(l.itemId)!.tier);
      expect(tiers.filter((t) => t === 4).length, market).toBeGreaterThanOrEqual(3);
    }
  });

  it('too little cash for anything: refused with a clear reason', () => {
    const poor = produce(w, (d) => {
      d.accounts[d.players.u_lagos!.accounts.local]!.balance = 100;
    });
    const r = tryRun(poor, 'u_lagos', {
      type: 'home.designer.propose',
      style: 'local',
      budget: 'luxury',
      rooms: ROOMS,
    });
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.error.code).toBe('home.funds');
      expect(r.error.message).toMatch(/not enough/);
    }
  });

  it('the view shows the cash a plan is fitted to and the instalment terms (not before the note)', () => {
    const v = designerViewOf(w, 'u_lagos');
    expect(v.money!.cash).toBe(cashOf(w, 'u_lagos'));
    expect(v.money!.instalments.months).toBe(DESIGNER_FINANCE.months);
    const lux = v.budgets.find((b) => b.id === 'luxury')!;
    expect(lux.max).toBeGreaterThan(v.money!.cash);
    expect(lux.monthly).toBeGreaterThan(0);
    const old = freshWorld(LIQUIDITY_NOTE);
    const o = designerViewOf(old, 'u_lagos');
    expect(o.money).toBeNull();
    expect(o.budgets.find((b) => b.id === 'luxury')!.max).toBe(
      scale(col(old.markets.lagos!), BUDGETS.luxury.capCol),
    );
  });
});

describe('designer luxury: the full budget on instalments', () => {
  const w = freshWorld();

  it('every market, Lagos included: a new founder accepts the full No expense spared plan on instalments', () => {
    for (const market of MARKET_IDS) {
      const id = fid(market);
      const m = w.markets[market]!;
      const have = cashOf(w, id);
      const money0 = moneyByCurrency(w);
      const r = proposeAs(w, id, 'luxury', true);
      const job = who(r.world, id).designerJob!;
      const fin = job.finance!;
      expect(fin, market).toBeDefined();
      // The full budget, not fitted to their cash.
      expect(job.fittedTo, market).toBeUndefined();
      expect(job.total, market).toBeGreaterThan(have);
      expect(job.total, market).toBeLessThanOrEqual(scale(col(m), BUDGETS_LUXE.luxury.capCol));
      expect(fin.deposit + fin.financed, market).toBe(job.total - job.fee);
      expect(fin.deposit, market).toBeGreaterThanOrEqual(Math.floor((job.total - job.fee) * 0.2));
      expect(fin.monthly * fin.months, market).toBeGreaterThan(fin.financed);
      expect(fin.totalCost, market).toBe(fin.deposit + fin.monthly * fin.months);
      const a = run(r.world, id, { type: 'home.designer.accept' }, T0 + 60_000);
      // Only the deposit and fee leave their account today.
      expect(have - cashOf(a.world, id), market).toBe(fin.deposit + job.fee);
      expect(a.result.paidNow, market).toBe(fin.deposit + job.fee);
      const loan = who(a.world, id).loans.find((l) => l.productId === 'designer')!;
      expect(loan.outstanding, market).toBe(fin.financed);
      expect(loan.monthlyPayment, market).toBe(fin.monthly);
      expect(loan.monthsLeft, market).toBe(fin.months);
      // Everything in the plan is theirs.
      const items = new Map(who(a.world, id).home!.items.map((x) => [x.slot, x.itemId]));
      for (const l of job.lines.filter((x) => x.action !== 'extra'))
        expect(items.get(l.slot), `${market} ${l.slot}`).toBe(l.itemId);
      expect(moneyByCurrency(a.world)).toEqual(money0);
    }
  });

  it('the instalments are taken at month end; paying off early clears them', () => {
    const id = 'u_lagos';
    const r = proposeAs(w, id, 'luxury', true);
    const a = run(r.world, id, { type: 'home.designer.accept' }, T0 + 60_000).world;
    const loan0 = who(a, id).loans.find((l) => l.productId === 'designer')!;
    const before = cashOf(a, id);
    const s = produce(a, (d) => {
      settlePersonalLoans(d, d.players[id]!, d.markets.lagos!.month);
    });
    const loan1 = who(s, id).loans.find((l) => l.productId === 'designer')!;
    expect(before - cashOf(s, id)).toBe(loan0.monthlyPayment);
    expect(loan1.outstanding).toBeLessThan(loan0.outstanding);
    expect(loan1.monthsLeft).toBe(loan0.monthsLeft - 1);
    expect(who(s, id).credit.onTimePayments).toBe(who(a, id).credit.onTimePayments + 1);
    const rich = produce(s, (d) => {
      d.accounts[d.players[id]!.accounts.local]!.balance += loan1.outstanding;
    });
    const off = run(rich, id, {
      type: 'player.repay',
      loanId: loan1.id,
      amount: loan1.outstanding,
    }).world;
    expect(who(off, id).loans.some((l) => l.productId === 'designer')).toBe(false);
  });

  it('the instalments are collected by the real month-end settlement', () => {
    const id = 'u_lagos';
    const r = proposeAs(w, id, 'luxury', true);
    const a = run(r.world, id, { type: 'home.designer.accept' }, T0 + 60_000).world;
    const loan0 = who(a, id).loans.find((l) => l.productId === 'designer')!;
    const s = settle(a, 'lagos', 1);
    const loan1 = who(s, id).loans.find((l) => l.productId === 'designer');
    expect(loan1).toBeDefined();
    expect(loan1!.monthsLeft).toBeLessThan(loan0.monthsLeft);
    expect(loan1!.outstanding).toBeLessThan(loan0.outstanding);
  });

  it('missed payments: two in a row is a default on the credit record', () => {
    const id = 'u_lagos';
    const r = proposeAs(w, id, 'luxury', true);
    const a = run(r.world, id, { type: 'home.designer.accept' }, T0 + 60_000).world;
    const broke = produce(a, (d) => {
      d.accounts[d.players[id]!.accounts.local]!.balance = 0;
      settlePersonalLoans(d, d.players[id]!, d.markets.lagos!.month);
      settlePersonalLoans(d, d.players[id]!, d.markets.lagos!.month + 1);
    });
    expect(who(broke, id).credit.defaults).toBe(who(a, id).credit.defaults + 1);
    expect(who(broke, id).loans.some((l) => l.productId === 'designer')).toBe(false);
  });

  it('before the note: no instalments, the old caps, catalogue and finishes', () => {
    const old = freshWorld(LIQUIDITY_NOTE);
    const r = tryRun(old, 'u_lagos', {
      type: 'home.designer.propose',
      style: 'local',
      budget: 'luxury',
      rooms: ROOMS,
      instalments: true,
    });
    expect(r.ok).toBe(false);
    const p = designPlan(old, who(old, 'u_lagos'), {
      style: 'local',
      budget: 'luxury',
      seed: 0,
      rooms: ROOMS,
    });
    // As before: over a new founder's cash, and nothing above tier 3.
    expect(p.total).toBeGreaterThan(cashOf(old, 'u_lagos'));
    expect(p.lines.every((l) => furnitureItem(l.itemId)!.tier <= 3)).toBe(true);
    for (const f of Object.values(p.floors)) expect(finishSpec('floor', f)!.luxe).toBeFalsy();
    expect(finishSpec('wall', p.wall!)!.luxe).toBeFalsy();
  });
});

describe('designer luxury: the Designer tier, finishes and decor', () => {
  it('every city has its own luxury palette: a velvet no other city has, and its own walls', () => {
    const velvet = new Map<string, string>();
    const looks = new Set<string>();
    const upholstery = OPTION_GROUPS.luxeFinish.options.map((o) => o.id);
    for (const [city, st] of Object.entries(CITY_STYLES)) {
      const l = st.luxe!;
      for (const v of l.velvets) {
        expect(upholstery, city).toContain(v);
        expect(velvet.get(v), `${city} shares ${v}`).toBeUndefined();
        velvet.set(v, city);
      }
      for (const id of l.walls) expect(finishSpec('wall', id), `${city} ${id}`).toBeDefined();
      for (const id of [...l.floors, ...l.bedFloors])
        expect(finishSpec('floor', id), `${city} ${id}`).toBeDefined();
      // No two cities with the same velvet, walls and floors.
      const key = `${l.velvets[0]}|${l.walls[0]}|${l.floors[0]}`;
      expect(looks.has(key), city).toBe(false);
      looks.add(key);
    }
  });

  const w = produce(freshWorld(), (d) => {
    for (const market of MARKET_IDS)
      d.accounts[d.players[fid(market)]!.accounts.local]!.balance += 50_000_000_00;
  });

  it('No expense spared with the money: every slot at its top tier, the city’s luxe look, more extras, within budget', () => {
    for (const market of MARKET_IDS) {
      const id = fid(market);
      const m = w.markets[market]!;
      const city = CITY_STYLES[market];
      for (const seed of [0, 1, 2]) {
        const tag = `${market}/${seed}`;
        const p = designPlan(w, who(w, id), {
          style: 'local',
          budget: 'luxury',
          seed,
          rooms: ROOMS,
        });
        expect(p.total, tag).toBeLessThanOrEqual(scale(col(m), BUDGETS_LUXE.luxury.capCol));
        const mains = p.lines.filter((l) => l.action !== 'extra');
        for (const l of mains)
          expect(furnitureItem(l.itemId)!.tier, `${tag} ${l.slot}`).toBe(topTierOf(l.slot));
        expect(mains.some((l) => l.itemId.endsWith('-4'))).toBe(true);
        // The Designer tier in the city's own velvet, the rest in its wood.
        for (const l of mains)
          if (l.finish)
            expect(
              l.itemId.endsWith('-4') ? city.luxe!.velvets : city.luxe!.finishes,
              `${tag} ${l.itemId}`,
            ).toContain(l.finish);
        expect(city.luxe!.walls, tag).toContain(p.wall);
        const extras = p.lines.filter((l) => l.action === 'extra');
        const home = who(w, id).lifestyleTier;
        expect(extras.length, tag).toBeGreaterThan(EXTRAS_BY_HOME[home]!);
        expect(extras.length, tag).toBeLessThanOrEqual(EXTRAS_BY_BUDGET.luxury![home]!);
        for (const e of extras) expect(city.luxe!.extras, tag).toContain(e.slot);
      }
    }
  });

  it('a budget that outgrows the home says so (a bigger home would take more)', () => {
    const at = (budget: (typeof BUDGET_IDS)[number]) =>
      designPlan(w, who(w, 'u_lagos'), { style: 'local', budget, seed: 0, rooms: ROOMS });
    expect(at('luxury').outgrown).toBe(true);
    expect(at('comfort').outgrown).toBe(false);
    const job = who(proposeAs(w, 'u_lagos', 'luxury').world, 'u_lagos').designerJob!;
    expect(job.outgrown).toBe(true);
  });

  it('Premium: a Designer-tier centrepiece and the richer finishes', () => {
    for (const market of MARKET_IDS) {
      const p = designPlan(w, who(w, fid(market)), {
        style: 'local',
        budget: 'premium',
        seed: 0,
        rooms: ROOMS,
      });
      const first = CITY_STYLES[market].focus[0]!;
      const line = p.lines.find((l) => l.slot === first && l.action !== 'extra');
      if (topTierOf(first) === 4) expect(line?.itemId, market).toBe(`${first}-4`);
      expect(CITY_STYLES[market].luxe!.walls, market).toContain(p.wall);
    }
  });

  it('the luxe looks are real catalogue finishes, use the new ones, and each city’s is its own', () => {
    const woods = OPTION_GROUPS.woodFinish.options.map((o) => o.id);
    const key = (l: NonNullable<(typeof CITY_STYLES)['lagos']['luxe']>) =>
      `${l.finishes.join()}|${l.floors.join()}|${l.walls.join()}`;
    for (const s of [...Object.values(DESIGN_STYLES), ...Object.values(CITY_STYLES)]) {
      const l = s.luxe!;
      for (const f of l.finishes) expect(woods).toContain(f);
      for (const f of [...l.floors, ...l.bedFloors]) expect(finishSpec('floor', f)).toBeDefined();
      for (const f of l.walls) expect(finishSpec('wall', f)).toBeDefined();
      const luxe = [
        ...[...l.floors, ...l.bedFloors].map((f) => finishSpec('floor', f)!),
        ...l.walls.map((f) => finishSpec('wall', f)!),
      ].filter((f) => f.luxe);
      expect(luxe.length, s.label).toBeGreaterThan(0);
    }
    const cities = MARKET_IDS.map((k) => CITY_STYLES[k].luxe!);
    expect(new Set(cities.map(key)).size).toBe(cities.length);
  });
});
