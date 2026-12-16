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
  topTierOf,
} from './data/lifestyle-shop.js';
import { EXTRAS_MAX, EXTRAS_PER_SLOT, finishSpec } from './data/home-style.js';
import { groupsFor, priceWithOptions, WALL_SHOP_KINDS } from './data/catalog.js';
import { ensure } from './errors.js';
import { col, getMarket } from './helpers.js';
import { buyExtra, extraSlotsOf, homeFinish } from './homestyle.js';
import { addHomeGuest, extendHomeGuest, guestsLeave, homeMinute } from './homeguests.js';
import { account, transfer } from './ledger.js';
import { newId } from './ids.js';
import { formatMoney, scale } from './money.js';
import { npcPerson } from './people.js';
import { residenceView } from './property.js';
import { designerLuxuryOn } from './releases.js';
import { deriveRng } from './rng.js';
import { atHome, buyFurniture, furnitureIn, storeAccount } from './shop.js';
import type { DesignerFinance, DesignerJob, DesignerLine, Player, World } from './types.js';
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
  /** Designer luxury: the style's richer look at Premium and above. */
  luxe?: LuxeLook;
}

/**
 * Designer luxury (DESIGNER_LUXURY_NOTE): what a style does with real money
 * (Premium and No expense spared): its wood finishes for the Designer tier,
 * the richer floors and walls (herringbone, dark marble, jewel paints,
 * panelling, a marble wainscot) and the bigger decor it likes more of.
 */
interface LuxeLook {
  /**
   * The Designer tier's upholstery (catalogue luxeFinish ids): each city's
   * own velvet, wood and trim, so the top budgets look like the place.
   */
  velvets: readonly string[];
  finishes: readonly string[];
  floors: readonly string[];
  bedFloors: readonly string[];
  walls: readonly string[];
  extras: readonly string[];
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
    luxe: {
      velvets: ['white', 'black'],
      finishes: ['black', 'white'],
      floors: ['marble-dark', 'marble'],
      bedFloors: ['herringbone'],
      walls: ['wainscot', 'charcoal'],
      extras: ['plants', 'lights', 'art', 'rug'],
    },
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
    luxe: {
      velvets: ['walnut', 'gold'],
      finishes: ['walnut'],
      floors: ['herringbone', 'parquet-dark'],
      bedFloors: ['herringbone'],
      walls: ['clay', 'panelled'],
      extras: ['art', 'plants', 'rug', 'lights', 'books'],
    },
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
    luxe: {
      velvets: ['emerald', 'navy'],
      finishes: ['walnut'],
      floors: ['marble-dark', 'marble'],
      bedFloors: ['herringbone', 'carpet'],
      walls: ['wainscot', 'emerald'],
      extras: ['art', 'lights', 'plants', 'rug', 'sound'],
    },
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
    luxe: {
      velvets: ['oak', 'sage'],
      finishes: ['oak', 'white'],
      floors: ['herringbone'],
      bedFloors: ['herringbone', 'carpet'],
      walls: ['wainscot', 'limewash'],
      extras: ['plants', 'lights', 'books', 'rug'],
    },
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
    luxe: {
      velvets: ['charcoal', 'black'],
      finishes: ['black'],
      floors: ['concrete', 'marble-dark'],
      bedFloors: ['herringbone'],
      walls: ['raw-concrete', 'charcoal'],
      extras: ['lights', 'sound', 'books', 'art'],
    },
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
    luxe: {
      velvets: ['emerald'],
      finishes: ['walnut', 'green'],
      floors: ['marble-dark'],
      bedFloors: ['herringbone'],
      walls: ['emerald', 'oxblood'],
      extras: ['art', 'lights', 'plants', 'sound', 'rug'],
    },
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
    luxe: {
      velvets: ['ocean'],
      finishes: ['oak', 'white'],
      floors: ['stone'],
      bedFloors: ['oak'],
      walls: ['limewash'],
      extras: ['plants', 'art', 'rug', 'books'],
    },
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
    luxe: {
      velvets: ['gold'],
      finishes: ['walnut'],
      floors: ['herringbone', 'tile'],
      bedFloors: ['herringbone'],
      walls: ['blush'],
      extras: ['art', 'plants', 'rug', 'lights'],
    },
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
    luxe: {
      velvets: ['sage'],
      finishes: ['oak'],
      floors: ['oak'],
      bedFloors: ['oak'],
      walls: ['timber', 'ochre'],
      extras: ['plants', 'books', 'lights', 'art'],
    },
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
    luxe: {
      velvets: ['russet'],
      finishes: ['black'],
      floors: ['concrete'],
      bedFloors: ['oak'],
      walls: ['imigongo'],
      extras: ['art', 'plants', 'lights', 'rug'],
    },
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
    luxe: {
      velvets: ['charcoal'],
      finishes: ['black'],
      floors: ['concrete'],
      bedFloors: ['herringbone'],
      walls: ['raw-concrete'],
      extras: ['sound', 'lights', 'art', 'books'],
    },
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
    luxe: {
      velvets: ['turquoise'],
      finishes: ['walnut'],
      floors: ['zellige'],
      bedFloors: ['parquet-dark'],
      walls: ['sapphire'],
      extras: ['lights', 'art', 'rug', 'books'],
    },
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
    luxe: {
      velvets: ['white'],
      finishes: ['white'],
      floors: ['marble'],
      bedFloors: ['marble'],
      walls: ['wainscot'],
      extras: ['lights', 'art', 'plants', 'rug'],
    },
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
    luxe: {
      velvets: ['navy'],
      finishes: ['walnut'],
      floors: ['herringbone'],
      bedFloors: ['herringbone'],
      walls: ['panelled'],
      extras: ['books', 'art', 'lights', 'plants', 'rug'],
    },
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
    luxe: {
      velvets: ['oak'],
      finishes: ['oak', 'walnut'],
      floors: ['oak', 'herringbone'],
      bedFloors: ['oak'],
      walls: ['white'],
      extras: ['plants', 'lights', 'art', 'books'],
    },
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
  /** The tier everything aims for, and the style's focus slots (never above a slot's top tier). */
  base: 1 | 2 | 3 | 4;
  focus: 1 | 2 | 3 | 4;
  /** Designer luxury: the style's first focus slots aim this high too (the room's centrepiece). */
  star?: { n: number; tier: 4 };
  /** The designer's fee: a share of the items and finishes. */
  feePct: number;
}

