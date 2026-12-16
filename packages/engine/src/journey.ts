/**
 * The founder journey (blueprint §2.1, §9.2): seven chapters derived from
 * the world as it is, plus the three-prompt objective tracker.
 *
 * Pure derivation: no command is needed to make progress. Steps complete as
 * the company does real things (customers, hires, funding, exits), so a
 * player already mid-game sees their chapters at once. Chapters are guidance,
 * not gates: the current chapter is the first unfinished one, but a later
 * chapter can finish early.
 *
 * The only state kept is small and optional: `Player.journey` (pinned and
 * dismissed prompts, the bootstrap choice) and a `founder.chapter-N`
 * milestone when a chapter completes. Recording a chapter never takes an id
 * from the world counter, rolls dice or moves money, so replaying an old
 * command log reaches the same world (plus the new milestones).
 */
import { companyRunway, forwardRunway } from './company.js';
import { bankersOn, dealflowOn, feedbackOn, investorOn } from './releases.js';
import { customerFacts } from './traction.js';
import { inSetup, setupStepsDone } from './setup.js';
import { BANK_TYPES, bankFigures } from './banks.js';
import { BANKERS, currentBank, licenceMissing } from './bankers.js';
import { placeId } from './places.js';
import { col, getMarket, lastPnl, totalCustomers, INBOX_LIMIT } from './helpers.js';
import type { Currency } from './money.js';
import type { Branch, Company, Id, Player, World } from './types.js';
import { STAGES } from './types.js';

/** Every threshold in one place (money in US dollars a month, converted per city). */
export const JOURNEY = {
  hustle: { customers: 3 },
  team: { customers: 10, revenueUsd: 500 },
  fundraising: { runwayMonths: 6 },
  growth: { revenueUsd: 10_000, staff: 5 },
  /** The Empire: any two of second city, acquisition, Series A, a board. */
  empire: { need: 2 },
  exit: { valuationUsd: 5_000_000 },
  /** Dismissed prompts remembered per kind (oldest forgotten first). */
  maxDismissed: 30,
} as const;

export const OBJECTIVE_KINDS = ['main', 'opportunity', 'personal'] as const;
export type ObjectiveKind = (typeof OBJECTIVE_KINDS)[number];

/** Where a step's Go button takes you: a city place id, a bottom tab or a phone app. */
export type JourneyGo =
  | { kind: 'place'; place: string }
  | {
      kind: 'tab';
      tab: 'company' | 'money' | 'me' | 'portfolio' | 'deals' | 'bank';
      /** A section of that tab (the Company tab's Team, say). */
      section?: 'team' | 'roadmap' | 'branches';
    }
  /** `section`: the Capital app's Allocate tab (its founder-to-investor paths). */
  | { kind: 'app'; app: string; section?: 'allocate' };

export interface JourneyStep {
  /** `<chapter>.<step>`, stable: the client keys its copy on it. */
  id: string;
  /** English label (the client has its own translated copy, keyed on `id`). */
  label: string;
  done: boolean;
  /** Not needed to finish the chapter (the Empire and Exit offer several ways). */
  optional?: boolean;
  /** `currency` set: amounts in minor units of that currency. */
  progress?: { have: number; need: number; currency?: Currency };
  go: JourneyGo | null;
}

export interface JourneyChapter {
  n: number;
  id: string;
  title: string;
  story: string;
  status: 'done' | 'current' | 'upcoming';
  /** Home-city month it was recorded complete, or null. */
  doneMonth: number | null;
  /** Steps needed to finish (the rest are optional). */
  need: number;
  steps: JourneyStep[];
}

export interface JourneyView {
  /** Whose journey: a founder's seven chapters, or an investor's five. */
  kind: 'founder' | 'investor' | 'banker';
  /** The current chapter's number (8 when all seven are done). */
  current: number;
  chapters: JourneyChapter[];
  /** Main-objective candidates, best first: unfinished steps from the current chapter on. */
  main: (JourneyStep & { chapter: number })[];
  pinned: Partial<Record<ObjectiveKind, string>>;
  dismissed: Partial<Record<ObjectiveKind, string[]>>;
  /** Chosen to bootstrap (home-city month), or null. */
  bootstrap: number | null;
}

export const chapterMilestone = (n: number) => `founder.chapter-${n}`;

/** Founders (and players who have founded a company) get a journey; others don't. */
export function hasJourney(p: Player): boolean {
  return !p.ai && (p.role === 'founder' || p.companyIds.length > 0);
}

/**
 * Investors get the investor journey: the same chapters and "What to do now"
 * prompts as founders, pointing at the investing the game already has (deal
 * offers, the Invest and Capital apps, Fund I), then the investor career's
 * later steps. It goes by the role you play, so an investor who once started
 * (or sold) a company still follows the investor journey (player feedback:
 * "the investor journey is that of a founder"). Investor-career worlds only.
 */
export function hasInvestorJourney(world: World, p: Player): boolean {
  return !p.ai && p.role === 'investor' && investorOn(world);
}

/**
 * Bankers get the banker journey (bankers note): the licence, opening,
 * lending, trust and a banking group. It goes by the role you play, like the
 * investor journey.
 */
export function hasBankerJourney(world: World, p: Player): boolean {
  return !p.ai && p.role === 'banker' && bankersOn(world);
}

/** Any journey: the one this player follows. */
export const hasAnyJourney = (world: World, p: Player): boolean =>
  hasJourney(p) || hasInvestorJourney(world, p) || hasBankerJourney(world, p);

const bankerChapterMilestone = (n: number) => `banker.chapter-${n}`;

export const investorChapterMilestone = (n: number) => `investor.chapter-${n}`;

// ---------------------------------------------------------------- facts

