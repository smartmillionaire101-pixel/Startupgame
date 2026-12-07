/**
 * The interior designer (player feedback: "Please let me have an AI assistant
 * in my house that can decorate for me if I want and pay them. I can't be
 * bothered decorating myself").
 *
 * `home.designer.propose` asks a designer from your city over for a style
 * and a budget. They draw up a plan from the catalogue: a thing for each
 * slot of your home (its tier picked for the budget, the style's slots
 * first), the style's wood finish, floors for your rooms and paint for the
 * walls, and, with budget to spare and room for them, more of the style's
 * decor (plants, art, rugs, lamps, books). `reroll` is another take: another
 * seed, so another palette and other accents. The plan, its price and the
 * designer's fee wait for you; the designer is over while they do
 * (homeguests.ts).
 *
 * `home.designer.accept` buys it through the ordinary purchase path, line by
 * line (`buyFurniture`, `buyExtra`, `homeFinish`: the same tills, sell-backs
 * and checks as buying it yourself), then pays the fee; any refusal undoes
 * the whole job. Your client places everything with the home's placement
 * rules (each thing in its slot's spot, the extras in the nearest free spot
 * that keeps every path clear). `home.designer.decline` sends them home.
 *
 * Plan rules:
 * - Only what's sold in this world (round 7's bathroom and hallway things with
 *   the gameplay note); never the laptop, Wi-Fi, backup power or the console
 *   (yours to choose); nothing the home already comes with as good (`fitted`).
 * - `keep` (the default): what you have stays when it's as good as the plan;
 *   otherwise it's replaced and sold back (40%, `SELL_BACK`) as credit.
 * - Total = items + finishes + fee − credit, never over the budget: paid
 *   finishes fall back to free ones first, then the least important slots
 *   come down a tier, then the least important are left out.
 * - Extras only with budget left, at most `EXTRAS_BY_HOME` for the size of
 *   home and within the shop's limits (`EXTRAS_PER_SLOT`, `EXTRAS_MAX`).
 * - Fee: a share of the items and finishes by budget (`BUDGETS[].feePct`),
 *   at least `FEE_MIN_COL` of the cost of living, to the city's furniture
 *   store (where the designer works) through the ledger.
 *
 * New commands only: worlds that never issue them play as before. Seeded:
 * the same world, player, choice and take give the same plan.
 */
import {
  FURNITURE_SLOTS,
  SELL_BACK,
  furnitureItem,
  furnitureLabel,
} from './data/lifestyle-shop.js';
import { EXTRAS_MAX, EXTRAS_PER_SLOT, finishSpec } from './data/home-style.js';
import { groupsFor, priceWithOptions, WALL_SHOP_KINDS } from './data/catalog.js';
import { ensure } from './errors.js';
import { col, getMarket } from './helpers.js';
import { buyExtra, extraSlotsOf, homeFinish } from './homestyle.js';
import { addHomeGuest, extendHomeGuest, guestsLeave, homeMinute } from './homeguests.js';
import { account, transfer } from './ledger.js';
import { formatMoney, scale } from './money.js';
import { npcPerson } from './people.js';
import { residenceView } from './property.js';
import { deriveRng } from './rng.js';
import { atHome, buyFurniture, furnitureIn, storeAccount } from './shop.js';
import type { DesignerJob, DesignerLine, Player, World } from './types.js';
import type { MarketId } from './data/markets.js';

export type DesignStyleId = 'modern' | 'afro' | 'luxury' | 'scandi' | 'industrial' | 'local';
export type DesignBudgetId = 'essentials' | 'comfort' | 'premium' | 'luxury';

interface DesignStyle {
  /** Translatable. */
  label: string;
  blurb: string;
  /** Wood finishes (catalogue option ids), floors and paints: a take picks one of each. */
  finishes: readonly string[];
  floors: readonly string[];
  bedFloors: readonly string[];
  wetFloors: readonly string[];
  walls: readonly string[];
  /** The slots this style cares about most (upgraded first, cut last). */
  focus: readonly string[];
  /** What it likes more of: small things only (one-tile decor, pictures), so they fit. */
  extras: readonly string[];
  /** A swatch for the style card. */
  swatch: string;
}