export const BUDGETS: Record<DesignBudgetId, DesignBudget> = {
  essentials: { label: 'Essentials', capCol: 3.5, base: 1, focus: 2, feePct: 0.15 },
  comfort: { label: 'Comfortable', capCol: 9, base: 2, focus: 2, feePct: 0.12 },
  premium: { label: 'Premium', capCol: 18, base: 2, focus: 3, feePct: 0.1 },
  luxury: { label: 'No expense spared', capCol: 32, base: 3, focus: 3, feePct: 0.08 },
};
/**
 * Designer luxury (DESIGNER_LUXURY_NOTE): Premium gets a Designer-tier
 * centrepiece (the style's first focus slot), and No expense spared aims
 * every slot at its top tier (the Designer tier where there is one) with a
 * cap to match.
 */
export const BUDGETS_LUXE: Record<DesignBudgetId, DesignBudget> = {
  ...BUDGETS,
  premium: { ...BUDGETS.premium, star: { n: 1, tier: 4 } },
  luxury: { label: 'No expense spared', capCol: 48, base: 4, focus: 4, feePct: 0.08 },
};
/** The smallest fee, in cost-of-living units. */
export const FEE_MIN_COL = 0.1;
/** At most this many extras for the size of home (its lifestyle tier). */
export const EXTRAS_BY_HOME: Record<number, number> = { 1: 1, 2: 2, 3: 4, 4: 6, 5: 8 };
/**
 * Designer luxury: the top budgets place more (still within the shop's
 * limits and the home's placement rules: each extra in a free spot that
 * keeps every path clear).
 */
