/**
 * Valuation (§9 "Funding climate", §17). Live public multiples by sector set
 * the climate; the company's own revenue, growth, model and stars set its place in it.
 */
import { clamp } from './math.js';
import { getMarket, lastPnl, usdToLocal } from './helpers.js';
import { starMultiplier } from './stars.js';
import { founderExitsOn, round10On } from './releases.js';
import { fullyDiluted } from './captable.js';
import type { Company, RevenueModel, Stage, World } from './types.js';

/** Investors value revenue models differently: subscription highest, services lowest (§6). */
const MODEL_MULTIPLE: Record<RevenueModel, number> = {
  subscription: 1,
  usage: 0.9,
  transaction: 0.8,
  marketplace: 0.75,
  'one-off': 0.4,
  services: 0.3,
};

/** Typical pre-money in USD for a company raising this stage in a deep market (London). */
export const STAGE_FLOOR_USD: Record<Stage, number> = {
  'pre-seed': 1_500_000,
  seed: 5_000_000,
  'series-a': 18_000_000,
  'series-b': 60_000_000,
  'series-c': 180_000_000,
};

/** Monthly revenue growth over the last three months (compound). */
export function monthlyGrowth(c: Company): number {
  const h = c.finance.history;
  if (h.length < 2) return 0;
  const now = h[h.length - 1]!.revenue;
  const then = h[Math.max(0, h.length - 4)]!.revenue;
  const n = Math.min(3, h.length - 1);
  if (then <= 0) return now > 0 ? 0.3 : 0;
  return Math.pow(now / then, 1 / n) - 1;
}

export interface ValuationBreakdown {
  arr: number;
  multiple: number;
  revenueBased: number;
  floor: number;
  value: number;
  /** Share of the value that comes from revenue (the rest is team and market), 0–1. */
  fromRevenue: number;
  /**
   * Founder-exits note: what each driver contributes, so a founder can see
   * why the number is what it is and what would raise it. Absent before.
   */
  drivers?: ValuationDrivers;
}

/** The parts of a valuation (FOUNDER_EXITS_NOTE), each a factor or an amount. */
export interface ValuationDrivers {
  stage: Stage;
  /** Monthly revenue growth over the last quarter (0.05 = 5%). */
  growth: number;
  sectorMultiple: number;
  /** Country risk and depth of capital (the city's discount to US multiples). */
  marketDepth: number;
  modelFactor: number;
  growthFactor: number;
  starFactor: number;
  climate: number;
  /** Private growth companies price above public peers at early stages. */
  stagePremium: number;
  /** The stage's comparable pre-money in this city, before product fit and stars. */
  comparable: number;
  /** Product fit's factor on the comparable. */
  fitFactor: number;
  /** Weight on revenue (the rest on the stage's comparables). */
  weight: number;
  /** The last round's post-money and the step-up momentum earns on it. */
  lastPostMoney: number;
  stepUp: number;
  /** The value the last round and momentum hold up (0 without a round). */
  anchor: number;
  /** Which part set the final number. */
  basis: 'revenue' | 'comparables' | 'blend' | 'last-round';
}

/**
 * The founder-exits rebalance (FOUNDER_EXITS_NOTE). Player feedback at Series
 * A: "when I try to sell to investors valuation sucks". Before, a Series A
 * price leaned 85% on revenue × public multiple, so a growing company with
 * modest revenue was priced far below its own last round (a down round for
 * growing). Now:
 *  - private growth companies get a stage premium over public peers, and
 *    growth counts more (1 + 12 × monthly growth, 0.5–3.5);
 *  - Series A weighs revenue 60% (B 75%, C 85%) against the stage's
 *    comparables (team, market, product fit), which from Series A count only
 *    up to 2.5× the revenue-based value (or the last post-money, or the
 *    previous stage's comparables, whichever is more);
 *  - the last round holds the price up: never below last post-money ×
 *    (1 + 10 × growth), 0.6–2.5, so a company growing 5% a month is worth
 *    about 1.5× its last post-money and a shrinking one can still fall.
 */
export const VALUATION = {
  growthSlope: 12,
  growthFactor: [0.5, 3.5] as const,
  stagePremium: {
    'pre-seed': 1.3,
    seed: 1.3,
    'series-a': 1.25,
    'series-b': 1.15,
    'series-c': 1.05,
  } as Record<Stage, number>,
  weight: {
    'pre-seed': 0.2,
    seed: 0.45,
    'series-a': 0.6,
    'series-b': 0.75,
    'series-c': 0.85,
  } as Record<Stage, number>,
  /** From Series A, comparables count up to this many times the revenue-based value. */
  compsCap: 2.5,
  stepUpSlope: 10,
  stepUp: [0.6, 2.5] as const,
  /** Growth counted at most (a month), and for revenue under a quarter old. */
  maxGrowth: 0.15,
  youngGrowth: 0.05,
  /** A company with no revenue: the last round holds at most 80% of its price. */
  noRevenueStepUp: 0.8,
} as const;