export const DESIGN_STYLES: Record<Exclude<DesignStyleId, 'local'>, DesignStyle> = {
  modern: {
    label: 'Modern minimal',
    blurb: 'Clean lines, white and black, nothing you don’t need.',
    finishes: ['white', 'black'],
    floors: ['concrete', 'cream'],
    bedFloors: ['oak', 'cream'],
    wetFloors: ['cream', 'tile'],
    walls: ['white', 'charcoal'],
    focus: ['sofa', 'bed', 'lights', 'tv', 'desk', 'dining'],
    extras: ['plants', 'lights'],
    swatch: '#e9e7e2',
  },
  afro: {
    label: 'Warm Afro-contemporary',
    blurb: 'Walnut, terracotta, woven rugs, local art and lots of plants.',
    finishes: ['walnut', 'oak'],
    floors: ['parquet-dark', 'parquet'],
    bedFloors: ['parquet', 'carpet'],
    wetFloors: ['tile', 'stone'],
    walls: ['clay', 'sage'],
    focus: ['sofa', 'art', 'rug', 'dining', 'plants', 'lights', 'bed'],
    extras: ['art', 'plants', 'books', 'lights'],
    swatch: '#c47a5a',
  },
  luxury: {
    label: 'Luxury',
    blurb: 'Marble, velvet and the best of everything.',
    finishes: ['green', 'walnut'],
    floors: ['marble', 'stone'],
    bedFloors: ['carpet', 'parquet-dark'],
    wetFloors: ['marble', 'stone'],
    walls: ['navy', 'charcoal'],
    focus: ['sofa', 'bed', 'tv', 'dining', 'art', 'sound', 'lights', 'wardrobe'],
    extras: ['art', 'lights', 'plants', 'sound'],
    swatch: '#1f6e52',
  },
  scandi: {
    label: 'Scandinavian',
    blurb: 'Light oak, white walls, soft light, books and greenery.',
    finishes: ['oak', 'white'],
    floors: ['oak', 'parquet'],
    bedFloors: ['oak', 'carpet'],
    wetFloors: ['cream', 'tile'],
    walls: ['white', 'sage'],
    focus: ['bed', 'sofa', 'lights', 'books', 'plants', 'rug'],
    extras: ['plants', 'lights', 'books'],
    swatch: '#c99a66',
  },
  industrial: {
    label: 'Industrial',
    blurb: 'Black ash, polished concrete, charcoal walls, good speakers.',
    finishes: ['black', 'walnut'],
    floors: ['concrete', 'checker'],
    bedFloors: ['parquet-dark', 'concrete'],
    wetFloors: ['tile', 'concrete'],
    walls: ['charcoal', 'navy'],
    focus: ['sofa', 'lights', 'sound', 'desk', 'books', 'tv'],
    extras: ['lights', 'sound', 'books'],
    swatch: '#3b3d40',
  },
};

/**
 * Each city's own style (player request: "give each city its own style"):
 * a design tradition of the place, in the catalogue's own finishes, floors,
 * paints and decor. Its name is shown with the city ("Victorian townhouse ·
 * London"). Extras stay small things (lamps, art, plants, books, speakers)
 * so they always fit.
 */