export const EXTRAS_BY_BUDGET: Partial<Record<DesignBudgetId, Record<number, number>>> = {
  premium: { 1: 2, 2: 3, 3: 5, 4: 7, 5: 9 },
  luxury: { 1: 4, 2: 6, 3: 8, 4: 10, 5: 12 },
};
/**
 * Designer luxury: paying in instalments. A deposit now (with the fee), the
 * rest monthly as store credit: a personal loan from the city's bank on the
 * furniture store's behalf (credit.ts settles it each month end, and two
 * missed payments in a row are a default on your credit record, as any
 * personal loan). Pay it off early from the Bank app.
 */
export const DESIGNER_FINANCE = { depositPct: 0.2, months: 24, rateBps: 990 } as const;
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
  /** Designer luxury: the full budget, paid in instalments (else fitted to your cash). */
  instalments?: boolean;
}

const homeTierOf = (world: World, p: Player) =>
  Math.max(1, Math.min(5, residenceView(world, p)?.lifestyleTier ?? p.lifestyleTier ?? 1));

/** A floor for a room by what the room is for. */
function floorFor(
  room: string,
  s: { floors: readonly string[]; bedFloors: readonly string[]; wetFloors: readonly string[] },
  pick: number,
): string {
  const id = room.split(':')[1] ?? '';
  const of = (xs: readonly string[]) => xs[pick % xs.length]!;
  if (/bath|kitchen|utility|laundry|pool/.test(id)) return of(s.wetFloors);
  if (/bed|guest|nursery/.test(id)) return of(s.bedFloors);
  return of(s.floors);
}

/** The budgets in this world (designer luxury's, or the first ones). */
export const budgetsOf = (world: World) => (designerLuxuryOn(world) ? BUDGETS_LUXE : BUDGETS);

/** Instalments on what the things and finishes come to (after credit): the deposit, the loan, the monthly. */
export function financeOf(net: number): DesignerFinance | null {
  if (net <= 0) return null;
  const F = DESIGNER_FINANCE;
  const financed = Math.round(net * (1 - F.depositPct));
  if (financed <= 0) return null;
  const r = F.rateBps / 10_000 / 12;
  const monthly = Math.ceil((financed * r) / (1 - Math.pow(1 + r, -F.months)));
  return {
    deposit: net - financed,
    financed,
    months: F.months,
    rateBps: F.rateBps,
    monthly,
    totalCost: net - financed + monthly * F.months,
  };
}

/** What a plan needs from you on the day: the whole total, or the deposit and the fee. */
const upfrontOf = (total: number, fee: number, finance: DesignerFinance | null) =>
  finance ? finance.deposit + fee : total;

/**
 * The plan (pure): what to buy, the finishes, the credit, the fee and the
 * total. Designer luxury: never more than you can pay, fee included (the
 * budget's cap or your cash, whichever is less), or on instalments the full
 * budget with a deposit and fee you can pay.
 */
export function designPlan(world: World, me: Player, o: DesignOptions) {
  const luxe = designerLuxuryOn(world);
  const m = getMarket(world, me.market);
  const budgetCap = scale(col(m), budgetsOf(world)[o.budget].capCol);
  if (!luxe) return planAt(world, me, o, budgetCap);
  const cash = Math.max(0, account(world, me.accounts.local).balance);
  if (!o.instalments) {
    const plan = planAt(world, me, o, Math.min(budgetCap, cash));
    return { ...plan, ...(cash < budgetCap ? { fittedTo: cash } : {}) };
  }
  // Instalments: the full budget, unless even its deposit and fee are more than you have.
  let cap = budgetCap;
  let plan = planAt(world, me, o, cap, true);
  for (let i = 0; i < 12 && upfrontOf(plan.total, plan.fee, plan.finance) > cash; i++) {
    const up = upfrontOf(plan.total, plan.fee, plan.finance);
    cap = Math.floor((cap * cash) / up) - 1;
    plan = planAt(world, me, o, Math.max(0, cap), true);
  }
  return { ...plan, ...(cap < budgetCap ? { fittedTo: cash } : {}) };
}