interface Facts {
  companies: Company[];
  active: Company[];
  /** The company the journey talks about: the first active one, else the latest. */
  main: Company | null;
  ms: Record<string, number>;
  /** Lookups shared by every founder checked in one pass (see recordChaptersAfterSettle). */
  shared?: SharedFacts;
}

/**
 * World-wide lookups built once, on first use, for a pass over many founders.
 * Only valid while companies and branches don't change, which holds while
 * chapters are recorded (that writes milestones and inbox notes only).
 */
interface SharedFacts {
  /** Open branches by company. */
  branches?: Map<Id, Branch[]>;
  /** Active companies with a parent, by parent. */
  subsidiaries?: Map<Id, Company[]>;
}

function groupBy<T>(items: Iterable<T>, key: (x: T) => Id | null | undefined): Map<Id, T[]> {
  const out = new Map<Id, T[]>();
  for (const x of items) {
    const k = key(x);
    if (!k) continue;
    const list = out.get(k);
    if (list) list.push(x);
    else out.set(k, [x]);
  }
  return out;
}

function factsOf(world: World, p: Player, shared?: SharedFacts): Facts {
  const companies = p.companyIds.map((id) => world.companies[id]).filter((c): c is Company => !!c);
  const active = companies.filter((c) => c.status === 'active');
  return {
    companies,
    active,
    main: active[0] ?? companies[companies.length - 1] ?? null,
    ms: p.milestones,
    ...(shared ? { shared } : {}),
  };
}

const usdIn = (world: World, c: Company, usd: number) =>
  Math.round(usd * 100 * getMarket(world, c.market).data.unitsPerUsd);
const currencyOf = (world: World, c: Company) => getMarket(world, c.market).data.currency;
const revenueOf = (c: Company) => lastPnl(c)?.revenue ?? 0;

/** Progress toward a monthly revenue goal, on the company closest to it. */
function revenueProgress(world: World, f: Facts, usd: number) {
  const list = f.active.length ? f.active : f.main ? [f.main] : [];
  let best: { have: number; need: number; currency: Currency } | null = null;
  for (const c of list) {
    const need = usdIn(world, c, usd);
    const have = c.status === 'active' ? revenueOf(c) : 0;
    if (!best || have / need > best.have / best.need)
      best = { have, need, currency: currencyOf(world, c) };
  }
  return best;
}

const maxOver = (cs: Company[], f: (c: Company) => number) =>
  cs.reduce((a, c) => Math.max(a, f(c)), 0);

/** Every way a company of yours has been funded from outside (or chosen not to be). */
export function fundingSources(world: World, p: Player): string[] {
  const out = new Set<string>();
  const mine = new Set(p.companyIds);
  for (const id of p.companyIds) {
    const c = world.companies[id];
    if (!c) continue;
    const outsiders = Object.entries(c.capTable.holdings).some(
      ([h, x]) =>
        (x.kind === 'investor' || x.kind === 'safe-converted') && !c.founderIds.includes(h),
    );
    if (outsiders || c.capTable.safes.length > 0 || c.capTable.roundsRaised > 0) out.add('equity');
    if (c.finance.loans.length > 0) out.add('loan');
    if (c.accelerator) out.add('accelerator');
    // Chapter 3 (§7.3): founder money classified as equity is a funding choice.
    if (Object.keys(c.founderEquity ?? {}).length > 0) out.add('founder');
  }
  for (const r of Object.values(world.ffRounds ?? {}))
    if (r.status === 'closed' && mine.has(r.companyId)) out.add('friends');
  for (const a of Object.values(world.applications ?? {}))
    if (a.kind === 'grant' && a.status === 'accepted' && a.companyId && mine.has(a.companyId))
      out.add('grant');
  if (p.milestones['founder.first-raise'] !== undefined) out.add('equity');
  if (p.milestones['founder.competition'] !== undefined) out.add('competition');
  return [...out].sort();
}

/** Has this founder put their company in front of anyone with money? */
function hasPitched(world: World, p: Player): boolean {
  if (Object.values(world.pitches).some((x) => x.founderId === p.id)) return true;
  if (Object.values(world.ffRounds ?? {}).some((r) => r.founderId === p.id)) return true;
  if (Object.values(world.applications ?? {}).some((a) => a.playerId === p.id && a.companyId))
    return true;
  return Object.values(world.competitions ?? {}).some((c) =>
    c.entries.some((e) => e.founderId === p.id),
  );
}

function secondCity(world: World, f: Facts): boolean {
  const markets = new Set(f.active.map((c) => c.market));
  if (markets.size > 1) return true;
  const ids = new Set(f.active.map((c) => c.id));
  if (f.shared) {
    // The same answer from the shared lookups (a yes/no: order doesn't matter).
    const sh = f.shared;
    sh.branches ??= groupBy(
      Object.values(world.branches ?? {}).filter((b) => b.status === 'open'),
      (b) => b.companyId,
    );
    sh.subsidiaries ??= groupBy(
      Object.values(world.companies).filter((c) => c.status === 'active'),
      (c) => c.parentId,
    );
    for (const id of ids) {
      for (const b of sh.branches.get(id) ?? [])
        if (b.market !== world.companies[b.companyId]!.market) return true;
      for (const c of sh.subsidiaries.get(id) ?? []) if (!markets.has(c.market)) return true;
    }
    return false;
  }
  for (const b of Object.values(world.branches ?? {}))
    if (b.status === 'open' && ids.has(b.companyId)) {
      const home = world.companies[b.companyId]!.market;
      if (b.market !== home) return true;
    }
  // A subsidiary in another city (bought across markets).
  return Object.values(world.companies).some(
    (c) => c.status === 'active' && c.parentId && ids.has(c.parentId) && !markets.has(c.market),
  );
}