export const CITY_STYLES: Record<MarketId, DesignStyle> = {
  lagos: {
    label: 'Afro-luxe',
    blurb:
      'Polished marble and dark parquet, terracotta walls, walnut and velvet, adire and aso-oke cushions, bold Nigerian contemporary art, brass lamps and a serious sound system.',
    finishes: ['walnut', 'green'],
    floors: ['marble', 'parquet-dark'],
    bedFloors: ['parquet-dark', 'carpet'],
    wetFloors: ['marble', 'stone'],
    walls: ['clay', 'charcoal'],
    focus: ['sofa', 'art', 'sound', 'lights', 'tv', 'dining'],
    extras: ['art', 'lights', 'sound', 'plants'],
    swatch: '#a0522d',
  },
  nairobi: {
    label: 'Swahili coastal',
    blurb:
      'Whitewashed walls and cool stone floors, Lamu-style carved wood, kikoi and kanga cushions, woven sisal, Kenyan photography, a big table for guests and potted palms.',
    finishes: ['oak', 'walnut'],
    floors: ['stone', 'parquet'],
    bedFloors: ['parquet', 'carpet'],
    wetFloors: ['tile', 'stone'],
    walls: ['white', 'sage'],
    focus: ['dining', 'plants', 'books', 'sofa', 'rug', 'bed'],
    extras: ['plants', 'books', 'art'],
    swatch: '#2f8f83',
  },
  accra: {
    label: 'Kente modern',
    blurb:
      'Bright white and soft rose walls, cool tiles, kente and batik in gold, green and red, Adinkra symbols on framed prints, a carved hardwood dining table and leafy plants.',
    finishes: ['green', 'walnut'],
    floors: ['tile', 'parquet'],
    bedFloors: ['parquet', 'oak'],
    wetFloors: ['cream', 'tile'],
    walls: ['blush', 'white'],
    focus: ['art', 'rug', 'sofa', 'dining', 'lights', 'plants'],
    extras: ['art', 'plants', 'books'],
    swatch: '#e0a526',
  },
  freetown: {
    label: 'Krio board house',
    blurb:
      'Timber-clad walls like a Krio board house, sage shutters, polished wooden floors, gara tie-dye cloth, a reading corner full of books, a veranda chair and ferns in pots.',
    finishes: ['oak', 'white'],
    floors: ['oak', 'parquet'],
    bedFloors: ['oak', 'carpet'],
    wetFloors: ['tile', 'cream'],
    walls: ['timber', 'sage'],
    focus: ['books', 'dining', 'plants', 'sofa', 'art', 'wardrobe'],
    extras: ['plants', 'books', 'lights'],
    swatch: '#7a9e7e',
  },
  kigali: {
    label: 'Imigongo modern',
    blurb:
      'The bold black, white and russet geometry of Imigongo on the walls and art, polished concrete, agaseke woven baskets, clean black-ash furniture and plenty of green.',
    finishes: ['black', 'oak'],
    floors: ['concrete', 'oak'],
    bedFloors: ['oak', 'parquet'],
    wetFloors: ['cream', 'concrete'],
    walls: ['white', 'charcoal'],
    focus: ['art', 'rug', 'plants', 'lights', 'bed', 'desk'],
    extras: ['art', 'plants', 'lights'],
    swatch: '#8b2c23',
  },
  johannesburg: {
    label: 'Maboneng loft',
    blurb:
      'Exposed concrete, steel and reclaimed wood, black ash, Ndebele-pattern accents, gallery and street art, Edison lamps, a long desk and big speakers.',
    finishes: ['black', 'walnut'],
    floors: ['concrete', 'checker'],
    bedFloors: ['parquet-dark', 'concrete'],
    wetFloors: ['concrete', 'tile'],
    walls: ['navy', 'charcoal'],
    focus: ['sound', 'lights', 'sofa', 'desk', 'books', 'art'],
    extras: ['sound', 'lights', 'books'],
    swatch: '#4a4f55',
  },
  cairo: {
    label: 'Mashrabiya',
    blurb:
      'Carved walnut in the spirit of mashrabiya screens, Islamic geometric tiles underfoot, brass lanterns, kilims and Egyptian cotton, calligraphy art and a low table for tea.',
    finishes: ['walnut', 'black'],
    floors: ['checker', 'stone'],
    bedFloors: ['carpet', 'stone'],
    wetFloors: ['stone', 'tile'],
    walls: ['white', 'clay'],
    focus: ['rug', 'lights', 'dining', 'art', 'sofa', 'books'],
    extras: ['lights', 'art', 'books'],
    swatch: '#c08a3e',
  },
  dubai: {
    label: 'Arabesque luxe',
    blurb:
      'White marble and cream carpets, arabesque patterns, gold-toned lamps, plush majlis-style seating in velvet, a walk-in wardrobe, a cinema screen and orchids.',
    finishes: ['white', 'green'],
    floors: ['marble', 'cream'],
    bedFloors: ['carpet', 'marble'],
    wetFloors: ['marble', 'cream'],
    walls: ['white', 'navy'],
    focus: ['sofa', 'bed', 'lights', 'tv', 'wardrobe', 'dining'],
    extras: ['lights', 'art', 'plants'],
    swatch: '#d4af37',
  },
  london: {
    label: 'Victorian townhouse',
    blurb:
      'A Victorian terrace: deep navy and sage walls, parquet, checkerboard tiles in the bathroom, walnut, a deep buttoned sofa, a library wall, framed prints and pot plants.',
    finishes: ['walnut', 'green'],
    floors: ['parquet', 'carpet'],
    bedFloors: ['carpet', 'parquet'],
    wetFloors: ['checker', 'tile'],
    walls: ['navy', 'sage'],
    focus: ['books', 'sofa', 'lights', 'art', 'bed', 'rug'],
    extras: ['books', 'art', 'lights', 'plants'],
    swatch: '#2f4163',
  },
  'san-francisco': {
    label: 'California casual',
    blurb:
      'Mid-century California: light oak and walnut, white walls, warm wood floors, a low sofa, a good desk and a coffee machine, succulents and fiddle-leaf figs in the sun.',
    finishes: ['oak', 'walnut'],
    floors: ['oak', 'parquet'],
    bedFloors: ['oak', 'carpet'],
    wetFloors: ['tile', 'cream'],
    walls: ['white', 'blush'],
    focus: ['sofa', 'plants', 'desk', 'coffee', 'lights', 'bed'],
    extras: ['plants', 'lights', 'books'],
    swatch: '#e8b04b',
  },
};