function planAt(world: World, me: Player, o: DesignOptions, cap: number, instalments = false) {
  const luxeOn = designerLuxuryOn(world);
  const m = getMarket(world, me.market);
  const c = col(m);
  const budget = budgetsOf(world)[o.budget];
  const style = styleOf(o.style, m.id);
  const rng = deriveRng(world.seed, 'designer', me.id, o.style, o.budget, o.seed);
  const keep = o.keep ?? true;
  const pick = rng.int(0, 7);
  // Designer luxury: real money gets the style's richer look.
  const rich = luxeOn && (o.budget === 'premium' || o.budget === 'luxury') ? style.luxe : undefined;
  const look = rich
    ? {
        finishes: rich.finishes,
        floors: rich.floors,
        bedFloors: rich.bedFloors,
        wetFloors: style.wetFloors,
        walls: rich.walls,
        extras: o.budget === 'luxury' ? rich.extras : style.extras,
      }
    : style;
  const finish = look.finishes[pick % look.finishes.length]!;
  // The Designer tier's upholstery: the city's own velvet (else the wood finish).
  const velvet = rich ? rich.velvets[pick % rich.velvets.length]! : finish;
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
    const f = tierOfItem(itemId) >= 4 ? velvet : finish;
    const fin = withFinish && groups.some((g) => g.id === 'finish') ? { finish: f } : {};
    return { price: priceWithOptions(base, groups, fin).price, ...fin };
  };
  // Target tiers (never above what the slot comes in, or what this world sells).
  const top = (s: string) => (luxeOn ? topTierOf(s) : 3);
  const target = new Map<string, number>();
  const stars = new Set(budget.star ? style.focus.slice(0, budget.star.n) : []);
  for (const s of order) {
    const want = stars.has(s)
      ? budget.star!.tier
      : style.focus.includes(s)
        ? budget.focus
        : budget.base;
    target.set(s, Math.min(want, top(s)));
  }
  const wanted = new Map(target);
  // Finishes: the style's, or the free ones when the money's short.
  const ownsFinish = new Set(me.homeStyle?.owned ?? []);
  const finishPrice = (surface: 'floor' | 'wall', id: string) => {
    const f = finishSpec(surface, id);
    return f && f.priceCol > 0 && !ownsFinish.has(`${surface}:${id}`) ? scale(c, f.priceCol) : 0;
  };
  const rooms = [...new Set(o.rooms ?? [])];
  let floors: Record<string, string> = Object.fromEntries(
    rooms.map((r) => [r, floorFor(r, look, pick)]),
  );
  let wall: string | null = look.walls[pick % look.walls.length]!;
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
  const homeRoom = (luxeOn ? EXTRAS_BY_BUDGET[o.budget] : undefined) ?? EXTRAS_BY_HOME;
  const byHome = homeRoom[homeTierOf(world, me)] ?? 2;
  const room = Math.min(byHome, EXTRAS_MAX - (me.homeExtras?.length ?? 0));
  const extras: DesignerLine[] = [];
  const planned = new Map(plan.lines.map((l) => [l.slot, l.itemId]));
  const likes = rng.shuffle(look.extras).filter((s) => extraSlots.has(s));
  let capped = false;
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
    if (totalOf([...plan.lines, ...extras, line], plan.credit).total > cap) {
      capped = true;
      break;
    }
    extras.push(line);
  }
  const lines = [...plan.lines, ...extras];
  const sums = totalOf(lines, plan.credit);
  // Designer luxury: everything at its top tier, the home's room for extras
  // used up and money still left: a bigger home would take more.
  const outgrown =
    luxeOn &&
    !capped &&
    extras.length >= room &&
    room === byHome &&
    order.every((s) => target.get(s) === top(s) && wanted.get(s) === top(s)) &&
    cap - sums.total >= scale(c, 1);
  const finance = luxeOn && instalments ? financeOf(sums.total - sums.fee) : null;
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
    finance,
    outgrown,
    /** Designer luxury: the cash it was fitted to, when that was less than the budget. */
    fittedTo: undefined as number | undefined,
  };
}