function hadOffer(world: World, p: Player): boolean {
  const mine = new Set(p.companyIds);
  return Object.values(world.deals).some(
    (d) => d.terms.kind === 'acquisition' && d.companyId !== null && mine.has(d.companyId),
  );
}

function exited(p: Player, f: Facts): boolean {
  return (
    p.milestones['founder.exit'] !== undefined ||
    f.companies.some((c) => c.status === 'acquired' && c.founderIds.includes(p.id))
  );
}

/** Founder Journey 5: an exit, a secondary sale or a listing. */
function cashedOut(p: Player, f: Facts): boolean {
  return (
    exited(p, f) ||
    p.milestones['founder.secondary'] !== undefined ||
    p.milestones['founder.ipo'] !== undefined
  );
}

function mentored(world: World, p: Player): boolean {
  return Object.values(world.mentorships ?? {}).some(
    (x) => x.mentorId === p.id && (x.status === 'active' || x.status === 'ended'),
  );
}

const go = {
  capital: { kind: 'app', app: 'capital' } as JourneyGo,
  /**
   * Player feedback (round 12): "Raise a fund" and "Invest in a startup"
   * opened the Invest app, which shows a founder their own cap table. The
   * allocator steps open the Capital app's Allocate tab, where a founder
   * becomes an investor first.
   */
  allocate: { kind: 'app', app: 'capital', section: 'allocate' } as JourneyGo,
};

function invested(world: World, p: Player): boolean {
  if (p.milestones['investor.first-check'] !== undefined) return true;
  const holders = new Set([p.id, ...(p.investor?.fundId ? [p.investor.fundId] : [])]);
  return Object.values(world.positions).some((x) => holders.has(x.investorId) && backing(world, x));
}

/**
 * Is a position backing a company (money in privately)? Play-test
 * (FEEDBACK_NOTE): shares bought on the stock market are not, so buying a
 * listed company's shares no longer ticks "Back 3 startups".
 */
const backing = (world: World, x: World['positions'][Id]) =>
  !feedbackOn(world) ||
  x.invested - (world.companies[x.companyId]?.ipo?.basis?.[x.investorId] ?? 0) > 0;

// ---------------------------------------------------------------- chapters

interface ChapterDef {
  id: string;
  title: string;
  story: string;
  /** Steps needed (default: every step not marked optional). */
  need?: number;
  steps: (world: World, p: Player, f: Facts) => JourneyStep[];
}

const step = (
  id: string,
  label: string,
  done: boolean,
  go: JourneyGo | null,
  extra: Partial<JourneyStep> = {},
): JourneyStep => ({ id, label, done, go, ...extra });

const count = (have: number, need: number) => ({ have: Math.min(have, need), need });