export function styleOf(id: DesignStyleId, market: MarketId): DesignStyle {
  if (id !== 'local') return DESIGN_STYLES[id];
  return CITY_STYLES[market] ?? DESIGN_STYLES.modern;
}

interface DesignBudget {
  label: string;
  /** The most the job costs, in cost-of-living units. */
  capCol: number;
  /** The tier everything aims for, and the style's focus slots. */
  base: 1 | 2 | 3;
  focus: 1 | 2 | 3;
  /** The designer's fee: a share of the items and finishes. */
  feePct: number;
}

export const BUDGETS: Record<DesignBudgetId, DesignBudget> = {
  essentials: { label: 'Essentials', capCol: 3.5, base: 1, focus: 2, feePct: 0.15 },
  comfort: { label: 'Comfortable', capCol: 9, base: 2, focus: 2, feePct: 0.12 },
  premium: { label: 'Premium', capCol: 18, base: 2, focus: 3, feePct: 0.1 },
  luxury: { label: 'No expense spared', capCol: 32, base: 3, focus: 3, feePct: 0.08 },
};
/** The smallest fee, in cost-of-living units. */
export const FEE_MIN_COL = 0.1;
/** At most this many extras for the size of home (its lifestyle tier). */
export const EXTRAS_BY_HOME: Record<number, number> = { 1: 1, 2: 2, 3: 4, 4: 6, 5: 8 };
/** Yours to choose: a designer leaves them alone. */
const NOT_DECOR = new Set(['laptop', 'wifi', 'power', 'gaming']);
/** The designer stays this long (game minutes) to show you the plan, and after the job. */
export const DESIGNER_VISIT_MIN = 120;
export const DESIGNER_AFTER_MIN = 40;

const FURNITURE_FIRST = ['sofa', 'bed', 'dining', 'tv', 'desk', 'wardrobe', 'rug', 'lights'];

/** The designer in your city (a person, the same one each time). */
export function designerOf(market: MarketId) {
  const p = npcPerson(market, 497);
  return { id: `designer:${market}`, name: p.name, gender: p.gender };
}

export interface DesignOptions {
  style: DesignStyleId;
  budget: DesignBudgetId;
  seed: number;
  keep?: boolean;
  rooms?: readonly string[];
  /** What the home comes with (slot → tier), from the client's plan of it. */
  fitted?: Readonly<Record<string, number>>;
}

const homeTierOf = (world: World, p: Player) =>
  Math.max(1, Math.min(5, residenceView(world, p)?.lifestyleTier ?? p.lifestyleTier ?? 1));

/** A floor for a room by what the room is for. */
function floorFor(room: string, s: DesignStyle, pick: number): string {
  const id = room.split(':')[1] ?? '';
  const of = (xs: readonly string[]) => xs[pick % xs.length]!;
  if (/bath|kitchen|utility|laundry|pool/.test(id)) return of(s.wetFloors);
  if (/bed|guest|nursery/.test(id)) return of(s.bedFloors);
  return of(s.floors);
}