/** `home.designer.propose`: the designer comes over with a plan. */
export function proposeDesign(
  world: World,
  me: Player,
  now: number,
  o: Omit<DesignOptions, 'seed'> & { reroll?: boolean; take?: number },
) {
  atHome(me);
  const m = getMarket(world, me.market);
  const was = me.designerJob;
  // `take`: one of the three designs (designOptions), drawn up the same way.
  const seed = o.reroll && was ? was.seed + 1 : (o.take ?? 0);
  const plan = designPlan(world, me, { ...o, seed });
  const fmt = (v: number) => formatMoney(v, m.data.currency);
  const fittedTo = plan.fittedTo;
  // Designer luxury: fitted to your cash and nothing fits: say so (not "already looks like that").
  ensure(
    fittedTo === undefined || plan.lines.length > 0,
    'home.funds',
    `You have ${fmt(fittedTo ?? 0)}: not enough for the designer to buy anything at this budget, fee included. Try Essentials, or come back with more.`,
  );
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
    ...(plan.finance ? { finance: plan.finance } : {}),
    ...(fittedTo !== undefined ? { fittedTo } : {}),
    ...(plan.outgrown ? { outgrown: true } : {}),
  };
  me.designerJob = job;
  addHomeGuest(
    world,
    me,
    { personId: designer.id, name: designer.name, kind: 'designer' },
    now,
    DESIGNER_VISIT_MIN,
  );
  return {
    job: jobView(world, me, job),
    message: job.finance
      ? `${designer.name.split(' ')[0]} has a plan: ${fmt(job.finance.deposit + job.fee)} now, then ${fmt(job.finance.monthly)} a month for ${job.finance.months} months.`
      : `${designer.name.split(' ')[0]} has a plan: ${fmt(job.total)}, fee included.`,
  };
}

/** The order the three-design shortlist goes through the styles: the city's own first. */
export const OPTION_STYLES = ['local', 'afro', 'modern', 'luxury', 'scandi', 'industrial'] as const;

/** The biggest budget you can pay in full now (Essentials when none: it's fitted to your cash). */
export function budgetForCash(world: World, me: Player): DesignBudgetId {
  const m = getMarket(world, me.market);
  const cash = Math.max(0, account(world, me.accounts.local).balance);
  const budgets = budgetsOf(world);
  const fits = (Object.keys(budgets) as DesignBudgetId[]).filter(
    (id) => scale(col(m), budgets[id].capCol) <= cash,
  );
  return fits.at(-1) ?? 'essentials';
}

/**
 * `home.designer.options` (player feedback: "I'd like to click on it, let it
 * do designs and give me options, I select the design I want for all floors
 * and pay"): three designs for the whole home at once, in three styles, at
 * the budget you can pay (unless you pick one). Nothing is bought or stored;
 * picking one is `home.designer.propose` with its style and `take`.
 * `set` 1, 2 …: the next three styles, then fresh takes on them.
 */
export function designOptions(
  world: World,
  me: Player,
  o: Omit<DesignOptions, 'seed' | 'style' | 'budget'> & { budget?: DesignBudgetId; set?: number },
) {
  atHome(me);
  const m = getMarket(world, me.market);
  const budget = o.budget ?? budgetForCash(world, me);
  const set = Math.max(0, o.set ?? 0);
  const n = OPTION_STYLES.length;
  const take = Math.floor((set * 3) / n);
  const options = [0, 1, 2].map((i) => {
    const style = OPTION_STYLES[(set * 3 + i) % n]!;
    const plan = designPlan(world, me, {
      style,
      budget,
      seed: take,
      ...(o.keep !== undefined ? { keep: o.keep } : {}),
      ...(o.rooms ? { rooms: o.rooms } : {}),
      ...(o.fitted ? { fitted: o.fitted } : {}),
      ...(o.instalments ? { instalments: true } : {}),
    });
    const s = styleOf(style, m.id);
    const floor = Object.values(plan.floors)[0] ?? null;
    return {
      style,
      take,
      label: s.label,
      blurb: s.blurb,
      swatch: s.swatch,
      wall: plan.wall ? (finishSpec('wall', plan.wall)?.swatch ?? null) : null,
      floor,
      things: plan.lines.length,
      rooms: Object.keys(plan.floors),
      total: plan.total,
      fee: plan.fee,
      ...(plan.finance ? { monthly: plan.finance.monthly, months: plan.finance.months } : {}),
      ...(plan.fittedTo !== undefined ? { fittedTo: plan.fittedTo } : {}),
      empty: plan.lines.length === 0 && Object.keys(plan.floors).length === 0 && !plan.wall,
    };
  });
  return { budget, set, options };
}