export const CHAPTERS: ChapterDef[] = [
  {
    id: 'hustle',
    title: 'The Hustle',
    story: 'Validate a problem and win your first customer.',
    steps: (world, _p, f) => {
      // Feedback note: the one count of real customers the stage tracker uses
      // (traction.ts), local businesses and contracts included, and customers
      // won count as talking to customers.
      const on = feedbackOn(world);
      const facts = on ? f.companies.map((c) => customerFacts(world, c)) : [];
      const customers = on
        ? f.companies.reduce(
            (a, c, i) => (c.status === 'active' ? Math.max(a, facts[i]!.total) : a),
            0,
          )
        : maxOver(f.active, totalCustomers);
      const discovered = on
        ? facts.some((x) => x.knows)
        : f.companies.some((c) => Object.values(c.product.discovery).some((v) => v > 0));
      // Founder Journey 6: a company started from a café idea counts its first
      // customer from the pipeline (the guided first sale), not the welcome one.
      const guided = f.main?.starterIdea !== undefined;
      // Only companies founded in feedback-note worlds carry a setup.
      const setting = f.companies.some((c) => !inSetup(c)) ? undefined : f.companies[0];
      const first = guided
        ? f.companies.some((c) => (c.salesAccounts?.length ?? 0) > 0) ||
          f.ms['founder.first-customer'] !== undefined ||
          facts.some((x) => x.earned > 0)
        : customers > 0 || f.ms['founder.first-customer'] !== undefined;
      const n = JOURNEY.hustle.customers;
      return [
        // Founder setup: a company is started once it is registered, funded and
        // has somewhere to work; until then this step leads back to the setup.
        step(
          'hustle.company',
          'Start your company',
          f.companies.length > 0 && !setting,
          { kind: 'tab', tab: 'company' },
          setting?.setup ? { progress: count(setupStepsDone(setting.setup), 5) } : {},
        ),
        step('hustle.discovery', 'Learn what customers need', discovered, {
          kind: 'place',
          place: 'market',
        }),
        // Founder Journey 2a: the sales pipeline is where a first customer is won.
        step('hustle.first-customer', 'Win your first paying customer', first, {
          kind: 'app',
          app: 'sales',
        }),
        step(
          'hustle.customers',
          `Reach ${n} paying customers`,
          customers >= n,
          { kind: 'place', place: 'market' },
          { progress: count(customers, n) },
        ),
      ];
    },
  },
  {
    id: 'team',
    title: 'The First Team',
    story: 'Stop doing everything yourself: bring people in.',
    steps: (world, _p, f) => {
      const hired =
        f.ms['founder.first-hire'] !== undefined ||
        f.companies.some((c) => c.staff.length > 0 || c.founderIds.length > 1);
      const customers = feedbackOn(world)
        ? maxOver(f.active, (c) => customerFacts(world, c).total)
        : maxOver(f.active, totalCustomers);
      const n = JOURNEY.team.customers;
      const rev = revenueProgress(world, f, JOURNEY.team.revenueUsd);
      const interviewed = f.companies.some((c) =>
        (c.hiring?.candidates ?? []).some((x) => x.interviews.length > 0),
      );
      const team = { kind: 'tab', tab: 'company', section: 'team' } as const;
      return [
        step('team.hire', 'Make your first hire or bring in a co-founder', hired, team),
        step(
          'team.interview',
          'Interview a candidate before you hire',
          interviewed || hired,
          team,
          {
            optional: true,
          },
        ),
        step(
          'team.customers',
          `Reach ${n} paying customers`,
          customers >= n,
          { kind: 'place', place: 'market' },
          { progress: count(customers, n) },
        ),
        step(
          'team.revenue',
          'Earn your first steady monthly revenue',
          !!rev && rev.have >= rev.need,
          { kind: 'tab', tab: 'company' },
          rev ? { progress: { ...rev, have: Math.min(rev.have, rev.need) } } : {},
        ),
      ];
    },
  },
  {
    id: 'fundraising',
    title: 'The Fundraising Game',
    story: 'Choose how to fund the company: bootstrap, borrow, win or raise.',
    steps: (world, p, f) => {
      const boot = p.journey?.bootstrap !== undefined;
      const sources = fundingSources(world, p);
      const funded = sources.length > 0;
      const months = JOURNEY.fundraising.runwayMonths;
      // Feedback note: putting your own money in is a funding choice but not a
      // pitch, and runway is measured on what next month will really cost
      // (rent and payroll included) for companies past their setup.
      const on = feedbackOn(world);
      const outside = on ? sources.some((s) => s !== 'founder') : funded;
      const open = on ? f.active.filter((c) => !inSetup(c)) : f.active;
      const runway = Math.max(
        0,
        ...open.map((c) => (on ? forwardRunway(world, c) : companyRunway(world, c))),
      );
      const safe =
        f.ms['founder.profitable'] !== undefined || (open.length > 0 && runway >= months);
      return [
        step(
          'fundraising.pitch',
          'Pitch an investor, an accelerator, a grant or a competition',
          boot || outside || hasPitched(world, p),
          { kind: 'place', place: 'investors' },
        ),
        step('fundraising.funding', 'Get funded, or choose to bootstrap', boot || funded, {
          kind: 'place',
          place: 'investors',
        }),
        step(
          'fundraising.runway',
          `Have ${months}+ months of runway, or turn a profit`,
          safe,
          { kind: 'tab', tab: 'money' },
          open.length && Number.isFinite(runway)
            ? { progress: count(Math.floor(runway), months) }
            : {},
        ),
      ];
    },
  },
  {
    id: 'growth',
    title: 'The Growth Trap',
    story: 'Scale up without letting burn and churn sink you.',
    steps: (world, _p, f) => {
      const rev = revenueProgress(world, f, JOURNEY.growth.revenueUsd);
      const staff = maxOver(f.active, (c) => c.staff.length);
      const n = JOURNEY.growth.staff;
      const profitable =
        f.ms['founder.profitable'] !== undefined ||
        f.active.some((c) => (lastPnl(c)?.net ?? 0) > 0 && revenueOf(c) > 0);
      return [
        step(
          'growth.revenue',
          'Grow monthly revenue',
          !!rev && rev.have >= rev.need,
          { kind: 'tab', tab: 'company' },
          rev ? { progress: { ...rev, have: Math.min(rev.have, rev.need) } } : {},
        ),
        step(
          'growth.team',
          `Build a team of ${n}`,
          staff >= n,
          { kind: 'place', place: 'hub' },
          { progress: count(staff, n) },
        ),
        step('growth.profit', 'Have a profitable month', profitable, {
          kind: 'tab',
          tab: 'company',
        }),
      ];
    },
  },
  {
    id: 'empire',
    title: 'The Empire',
    story: 'Compete and expand: new cities, acquisitions, a real board.',
    need: JOURNEY.empire.need,
    steps: (world, _p, f) => {
      const seriesA =
        f.ms['founder.series-a'] !== undefined ||
        f.companies.some(
          (c) => c.lastRound !== null && STAGES.indexOf(c.lastRound) >= STAGES.indexOf('series-a'),
        );
      return [
        step(
          'empire.city',
          'Open in a second city',
          secondCity(world, f),
          { kind: 'tab', tab: 'company' },
          { optional: true },
        ),
        step(
          'empire.acquire',
          'Buy another company',
          f.ms['founder.first-acquisition'] !== undefined,
          { kind: 'place', place: 'bank' },
          { optional: true },
        ),
        step(
          'empire.series-a',
          'Raise a Series A',
          seriesA,
          { kind: 'place', place: 'investors' },
          { optional: true },
        ),
        step(
          'empire.board',
          'Have an investor on your board',
          f.companies.some((c) => c.board.length > 0),
          { kind: 'tab', tab: 'company' },
          { optional: true },
        ),
      ];
    },
  },
  {
    id: 'exit',
    title: 'The Exit',
    story: 'Turn what you built into money in your pocket.',
    steps: (world, p, f) => {
      const value = f.main ? usdIn(world, f.main, JOURNEY.exit.valuationUsd) : 0;
      const post = f.main ? f.main.capTable.lastPostMoney : 0;
      return [
        step(
          'exit.valuation',
          'Reach a valuation worth selling',
          f.companies.some(
            (c) => c.capTable.lastPostMoney >= usdIn(world, c, JOURNEY.exit.valuationUsd),
          ),
          { kind: 'place', place: 'investors' },
          {
            optional: true,
            ...(f.main
              ? {
                  progress: {
                    have: Math.min(post, value),
                    need: value,
                    currency: currencyOf(world, f.main),
                  },
                }
              : {}),
          },
        ),
        step(
          'exit.offer',
          'Get an offer for your company',
          hadOffer(world, p),
          { kind: 'tab', tab: 'money' },
          { optional: true },
        ),
        // Founder Journey 5: a secondary sale or a listing also turns value into money.
        step(
          'exit.secondary',
          'Sell some of your shares in a secondary',
          p.milestones['founder.secondary'] !== undefined,
          { kind: 'app', app: 'capital' },
          { optional: true },
        ),
        step(
          'exit.ipo',
          'Get ready for the stock market, or list',
          f.companies.some((c) => !!c.ipo),
          { kind: 'app', app: 'capital' },
          { optional: true },
        ),
        step(
          'exit.sell',
          'Sell your company',
          exited(p, f),
          { kind: 'tab', tab: 'money' },
          { optional: true },
        ),
        step(
          'exit.cash',
          'Turn your shares into cash: a sale, a secondary or an IPO',
          cashedOut(p, f),
          {
            kind: 'app',
            app: 'capital',
          },
        ),
      ];
    },
  },
  {
    id: 'allocator',
    title: 'The Capital Allocator',
    story: 'Back the next founders: invest, mentor, build a legacy.',
    steps: (world, p) => [
      step(
        'allocator.investor',
        'Become an investor',
        p.role === 'investor' || !!p.investor,
        go.allocate,
        { optional: true },
      ),
      step(
        'allocator.invest',
        'Invest in a startup',
        invested(world, p),
        p.role === 'investor' ? { kind: 'tab', tab: 'deals' } : go.allocate,
        { optional: true },
      ),
      step(
        'allocator.fund',
        'Raise a fund',
        p.milestones['investor.fund-1'] !== undefined,
        p.role === 'investor' ? { kind: 'tab', tab: 'portfolio' } : go.allocate,
        { optional: true },
      ),
      // Founder Journey 5: the other ways to put money and experience to work.
      step('allocator.mentor', 'Mentor a startup', mentored(world, p), go.allocate, {
        optional: true,
      }),
      step(
        'allocator.give',
        'Give to a cause',
        (p.allocator?.pledges?.length ?? 0) > 0,
        go.allocate,
        { optional: true },
      ),
      step(
        'allocator.career',
        'Take a senior role at a DFI or a bank',
        !!p.allocator?.career ||
          p.milestones['allocator.career-dfi'] !== undefined ||
          p.milestones['allocator.career-bank'] !== undefined,
        go.capital,
        { optional: true },
      ),
      step(
        'allocator.serial',
        'Start a new company as a serial founder',
        p.allocator?.serial !== undefined,
        go.capital,
        { optional: true },
      ),
      step(
        'allocator.path',
        'Choose your path: invest, mentor, give, lead an institution or found again',
        invested(world, p) ||
          mentored(world, p) ||
          (p.allocator?.pledges?.length ?? 0) > 0 ||
          p.milestones['allocator.career-dfi'] !== undefined ||
          p.milestones['allocator.career-bank'] !== undefined ||
          p.allocator?.serial !== undefined,
        go.capital,
      ),
    ],
  },
];