/** The plan (pure): what to buy, the finishes, the credit, the fee and the total. */
export function designPlan(world: World, me: Player, o: DesignOptions) {
  const m = getMarket(world, me.market);
  const c = col(m);
  const budget = BUDGETS[o.budget];
  const style = styleOf(o.style, m.id);
  const cap = scale(c, budget.capCol);
  const rng = deriveRng(world.seed, 'designer', me.id, o.style, o.budget, o.seed);
  const keep = o.keep ?? true;
  const pick = rng.int(0, 7);
  const finish = style.finishes[pick % style.finishes.length]!;
  // The slots, most important first: the style's focus (a take shuffles its
  // accents), the big furniture, then the rest in catalogue order.
  const focus = [...style.focus.slice(0, 2), ...rng.shuffle(style.focus.slice(2))];
  const order = [...new Set([...focus, ...FURNITURE_FIRST, ...FURNITURE_SLOTS.map(String)])].filter(
    (s) => !NOT_DECOR.has(s) && !!furnitureIn(world, `${s}-1`),
  );
  const owned = new Map((me.home?.items ?? []).map((x) => [x.slot, x]));
  const tierOfItem = (id: string) => furnitureItem(id)?.tier ?? 0;
  const priceOf = (itemId: string, withFinish: boolean) => {
    const base = scale(c, furnitureItem(itemId)!.priceCol);
    const groups = groupsFor('furniture', itemId);
    const fin = withFinish && groups.some((g) => g.id === 'finish') ? { finish } : {};
    return { price: priceWithOptions(base, groups, fin).price, ...fin };
  };
  // Target tiers.
  const target = new Map<string, number>();
  for (const s of order) target.set(s, style.focus.includes(s) ? budget.focus : budget.base);
  // Finishes: the style's, or the free ones when the money's short.
  const ownsFinish = new Set(me.homeStyle?.owned ?? []);
  const finishPrice = (surface: 'floor' | 'wall', id: string) => {
    const f = finishSpec(surface, id);
    return f && f.priceCol > 0 && !ownsFinish.has(`${surface}:${id}`) ? scale(c, f.priceCol) : 0;
  };
  const rooms = [...new Set(o.rooms ?? [])];
  let floors: Record<string, string> = Object.fromEntries(
    rooms.map((r) => [r, floorFor(r, style, pick)]),
  );
  let wall: string | null = style.walls[pick % style.walls.length]!;
  const finishCostOf = () => {
    const ids = new Set(Object.values(floors));
    let n = 0;
    for (const id of ids) n += finishPrice('floor', id);
    if (wall) n += finishPrice('wall', wall);
    return n;
  };
  const build = () => {
    const lines: DesignerLine[] = [];
    let credit = 0;
    for (const s of order) {
      const t = target.get(s) ?? 0;
      if (t <= 0) continue;
      const fit = o.fitted?.[s] ?? 0;
      const have = owned.get(s);
      const haveTier = have ? tierOfItem(have.itemId) : 0;
      if (!have && fit >= t) continue;
      if (have && (keep ? haveTier >= t : haveTier === t)) continue;
      const itemId = `${s}-${t}`;
      const q = priceOf(itemId, true);
      lines.push({
        slot: s,
        itemId,
        ...(q.finish ? { finish: q.finish } : {}),
        action: have ? 'replace' : 'buy',
        price: q.price,
      });
      if (have) credit += Math.round(have.paid * SELL_BACK.furniture);
    }
    return { lines, credit };
  };
  const feeOf = (gross: number) =>
    gross > 0 ? Math.max(Math.round(gross * budget.feePct), scale(c, FEE_MIN_COL)) : 0;
  const totalOf = (lines: DesignerLine[], credit: number) => {
    const gross = lines.reduce((n, l) => n + l.price, 0) + finishCostOf();
    const fee = feeOf(gross);
    return { gross, fee, total: gross + fee - credit };
  };
  let plan = build();
  // Over budget: lower tiers outside the style's focus first (the paint and
  // floors are what make the city's look), then free finishes, then lower
  // tiers anywhere, then fewer things.
  const over = () => totalOf(plan.lines, plan.credit).total > cap;
  const cut = (can: (slot: string, tier: number) => boolean, to: (tier: number) => number) => {
    for (let changed = true; changed && over();) {
      changed = false;
      for (const s of [...order].reverse()) {
        if (!over()) break;
        const t = target.get(s) ?? 0;
        if (!can(s, t)) continue;
        target.set(s, to(t));
        plan = build();
        changed = true;
      }
    }
  };
  cut(
    (s, t) => t > 1 && !style.focus.includes(s),
    (t) => t - 1,
  );
  // Still over: the free floors and paint (the style's own when it has one).
  if (over()) {
    floors = Object.fromEntries(
      Object.entries(floors).map(([r, id]) => {
        if (finishPrice('floor', id) === 0) return [r, id];
        const free = [...style.floors, ...style.bedFloors, ...style.wetFloors].find(
          (x) => finishPrice('floor', x) === 0,
        );
        return [r, free ?? 'oak'];
      }),
    );
    if (wall && finishPrice('wall', wall) > 0)
      wall = style.walls.find((x) => finishPrice('wall', x) === 0) ?? 'white';
    plan = build();
  }
  cut(
    (_, t) => t > 1,
    (t) => t - 1,
  );
  cut(
    (_, t) => t > 0,
    () => 0,
  );
  // Budget to spare: more of the style's decor, as much as the home has room for.
  const extraSlots = new Set(extraSlotsOf(world));
  const room = Math.min(
    EXTRAS_BY_HOME[homeTierOf(world, me)] ?? 2,
    EXTRAS_MAX - (me.homeExtras?.length ?? 0),
  );
  const extras: DesignerLine[] = [];
  const planned = new Map(plan.lines.map((l) => [l.slot, l.itemId]));
  const likes = rng.shuffle(style.extras).filter((s) => extraSlots.has(s));
  for (let i = 0; extras.length < room && likes.length && i < room * likes.length; i++) {
    const s = likes[i % likes.length]!;
    const first = planned.get(s) ?? owned.get(s)?.itemId;
    if (!first) continue;
    const already =
      (me.homeExtras ?? []).filter((x) => x.slot === s).length +
      extras.filter((x) => x.slot === s).length;
    if (already >= EXTRAS_PER_SLOT) continue;
    const line: DesignerLine = {
      slot: s,
      itemId: first,
      action: 'extra',
      price: scale(c, furnitureItem(first)!.priceCol),
    };
    if (totalOf([...plan.lines, ...extras, line], plan.credit).total > cap) break;
    extras.push(line);
  }
  const lines = [...plan.lines, ...extras];
  const sums = totalOf(lines, plan.credit);
  return {
    lines,
    floors,
    wall,
    finishCost: finishCostOf(),
    credit: plan.credit,
    fee: sums.fee,
    total: sums.total,
    gross: sums.gross,
    cap,
    style,
  };
}