/** What a rational AI investor thinks the company is worth today (pre-money, local minor). */
export function valueCompany(world: World, c: Company, stage: Stage): ValuationBreakdown {
  if (founderExitsOn(world)) return valueCompanyRebalanced(world, c, stage);
  const m = getMarket(world, c.market);
  const last = lastPnl(c);
  const arr = (last?.revenue ?? 0) * 12;
  const growth = monthlyGrowth(c);
  const growthFactor = clamp(1 + growth * 8, 0.5, 3);
  const multiple =
    m.multiples[c.industry] *
    m.data.multipleDiscount *
    MODEL_MULTIPLE[c.revenueModel] *
    growthFactor *
    starMultiplier(c.stars.value) *
    m.climate;
  const revenueBased = Math.round(arr * multiple);
  const marketDepth = m.data.multipleDiscount / 0.9;
  const floorUsd =
    STAGE_FLOOR_USD[stage] * marketDepth * (0.5 + (0.5 * c.product.fit) / 0.5) * m.climate;
  const floor = Math.round(
    usdToLocal(world, m, floorUsd) * clamp(starMultiplier(c.stars.value), 0.6, 1.4),
  );
  // Early stages lean on the floor (team, market); later stages are mostly revenue.
  const weight = stage === 'pre-seed' ? 0.2 : stage === 'seed' ? 0.5 : 0.85;
  const value = Math.max(
    Math.round(floor * (1 - weight) + revenueBased * weight),
    Math.round(floor * 0.5),
  );
  const fromRevenue = value > 0 ? Math.min(1, (revenueBased * weight) / value) : 0;
  return { arr, multiple, revenueBased, floor, value, fromRevenue };
}

/** From Series A, a company short of the stage's revenue is priced like the stage before. */
const PREVIOUS_STAGE: Record<Stage, Stage | null> = {
  'pre-seed': null,
  seed: null,
  'series-a': 'seed',
  'series-b': 'series-a',
  'series-c': 'series-b',
};

function valueCompanyRebalanced(world: World, c: Company, stage: Stage): ValuationBreakdown {
  const m = getMarket(world, c.market);
  const V = VALUATION;
  const last = lastPnl(c);
  const arr = (last?.revenue ?? 0) * 12;
  // Growth counts once there is a quarter of revenue to measure it on; revenue
  // that started from nothing counts as 5% a month at most (not "30%"), and a
  // quarter's growth counts up to 15% a month.
  const h = c.finance.history;
  const then = h.length >= 4 ? h[h.length - 4]!.revenue : 0;
  const measured = monthlyGrowth(c);
  const growth = then > 0 ? clamp(measured, -0.3, V.maxGrowth) : Math.min(measured, V.youngGrowth);
  const growthFactor = clamp(1 + growth * V.growthSlope, V.growthFactor[0], V.growthFactor[1]);
  const sectorMultiple = m.multiples[c.industry];
  const modelFactor = MODEL_MULTIPLE[c.revenueModel];
  const starFactor = starMultiplier(c.stars.value);
  const stagePremium = V.stagePremium[stage];
  const multiple =
    sectorMultiple *
    m.data.multipleDiscount *
    modelFactor *
    growthFactor *
    starFactor *
    m.climate *
    stagePremium;
  const revenueBased = Math.round(arr * multiple);
  const marketDepth = m.data.multipleDiscount / 0.9;
  const fitFactor = clamp(0.6 + 0.8 * c.product.fit, 0.6, 1.4);
  const comparable = Math.round(
    usdToLocal(world, m, STAGE_FLOOR_USD[stage] * marketDepth * m.climate),
  );
  const lastPostMoney = c.capTable.lastPostMoney;
  // From Series A, comparables count only as far as the revenue (or the last
  // round) backs them: a company with little revenue isn't a Series B peer.
  const comps = Math.round(comparable * fitFactor * clamp(starFactor, 0.6, 1.4));
  // ... but never below the stage before's comparables: a company without the
  // revenue for this stage is still worth what a company at the last stage is
  // (without this, a pre-revenue company raising a Series A was worth nothing).
  const prev = PREVIOUS_STAGE[stage];
  const prevComps = prev
    ? Math.round(comps * (STAGE_FLOOR_USD[prev] / STAGE_FLOOR_USD[stage]))
    : comps;
  const floor = prev
    ? Math.min(comps, Math.max(revenueBased * V.compsCap, lastPostMoney, prevComps))
    : comps;
  const weight = V.weight[stage];
  const blend = Math.round(floor * (1 - weight) + revenueBased * weight);
  const troubled = !!c.distress || !!c.hibernation;
  // Without revenue the last round can't hold the price up: it can fall to 80% of it.
  const stepUp =
    arr > 0
      ? clamp((1 + growth * V.stepUpSlope) * (troubled ? 0.7 : 1), V.stepUp[0], V.stepUp[1])
      : V.noRevenueStepUp;
  const anchor = Math.round(lastPostMoney * stepUp);
  const value = Math.max(blend, anchor, Math.round(floor * 0.5));
  const basis: ValuationDrivers['basis'] =
    value === anchor && anchor > blend
      ? 'last-round'
      : revenueBased * weight >= floor * (1 - weight) * 2
        ? 'revenue'
        : floor * (1 - weight) >= revenueBased * weight * 2
          ? 'comparables'
          : 'blend';
  const fromRevenue = value > 0 ? Math.min(1, (revenueBased * weight) / value) : 0;
  return {
    arr,
    multiple,
    revenueBased,
    floor,
    value,
    fromRevenue,
    drivers: {
      stage,
      growth,
      sectorMultiple,
      marketDepth,
      modelFactor,
      growthFactor,
      starFactor,
      climate: m.climate,
      stagePremium,
      comparable,
      fitFactor,
      weight,
      lastPostMoney,
      stepUp,
      anchor,
      basis,
    },
  };
}

/**
 * Round 10: a listed company's value is its stock market value (share price
 * × shares). Null when it isn't listed, or before the note: callers fall back
 * to the valuation model.
 */
export function listedValue(world: World, c: Company): number | null {
  if (c.ipo?.status !== 'listed' || !round10On(world)) return null;
  return Math.round((c.ipo.price ?? 0) * fullyDiluted(c.capTable));
}

/** What the company is worth: its stock market value once listed, else the valuation model. */
export const companyValue = (world: World, c: Company, stage: Stage): number =>
  listedValue(world, c) ?? valueCompany(world, c, stage).value;