// ---------------------------------------------------------------- the investor journey

/** Companies backed with your own money, and from funds you manage. */
function backed(world: World, p: Player): { personal: number; fund: number } {
  const funds = new Set(
    Object.values(world.funds)
      .filter((f) => f.managerId === p.id)
      .map((f) => f.id),
  );
  if (p.investor?.fundId) funds.add(p.investor.fundId);
  const mine = new Set<Id>();
  const viaFund = new Set<Id>();
  for (const x of Object.values(world.positions)) {
    if (!backing(world, x)) continue;
    if (x.investorId === p.id) mine.add(x.companyId);
    else if (funds.has(x.investorId)) viaFund.add(x.companyId);
  }
  return { personal: mine.size, fund: viaFund.size };
}

function ownsListedShares(world: World, p: Player): boolean {
  return (
    p.milestones['investor.public-shares'] !== undefined ||
    Object.values(world.companies).some(
      (c) => c.ipo?.status === 'listed' && (c.capTable.holdings[p.id]?.shares ?? 0) > 0,
    )
  );
}

const portfolio = { kind: 'tab', tab: 'portfolio' } as JourneyGo;
const deals = { kind: 'tab', tab: 'deals' } as JourneyGo;
const invest = { kind: 'app', app: 'invest' } as JourneyGo;
const events = { kind: 'app', app: 'events' } as JourneyGo;
const ms = (p: Player, id: string) => p.milestones[id] !== undefined;

const INVESTOR_JOURNEY = {
  angel: { deals: 3 },
  /** Deal-flow note: strategy lessons from other investors before Fund I. */
  learn: { lessons: 3 },
} as const;