/** `home.designer.propose`: the designer comes over with a plan. */
export function proposeDesign(
  world: World,
  me: Player,
  now: number,
  o: Omit<DesignOptions, 'seed'> & { reroll?: boolean },
) {
  atHome(me);
  const m = getMarket(world, me.market);
  const was = me.designerJob;
  const seed = o.reroll && was ? was.seed + 1 : 0;
  const plan = designPlan(world, me, { ...o, seed });
  const fin = Object.keys(plan.floors).length + (plan.wall ? 1 : 0);
  ensure(
    plan.lines.length > 0 || fin > 0,
    'designer.nothing',
    'Your home already looks like that.',
  );
  const designer = designerOf(m.id);
  const job: DesignerJob = {
    style: o.style,
    budget: o.budget,
    seed,
    keep: o.keep ?? true,
    lines: plan.lines,
    floors: plan.floors,
    wall: plan.wall,
    finishCost: plan.finishCost,
    credit: plan.credit,
    fee: plan.fee,
    total: plan.total,
    designer: { id: designer.id, name: designer.name },
    at: homeMinute(world, me, now),
    status: 'proposed',
  };
  me.designerJob = job;
  addHomeGuest(
    world,
    me,
    { personId: designer.id, name: designer.name, kind: 'designer' },
    now,
    DESIGNER_VISIT_MIN,
  );
  const fmt = (v: number) => formatMoney(v, m.data.currency);
  return {
    job: jobView(world, me, job),
    message: `${designer.name.split(' ')[0]} has a plan: ${fmt(job.total)}, fee included.`,
  };
}