/** `home.designer.accept`: bought (the ordinary way) and placed; the fee paid. */
export function acceptDesign(world: World, me: Player, now: number) {
  atHome(me);
  const job = me.designerJob;
  ensure(job && job.status === 'proposed', 'designer.none', 'Ask the designer for a plan first.');
  const m = getMarket(world, me.market);
  const fmt = (v: number) => formatMoney(v, m.data.currency);
  const finance = job.finance;
  if (finance)
    ensure(
      account(world, me.accounts.local).balance >= finance.deposit + job.fee,
      'home.funds',
      `The deposit and fee come to ${fmt(finance.deposit + job.fee)}; you don’t have it.`,
    );
  else
    ensure(
      account(world, me.accounts.local).balance >= job.total,
      'home.funds',
      `The job costs ${fmt(job.total)}; you don’t have it.`,
    );
  const before = account(world, me.accounts.local).balance;
  const store = storeAccount(m, WALL_SHOP_KINDS);
  // Instalments: the store's credit (the city's bank lends it on their behalf) pays for the rest.
  let lent = 0;
  if (finance) {
    const lender = `${store?.name ?? m.bankName} (designer instalments)`;
    transfer(
      world,
      m.ext.bank,
      me.accounts.local,
      finance.financed,
      `Instalment plan: ${lender}`,
      m.month,
    );
    lent = finance.financed;
    me.loans.push({
      id: newId(world, 'ploan'),
      lender,
      lenderAccount: m.ext.bank,
      lenderBankId: null,
      market: m.id,
      principal: finance.financed,
      outstanding: finance.financed,
      rateBps: finance.rateBps,
      monthlyPayment: finance.monthly,
      monthsLeft: finance.months,
      collateral: null,
      missed: 0,
      productId: 'designer',
    });
  }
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
    transfer(
      world,
      me.accounts.local,
      store?.account ?? m.ext.suppliers,
      job.fee,
      `Interior design by ${job.designer.name}`,
      m.month,
    );
  }
  const spent = before + lent - account(world, me.accounts.local).balance;
  job.status = 'done';
  job.total = spent;
  extendHomeGuest(world, me, job.designer.id, now, DESIGNER_AFTER_MIN);
  return {
    spent,
    /** What left your account today (the deposit and fee on instalments). */
    paidNow: spent - lent,
    fee: job.fee,
    bought: job.lines.length,
    slots: [...new Set(job.lines.map((l) => l.slot))],
    extras,
    ...(finance ? { monthly: finance.monthly, months: finance.months } : {}),
    message: finance
      ? `${job.designer.name.split(' ')[0]} did your home: ${fmt(spent - lent)} today, then ${fmt(finance.monthly)} a month for ${finance.months} months.`
      : `${job.designer.name.split(' ')[0]} did your home: ${fmt(spent)}, fee included.`,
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
  const luxe = designerLuxuryOn(world);
  const budgets = budgetsOf(world);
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
    budgets: (Object.keys(budgets) as DesignBudgetId[]).map((id) => {
      const max = scale(c, budgets[id].capCol);
      // Designer luxury: about what the whole budget comes to a month on instalments.
      const fin = luxe ? financeOf(Math.round(max / (1 + budgets[id].feePct))) : null;
      return {
        id,
        label: budgets[id].label,
        max,
        feePct: budgets[id].feePct,
        ...(fin ? { monthly: fin.monthly, deposit: fin.deposit } : {}),
      };
    }),
    feeMin: scale(c, FEE_MIN_COL),
    /**
     * Designer luxury (null before): the cash you have (a plan is fitted to it
     * unless you pay in instalments) and the instalment terms.
     */
    money: luxe
      ? {
          cash: Math.max(0, account(world, p.accounts.local).balance),
          instalments: {
            depositPct: DESIGNER_FINANCE.depositPct,
            months: DESIGNER_FINANCE.months,
            rateBps: DESIGNER_FINANCE.rateBps,
          },
        }
      : null,
    job: p.designerJob ? jobView(world, p, p.designerJob) : null,
  };
}