/** The investor's chapters: what's already in the game first, the investor career after. */
export const INVESTOR_CHAPTERS: ChapterDef[] = [
  {
    id: 'first-cheque',
    title: 'The First Cheque',
    story: 'Find a startup you believe in and back it.',
    steps: (world, p) => {
      const b = backed(world, p);
      return [
        step('first-cheque.invest', 'Invest in a startup', invested(world, p), invest),
        step(
          'first-cheque.portfolio',
          `Back ${INVESTOR_JOURNEY.angel.deals} startups`,
          b.personal + b.fund >= INVESTOR_JOURNEY.angel.deals,
          deals,
          { progress: count(b.personal + b.fund, INVESTOR_JOURNEY.angel.deals) },
        ),
        // Deal-flow note: events are where a new investor meets founders (optional tip).
        ...(dealflowOn(world)
          ? [
              step(
                'first-cheque.events',
                'Meet founders at a tech event or demo day',
                Object.values(p.pipeline ?? {}).some((e) => e.source === 'event'),
                events,
                { optional: true },
              ),
            ]
          : []),
      ];
    },
  },
  {
    id: 'track-record',
    title: 'The Track Record',
    story: 'Help your companies grow and widen what you own.',
    need: 1,
    steps: (world, p) => [
      step(
        'track-record.follow-on',
        'Back a company again',
        ms(p, 'investor.first-follow-on'),
        deals,
        {
          optional: true,
        },
      ),
      step('track-record.board', 'Take a board seat', ms(p, 'investor.first-board-seat'), deals, {
        optional: true,
      }),
      step('track-record.mentor', 'Mentor a startup', mentored(world, p), go.capital, {
        optional: true,
      }),
      step(
        'track-record.shares',
        'Buy shares on the stock market',
        ownsListedShares(world, p),
        go.capital,
        {
          optional: true,
        },
      ),
    ],
  },
  {
    id: 'fund',
    title: 'Fund I',
    story: 'Invest other people’s money: fees and carry, and investors who expect returns.',
    steps: (world, p) => [
      step(
        'fund.raise',
        'Raise Fund I',
        ms(p, 'investor.fund-1') || !!p.investor?.fundId,
        portfolio,
      ),
      step('fund.invest', 'Invest from your fund', backed(world, p).fund > 0, deals),
      step('fund.exit', 'Return money to your investors', ms(p, 'investor.first-exit'), portfolio, {
        optional: true,
      }),
      // Deal-flow note: learn how other investors build a fund before pitching LPs (optional tip).
      ...(dealflowOn(world)
        ? [
            step(
              'fund.learn',
              `Talk strategy with ${INVESTOR_JOURNEY.learn.lessons} investors`,
              (p.dealflow?.lessons.length ?? 0) >= INVESTOR_JOURNEY.learn.lessons,
              events,
              {
                optional: true,
                progress: count(p.dealflow?.lessons.length ?? 0, INVESTOR_JOURNEY.learn.lessons),
              },
            ),
          ]
        : []),
    ],
  },
  {
    id: 'firm',
    title: 'The Firm',
    story: 'Lead syndicates, back other managers and build a firm that outlasts you.',
    need: 1,
    steps: (_world, p) => [
      step('firm.syndicate', 'Lead a syndicate', ms(p, 'investor.first-syndicate'), portfolio, {
        optional: true,
      }),
      step('firm.lp', 'Back another fund as an LP', ms(p, 'investor.first-lp'), portfolio, {
        optional: true,
      }),
      step('firm.found', 'Found a firm', ms(p, 'investor.firm'), portfolio, { optional: true }),
      step('firm.fund-2', 'Raise Fund II', ms(p, 'investor.fund-2'), portfolio, { optional: true }),
    ],
  },
  {
    id: 'legacy',
    title: 'The Legacy',
    story: 'Put your money and experience to work beyond your own returns.',
    need: 1,
    steps: (_world, p) => [
      step('legacy.give', 'Give to a cause', (p.allocator?.pledges?.length ?? 0) > 0, go.capital, {
        optional: true,
      }),
      step(
        'legacy.role',
        'Take a senior role at a DFI, a bank or a sovereign fund',
        !!p.allocator?.career,
        go.capital,
        { optional: true },
      ),
      step('legacy.accelerator', 'Start an accelerator', ms(p, 'investor.accelerator'), portfolio, {
        optional: true,
      }),
    ],
  },
];

// ---------------------------------------------------------------- the banker journey

const bankTab = { kind: 'tab', tab: 'bank' } as JourneyGo;

const BANKER_JOURNEY = {
  open: { customers: 100 },
  loans: { bookCol: 10 },
  trusted: { stars: 3.5, customers: BANKERS.sizeCustomers },
  group: { capitalTimes: 3 },
} as const;

/** The bank a banker's journey talks about (the current one, else their latest licensed one). */
function journeyBank(world: World, p: Player) {
  return (
    currentBank(world, p) ??
    Object.values(world.banks)
      .filter((b) => b.ownerId === p.id && b.licensedMonth !== null)
      .sort((a, b) => b.appliedMonth - a.appliedMonth || (a.id < b.id ? 1 : -1))[0]
  );
}