/** `home.designer.accept`: bought (the ordinary way) and placed; the fee paid. */
export function acceptDesign(world: World, me: Player, now: number) {
  atHome(me);
  const job = me.designerJob;
  ensure(job && job.status === 'proposed', 'designer.none', 'Ask the designer for a plan first.');
  const m = getMarket(world, me.market);
  const fmt = (v: number) => formatMoney(v, m.data.currency);
  ensure(
    account(world, me.accounts.local).balance >= job.total,
    'home.funds',
    `The job costs ${fmt(job.total)}; you don’t have it.`,
  );
  const before = account(world, me.accounts.local).balance;
  // The things in their slots first, then the extras (each needs its first one).
  for (const l of job.lines.filter((x) => x.action !== 'extra'))
    buyFurniture(world, me, l.itemId, undefined, l.finish ? { options: { finish: l.finish } } : {});
  const extras: string[] = [];
  for (const l of job.lines.filter((x) => x.action === 'extra'))
    extras.push(buyExtra(world, me, l.itemId).extra.id);
  for (const [room, id] of Object.entries(job.floors)) {
    const [floor, name] = room.split(':');
    homeFinish(world, me, 'floor', id, Number(floor), name);
  }
  if (job.wall) homeFinish(world, me, 'wall', job.wall, 0);
  if (job.fee > 0) {
    ensure(
      account(world, me.accounts.local).balance >= job.fee,
      'home.funds',
      `The designer’s fee is ${fmt(job.fee)}; you don’t have it.`,
    );
    const store = storeAccount(m, WALL_SHOP_KINDS);
    transfer(
      world,
      me.accounts.local,
      store?.account ?? m.ext.suppliers,
      job.fee,
      `Interior design by ${job.designer.name}`,
      m.month,
    );
  }
  const spent = before - account(world, me.accounts.local).balance;
  job.status = 'done';
  job.total = spent;
  extendHomeGuest(world, me, job.designer.id, now, DESIGNER_AFTER_MIN);
  return {
    spent,
    fee: job.fee,
    bought: job.lines.length,
    slots: [...new Set(job.lines.map((l) => l.slot))],
    extras,
    message: `${job.designer.name.split(' ')[0]} did your home: ${fmt(spent)}, fee included.`,
  };
}

/** `home.designer.decline`: they go home; nothing is bought. */
export function declineDesign(world: World, me: Player, now: number) {
  const job = me.designerJob;
  ensure(job, 'designer.none', 'No designer to send home.');
  delete me.designerJob;
  guestsLeave(world, me, now, { personId: job.designer.id });
  return { message: job.status === 'proposed' ? 'Maybe another time.' : 'Done.' };
}

function jobView(world: World, p: Player, j: DesignerJob) {
  const m = getMarket(world, p.market);
  return {
    ...j,
    styleLabel: styleOf(j.style as DesignStyleId, m.id).label,
    lines: j.lines.map((l) => {
      const f = furnitureItem(l.itemId);
      const had = p.home?.items.find((x) => x.slot === l.slot);
      const hadItem = had ? furnitureItem(had.itemId) : undefined;
      return {
        ...l,
        label: f ? furnitureLabel(f, m.id) : l.itemId,
        tier: f?.tier ?? 1,
        ...(l.action === 'replace' && hadItem ? { replaces: furnitureLabel(hadItem, m.id) } : {}),
      };
    }),
    finishes: [
      ...[...new Set(Object.values(j.floors))].map((id) => ({
        surface: 'floor' as const,
        id,
        label: finishSpec('floor', id)?.label ?? id,
        rooms: Object.entries(j.floors)
          .filter(([, x]) => x === id)
          .map(([r]) => r),
      })),
      ...(j.wall
        ? [
            {
              surface: 'wall' as const,
              id: j.wall,
              label: finishSpec('wall', j.wall)?.label ?? '',
              rooms: [],
            },
          ]
        : []),
    ],
  };
}

/** `view.me.designer`: the styles, the budgets (and what each is at most), and the job. */
export function designerView(world: World, p: Player) {
  const m = getMarket(world, p.market);
  const c = col(m);
  const d = designerOf(m.id);
  return {
    designer: { id: d.id, name: d.name, gender: d.gender },
    styles: (['modern', 'afro', 'luxury', 'scandi', 'industrial', 'local'] as const).map((id) => {
      const s = styleOf(id, m.id);
      // A city's own style names the city too ("Victorian townhouse · London").
      return {
        id,
        label: s.label,
        blurb: s.blurb,
        swatch: s.swatch,
        ...(id === 'local' ? { city: m.data.name } : {}),
      };
    }),
    budgets: (Object.keys(BUDGETS) as DesignBudgetId[]).map((id) => ({
      id,
      label: BUDGETS[id].label,
      max: scale(c, BUDGETS[id].capCol),
      feePct: BUDGETS[id].feePct,
    })),
    feeMin: scale(c, FEE_MIN_COL),
    job: p.designerJob ? jobView(world, p, p.designerJob) : null,
  };
}