/** The banker's chapters (bankers note). */
export const BANKER_CHAPTERS: ChapterDef[] = [
  {
    id: 'licence',
    title: 'The Licence',
    story: 'Raise the capital, convince the regulator and get your banking licence.',
    steps: (world, p) => {
      const b = journeyBank(world, p);
      const licensed = !!b && b.licensedMonth !== null;
      const missing = b ? licenceMissing(b) : [];
      const applying = !!b && b.status !== 'forming';
      return [
        step('licence.found', 'Choose your bank’s name and licence', !!b, bankTab),
        step('licence.sign', 'Negotiate with shareholders and sign', applying, bankTab),
        step(
          'licence.interview',
          'Pass the fit-and-proper interview at the Central Bank',
          licensed || (applying && !missing.includes('interview')),
          { kind: 'place', place: `civic:${placeId(p.market, 'central-bank')}` },
        ),
        step(
          'licence.plan',
          'File your business plan',
          licensed || (applying && !missing.includes('plan')),
          bankTab,
        ),
        step(
          'licence.team',
          'Hire your key people',
          licensed || (applying && !missing.some((x) => x.startsWith('hire.'))),
          bankTab,
        ),
        step(
          'licence.setup',
          'Choose a core banking system and lease a branch',
          licensed || (applying && !missing.includes('system') && !missing.includes('branch')),
          bankTab,
        ),
        step('licence.granted', 'Get your licence', licensed, bankTab),
      ];
    },
  },
  {
    id: 'open',
    title: 'Open for Business',
    story: 'Win depositors and price your bank.',
    steps: (world, p) => {
      const b = journeyBank(world, p);
      const f = b && b.licensedMonth !== null ? bankFigures(world, b) : null;
      return [
        step('open.pricing', 'Set your pricing', ms(p, 'banker.pricing'), bankTab),
        step(
          'open.customers',
          `Win ${BANKER_JOURNEY.open.customers} customers`,
          (f?.customers ?? 0) >= BANKER_JOURNEY.open.customers,
          bankTab,
          { progress: count(f?.customers ?? 0, BANKER_JOURNEY.open.customers) },
        ),
      ];
    },
  },
  {
    id: 'loans',
    title: 'First Loans',
    story: 'Lend carefully and turn a profit.',
    steps: (world, p) => {
      const b = journeyBank(world, p);
      const f = b && b.licensedMonth !== null ? bankFigures(world, b) : null;
      const book = b
        ? Math.round(col(getMarket(world, b.market)) * BANKER_JOURNEY.loans.bookCol)
        : 0;
      const currency = b ? getMarket(world, b.market).data.currency : undefined;
      return [
        step('loans.first', 'Make your first loans', (f?.loans ?? 0) > 0, bankTab),
        step(
          'loans.profit',
          'Have a profitable month',
          !!b && b.licensedMonth !== null && b.lastMonth.net > 0,
          bankTab,
        ),
        step('loans.book', 'Grow the loan book', (f?.loans ?? 0) >= book && book > 0, bankTab, {
          progress: {
            have: Math.min(f?.loans ?? 0, book),
            need: book,
            ...(currency ? { currency } : {}),
          },
        }),
      ];
    },
  },
  {
    id: 'trusted',
    title: 'A Trusted Bank',
    story: 'Earn the trust of customers and the regulator.',
    steps: (world, p) => {
      const b = journeyBank(world, p);
      const f = b && b.licensedMonth !== null ? bankFigures(world, b) : null;
      return [
        step(
          'trusted.stars',
          `Reach a ${BANKER_JOURNEY.trusted.stars}★ rating`,
          !!b && b.licensedMonth !== null && b.stars.value >= BANKER_JOURNEY.trusted.stars,
          bankTab,
        ),
        step(
          'trusted.customers',
          `Serve ${BANKER_JOURNEY.trusted.customers} customers`,
          ms(p, 'banker.1000-customers') || (f?.customers ?? 0) >= BANKER_JOURNEY.trusted.customers,
          bankTab,
          { progress: count(f?.customers ?? 0, BANKER_JOURNEY.trusted.customers) },
        ),
        step(
          'trusted.dividend',
          'Pay your shareholders a dividend',
          ms(p, 'banker.first-dividend'),
          bankTab,
        ),
        step(
          'trusted.conditions',
          'Run the bank with no licence conditions',
          !!b && b.licensedMonth !== null && !b.conditions,
          bankTab,
          { optional: true },
        ),
      ];
    },
  },
  {
    id: 'group',
    title: 'Banking Group',
    story: 'Build a bank that matters: capital, reputation and a voice in the city.',
    need: 1,
    steps: (world, p) => {
      const b = journeyBank(world, p);
      const f = b && b.licensedMonth !== null ? bankFigures(world, b) : null;
      const m = getMarket(world, p.market);
      const need = b
        ? Math.round(
            col(getMarket(world, b.market)) *
              BANK_TYPES[b.type].minCapitalCol *
              BANKER_JOURNEY.group.capitalTimes,
          )
        : 0;
      return [
        step(
          'group.capital',
          `Grow capital to ${BANKER_JOURNEY.group.capitalTimes}× the minimum`,
          !!f && need > 0 && f.equity >= need,
          bankTab,
          { optional: true },
        ),
        step('group.five-star', 'Earn a five-star rating', ms(p, 'banker.five-star'), bankTab, {
          optional: true,
        }),
        step(
          'group.governor',
          'Become central bank governor',
          m.governor?.playerId === p.id,
          bankTab,
          { optional: true },
        ),
      ];
    },
  },
];

/** Which chapters this player follows, and how a completed one is recorded. */
function journeyOf(world: World, p: Player) {
  if (hasInvestorJourney(world, p))
    return {
      kind: 'investor' as const,
      defs: INVESTOR_CHAPTERS,
      milestone: investorChapterMilestone,
    };
  if (hasBankerJourney(world, p))
    return { kind: 'banker' as const, defs: BANKER_CHAPTERS, milestone: bankerChapterMilestone };
  return { kind: 'founder' as const, defs: CHAPTERS, milestone: chapterMilestone };
}

/** A chapter's steps are all there (or, with `need`, enough of them). */
function complete(def: ChapterDef, steps: JourneyStep[]): boolean {
  if (def.need !== undefined) return steps.filter((s) => s.done).length >= def.need;
  return steps.filter((s) => !s.optional).every((s) => s.done);
}

/** The seven chapters for this player right now (without the stored prompts). */
export function deriveChapters(world: World, p: Player, shared?: SharedFacts): JourneyChapter[] {
  const f = factsOf(world, p, shared);
  const { defs, milestone } = journeyOf(world, p);
  // Feedback note: chapters complete in order. A later chapter's steps still
  // tick as they happen, but it is done (and recorded) only once every chapter
  // before it is, so "Chapter 3 complete" never arrives while you're on Chapter 1.
  const inOrder = feedbackOn(world);
  let before = true;
  const chapters = defs.map((def, i): JourneyChapter => {
    const n = i + 1;
    const recorded = p.milestones[milestone(n)];
    let steps = def.steps(world, p, f);
    const finished = recorded !== undefined || ((!inOrder || before) && complete(def, steps));
    before &&= finished;
    // Once a chapter is recorded, its needed steps stay ticked (revenue can dip).
    if (recorded !== undefined && def.need === undefined)
      steps = steps.map((s) => (s.optional || s.done ? s : { ...s, done: true }));
    return {
      n,
      id: def.id,
      title: def.title,
      story: def.story,
      status: finished ? 'done' : 'upcoming',
      doneMonth: recorded ?? null,
      need: def.need ?? steps.filter((s) => !s.optional).length,
      steps,
    };
  });
  const cur = chapters.find((c) => c.status !== 'done');
  if (cur) cur.status = 'current';
  return chapters;
}

export function journeyView(world: World, p: Player): JourneyView | null {
  if (!hasAnyJourney(world, p)) return null;
  const chapters = deriveChapters(world, p);
  const cur = chapters.find((c) => c.status === 'current');
  const main = chapters
    .filter((c) => c.status !== 'done')
    .flatMap((c) =>
      // Needed steps first, then the optional ones.
      [...c.steps.filter((s) => !s.optional), ...c.steps.filter((s) => s.optional)]
        .filter((s) => !s.done)
        .map((s) => ({ ...s, chapter: c.n })),
    );
  return {
    kind: journeyOf(world, p).kind,
    current: cur?.n ?? chapters.length + 1,
    chapters,
    main,
    pinned: { ...(p.journey?.pinned ?? {}) },
    dismissed: { ...(p.journey?.dismissed ?? {}) },
    bootstrap: p.journey?.bootstrap ?? null,
  };
}

/**
 * The prompt to show for one kind: the pinned one while it's still a
 * candidate, else the first candidate not dismissed. Shared by the client.
 */
export function pickObjective<T extends { id: string }>(
  candidates: readonly T[],
  pinned: string | undefined,
  dismissed: readonly string[] | undefined,
): T | null {
  if (pinned) {
    const p = candidates.find((c) => c.id === pinned);
    if (p) return p;
  }
  const gone = new Set(dismissed ?? []);
  return candidates.find((c) => !gone.has(c.id)) ?? null;
}

// ---------------------------------------------------------------- state

/** Pin a prompt (`id` missing: unpin that kind). */
export function pinObjective(p: Player, kind: ObjectiveKind, id: string | undefined) {
  const j = (p.journey ??= {});
  const pinned = (j.pinned ??= {});
  if (id === undefined) delete pinned[kind];
  else {
    pinned[kind] = id;
    // Pinning something brings it back if it was dismissed.
    const list = j.dismissed?.[kind];
    if (list) j.dismissed![kind] = list.filter((x) => x !== id);
  }
  return { pinned: pinned[kind] ?? null };
}

/** Dismiss a prompt: the next candidate takes its place. `undo` brings it back. */
export function dismissObjective(p: Player, kind: ObjectiveKind, id: string, undo = false) {
  const j = (p.journey ??= {});
  const dismissed = (j.dismissed ??= {});
  const list = (dismissed[kind] ?? []).filter((x) => x !== id);
  if (!undo) {
    list.push(id);
    if (j.pinned?.[kind] === id) delete j.pinned[kind];
  }
  dismissed[kind] = list.slice(-JOURNEY.maxDismissed);
  return { dismissed: dismissed[kind].length };
}

/** Choose (or stop choosing) to bootstrap: it counts as a funding choice in chapter 3. */
export function chooseBootstrap(p: Player, on: boolean, month: number) {
  const j = (p.journey ??= {});
  if (on) j.bootstrap ??= month;
  else delete j.bootstrap;
  return { bootstrap: j.bootstrap ?? null };
}

/**
 * Record chapters just completed as `founder.chapter-N` milestones, with one
 * inbox note each. Called after every command (for the player who issued it)
 * and after a settlement (for every founder). Takes no world id, no dice and
 * no money, so it can't change how any other command plays out.
 */
export function recordChapters(world: World, p: Player, shared?: SharedFacts): number[] {
  if (!hasAnyJourney(world, p)) return [];
  const month = getMarket(world, p.market).month;
  const { kind, milestone } = journeyOf(world, p);
  const chapters = deriveChapters(world, p, shared);
  const fresh = chapters.filter(
    (c) => c.status === 'done' && p.milestones[milestone(c.n)] === undefined,
  );
  if (!fresh.length) return [];
  const list = (world.inbox[p.id] ??= []);
  for (const c of fresh) {
    p.milestones[milestone(c.n)] = month;
    const next = chapters.find((x) => x.status !== 'done');
    list.unshift({
      // A fixed id per chapter: the world's id counter is left alone.
      id: (kind === 'investor'
        ? `in_ijourney_${c.n}`
        : kind === 'banker'
          ? `in_bjourney_${c.n}`
          : `in_journey_${c.n}`) as Id,
      month,
      kind: 'milestone',
      text: next
        ? `Chapter ${c.n} complete: ${c.title}. Next: ${next.title}.`
        : `Chapter ${c.n} complete: ${c.title}. Every chapter of your journey is done.`,
      read: false,
    });
  }
  if (list.length > INBOX_LIMIT) list.length = INBOX_LIMIT;
  return fresh.map((c) => c.n);
}

/** After a settlement: every human founder in that market (or with a company there). */
export function recordChaptersAfterSettle(world: World, market: string) {
  const shared: SharedFacts = {};
  for (const p of Object.values(world.players)) {
    if (!hasAnyJourney(world, p)) continue;
    const here =
      p.market === market || p.companyIds.some((id) => world.companies[id]?.market === market);
    if (here) recordChapters(world, p, shared);
  }
}
