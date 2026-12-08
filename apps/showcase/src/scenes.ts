/**
 * Scenes: the moments a post is made of, each played through the game's own
 * screens the way a player would. A scene films (or, for a photo carousel,
 * takes stills of) one experience, and reports what happened so the caption
 * can tell it truthfully.
 *
 * Scenes are written defensively: the world is live, so a screen can differ
 * from day to day (a life event pops up, a place is closed). Anything a scene
 * can't find, it says so by throwing, and the post falls back to another one.
 */
import type { Locator, Page } from '@playwright/test';
import type { Persona, Role } from './personas.js';
import type { Story } from './story.js';

export type Ride = 'Walk' | 'Cycle' | 'Muni' | 'Bus' | 'Taxi';

export interface SceneContext {
  st: Story;
  page: Page;
  persona: Persona;
  /** How the character gets about today (from their money and energy). */
  ride: Ride;
  /** Life events that came up on camera, and what the character chose. */
  events: Facts[];
}

/** What a scene saw, for the caption. */
export type Facts = Record<string, string>;

export interface Scene {
  id: string;
  /** The experience it shows (for the rotation: every one gets its turn). */
  experience: string;
  roles: readonly Role[];
  run(ctx: SceneContext): Promise<Facts>;
}

const nav = (page: Page) => page.getByRole('navigation', { name: 'Main' });
const button = (page: Page | Locator, name: RegExp) => page.getByRole('button', { name });
/**
 * The map's place list: "Where to?" in a player's first session, "Places"
 * once the side buttons shrink to icons.
 */
const placesButton = (page: Page) => button(page, /Where to\?|^Places$/).filter({ visible: true });

const text = async (l: Locator) =>
  ((await l.innerText().catch(() => '')) || '').replace(/\s+/g, ' ').trim();

/**
 * A life event waiting for an answer ("Food poisoning", "A street festival"):
 * shown and answered on camera (the first choice, or the one named), or, with
 * `film: false`, put off without fuss so it doesn't block another scene.
 */
export async function lifeEvent(ctx: SceneContext, opts: { film?: boolean; choose?: RegExp } = {}) {
  const { st, page } = ctx;
  const later = button(page, /^Decide later/).first();
  if (!(await later.count())) return null;
  const sheet = page.getByRole('dialog').filter({ has: later }).last();
  const title = await text(sheet.getByRole('heading').first());
  if (opts.film === false) {
    await later.click();
    await st.hold(300);
    return { event: title, choice: 'later' };
  }
  await st.hold(1600);
  await st.still('event');
  const choices = sheet
    .getByRole('button')
    .filter({ hasText: /\w/ })
    .filter({ hasNotText: /Decide later|^Back$|^Close$/ });
  const pick = opts.choose ? choices.filter({ hasText: opts.choose }).first() : choices.first();
  // The choice's name is its first line ("Go along", then the details).
  const choice = ((await pick.innerText().catch(() => '')) || '').split('\n')[0]?.trim() ?? '';
  await st.tap(pick, { lookMs: 600 });
  // What it did (energy, happiness, money): a frame worth keeping, then away.
  await st.hold(1800);
  await st.still('event-result');
  await st.lift();
  await closeSheets(ctx);
  ctx.events.push({ event: title, choice });
  return { event: title, choice };
}

/** Clear anything in the way (life events, open sheets) before a scene, off the record. */
export async function clearWay(ctx: SceneContext) {
  for (let i = 0; i < 3; i++) if (!(await lifeEvent(ctx, { film: false }))) break;
}

/** Close whatever is open over the map (a sky view, a place's sheet), off the record. */
async function closeSheets(ctx: SceneContext) {
  const { st, page } = ctx;
  for (let i = 0; i < 3; i++) {
    const close = page
      .getByRole('button', {
        name: /^(✕|×|Close|Close panorama|Back to the map|Back|Done for today)$/,
      })
      .filter({ visible: true })
      .last();
    if (!(await close.count())) return;
    await close.click({ force: true }).catch(() => undefined);
    await st.hold(400);
  }
}

/** From home, step out onto the city map. */
async function goOut(ctx: SceneContext) {
  const { st, page } = ctx;
  const where = placesButton(page);
  const out = button(page, /Go out/).filter({ visible: true });
  // On the map already: its place list is there and there's no way out to go.
  if ((await where.count()) && !(await out.count())) return;
  if (await out.count()) await st.tap(out, { lookMs: 200 });
  else await st.tap(button(nav(page), /^City/), { lookMs: 200 });
  // Stepping out is when city life finds you: if an event comes up while
  // the map opens, it's answered on camera.
  for (let t = 0; t < 20_000; t += 250) {
    if (await button(page, /^Decide later/).count()) await lifeEvent(ctx);
    else if ((await where.count()) && t >= 1_500) break;
    await st.hold(250);
  }
  await st.until(where, 5_000);
  await st.lift();
}

/**
 * Go somewhere through the map's place list: look through each category in
 * turn for a place whose name suits (`prefer`, never `avoid`), then the ride
 * choice (the character's usual way about, or the first that's offered).
 * Returns the place's name and how they went.
 */
async function rideTo(
  ctx: SceneContext,
  categories: RegExp[],
  prefer: RegExp,
  avoid = /^$/,
): Promise<Facts> {
  const { st, page } = ctx;
  await goOut(ctx);
  await st.tap(placesButton(page), { lookMs: 300 });
  await st.hold(500);
  let target: Locator | null = null;
  let label = '';
  for (const category of categories) {
    const chip = button(page, new RegExp(`^${category.source}$`))
      .filter({ visible: true })
      .first();
    if (!(await chip.count())) continue;
    await chip.click({ force: true });
    await st.hold(300);
    const rows = page.getByRole('button').filter({ hasText: category }).filter({ visible: true });
    for (let i = 0; i < (await rows.count()); i++) {
      const name = await text(rows.nth(i));
      if (prefer.test(name) && !avoid.test(name)) {
        target = rows.nth(i);
        label = name.replace(category, '').trim();
        break;
      }
    }
    if (target) break;
  }
  if (!target) throw new Error(`No place like ${prefer} to go to.`);
  await st.tap(target, { lookMs: 500 });
  // The ride choice: the character's way, else the first that's offered.
  const modes = page.locator('[data-mode]').filter({ visible: true });
  await st.until(modes.first(), 20_000);
  await st.hold(900);
  const want = page.locator(`[data-mode="${ctx.ride.toLowerCase()}"]`).filter({ visible: true });
  const mode = (await want.count()) ? want.first() : modes.first();
  const modeText = await text(mode);
  const how = modeText.split(' ')[0] ?? ctx.ride;
  const cost =
    modeText.match(/(Free|[$€£₦]\s?[\d,.]+|[\d,.]+\s?(AED|KSh|GH₵|RWF|ZAR|EGP|SLE))/)?.[0] ?? '';
  await st.tap(mode);
  await st.hold(2600);
  await st.still('ride');
  const skip = button(page, /^Skip/).filter({ visible: true });
  if (await skip.count()) await st.tap(skip, { lookMs: 200 });
  await st.lift();
  return { place: label, ride: how, rideCost: cost };
}

/** Leaving home onto the 3D city: a slow zoom, a turn round the skyline and a drift. */
export const cityIntro: Scene = {
  id: 'city',
  experience: 'the city map',
  roles: ['founder', 'investor', 'banker'],
  async run(ctx) {
    const { st } = ctx;
    await st.hold(1300);
    await st.still('home');
    await goOut(ctx);
    await st.hold(600);
    await st.zoom({ x: 200, y: 300 }, -500, 1600);
    await st.drag({ x: 120, y: 400 }, { x: 300, y: 400 }, 2300, { turn: true });
    await st.still('city');
    await st.drag({ x: 200, y: 420 }, { x: 130, y: 340 }, 1500);
    await st.hold(500);
    return { city: ctx.persona.city };
  },
};

/** A night out: across town to a bar or club, the room, and a drink or a show. */
export const nightOut: Scene = {
  id: 'night-out',
  experience: 'a night out',
  roles: ['founder', 'investor', 'banker'],
  async run(ctx) {
    const { st, page } = ctx;
    const facts = await rideTo(
      ctx,
      [/Food and drink/, /Hospitality/],
      /Lounge|Social|Club|Bar\b|Pub\b|Jazz|Rooftop|Speakeasy|Tavern|Cocktail/i,
      /Hotel|Guesthouse|Lodge|Inn\b|Hostel|Suites|Pods|Hall/i,
    );
    // The venue's own list of things to do there.
    const panel = page.getByRole('group', { name: 'What you can do here' });
    await st.until(panel, 20_000);
    await st.hold(2200);
    await st.still('venue');
    // Something to do there: a drink, else the first thing on its list.
    const items = panel.getByRole('button');
    const drink = items.filter({ hasText: /drink|cocktail|mocktail|juice|shisha|DJ|live|show/i });
    const item = (await drink.count()) ? drink.first() : items.first();
    let bought = '';
    if (await item.count()) {
      const lines = ((await item.innerText().catch(() => '')) || '')
        .split('\n')
        .map((l) => l.trim());
      bought = lines.find((l) => /[A-Za-z]{3}/.test(l)) ?? '';
      await st.tap(item, { lookMs: 900 });
      // The moment plays out in the room (a drink, the DJ, the show).
      await st.hold(3000);
      await st.still('fun');
    }
    await st.lift();
    await closeSheets(ctx);
    return { ...facts, bought };
  },
};

/** Up a landmark at sunset: the skyline turns, and a famous sight is picked out. */
export const skyView: Scene = {
  id: 'sky-view',
  experience: 'a sky view',
  roles: ['founder', 'investor', 'banker'],
  async run(ctx) {
    const { st, page } = ctx;
    await goOut(ctx);
    // Sky views: on the map's side buttons, or behind More once they shrink.
    const sky = button(page, /Sky views/).filter({ visible: true });
    if (!(await sky.count())) {
      await st.tap(page.locator('[data-hud-rail]:visible [data-hud-more]'), { lookMs: 200 });
      await st.hold(500);
    }
    await st.tap(button(page, /Sky views/), { lookMs: 300 });
    await st.hold(600);
    const views = page
      .getByRole('button')
      .filter({ hasText: /^[🏙🚋🎡🗼🌉🏔⛰🕌🏛🌆🗽🎢]/u })
      .filter({ visible: true });
    const pick = (await views.count()) > 1 ? views.nth(1) : views.first();
    if (!(await pick.count())) throw new Error('No sky view here.');
    const view = (await text(pick)).replace(/^\W+/u, '');
    await st.tap(pick, { lookMs: 500 });
    const skip = button(page, /Skip to the view/).filter({ visible: true });
    await st.until(skip, 20_000);
    // Golden hour, whatever the time in the game.
    const when = page.locator('select').filter({ hasText: 'Sunset' }).first();
    if (await when.count()) await when.selectOption({ label: 'Sunset' }).catch(() => undefined);
    await st.hold(2600);
    if (await skip.count()) await st.tap(skip, { lookMs: 200 });
    await st.lift();
    await st.hold(800);
    await st.drag({ x: 300, y: 230 }, { x: 90, y: 230 }, 3000);
    await st.still('view');
    const sights = page
      .locator('button')
      .filter({ visible: true })
      .filter({
        hasText:
          /\b(Bridge|Tower|Park|Burj|Palm|Pyramid|Wharf|Eye|Museum|Mosque|Marina|Creek|Hill|Mountain|Lake|Market)\b/,
      });
    let sight = '';
    if (await sights.count()) {
      sight = await text(sights.first());
      await st.tap(sights.first(), { lookMs: 400 });
      await st.hold(2200);
      await st.still('sight');
    }
    await closeSheets(ctx);
    return { view, sight };
  },
};

/** The founder's first customer interview at the market: a question in each round, the score. */
export const interview: Scene = {
  id: 'interview',
  experience: 'a customer interview',
  roles: ['founder'],
  async run(ctx) {
    const { st, page } = ctx;
    await st.tap(button(nav(page), /^Company/), { lookMs: 200 });
    await st.hold(1200);
    const go = button(page, /at the Market/).filter({ visible: true });
    if (!(await go.count())) throw new Error('No interview to go to today.');
    await st.tap(go, { lookMs: 400 });
    const want = page.locator(`[data-mode="${ctx.ride.toLowerCase()}"]`).filter({ visible: true });
    const modes = page.locator('[data-mode]').filter({ visible: true });
    await st.until(modes.first(), 20_000);
    await st.hold(900);
    await st.tap((await want.count()) ? want.first() : modes.first());
    await st.hold(2800);
    const skip = button(page, /^Skip/).filter({ visible: true });
    if (await skip.count()) await st.tap(skip, { lookMs: 100 });
    const start = button(page, /Interview a customer/);
    await st.until(start, 30_000);
    await st.lift();
    await st.hold(1200);
    await st.still('market');
    await st.tap(start);
    await st.until(button(page, /Start the interview/));
    await st.hold(2000);
    const sheet = () => page.getByRole('dialog').last();
    const who = (await text(sheet())).match(/At [^·]+· ([^,]+), ([^·]+?)(?: 📍| Richmond|$)/);
    await st.still('meet');
    await st.tap(button(page, /Start the interview/));
    await st.hold(2000);
    await st.still('question');
    for (const [round, letter] of [
      [2, 'A'],
      [3, 'B'],
      [0, 'C'],
    ] as const) {
      await st.tap(button(sheet(), new RegExp(`^${letter} `)), { lookMs: 300 });
      await st.hold(1500);
      if (round) {
        await st.tap(button(page, new RegExp(`^Round ${round}`)));
        await st.hold(1100);
      }
    }
    await st.hold(1500);
    const summary = await text(sheet());
    await st.still('score');
    await st.reveal(page.getByText('Best question you missed'), 1000);
    await st.hold(1800);
    await st.lift();
    await closeSheets(ctx);
    return {
      customer: who?.[1]?.trim() ?? '',
      business: who?.[2]?.trim() ?? '',
      score: summary.match(/(\d+) \/ 100/)?.[1] ?? '',
      lesson: summary.match(/💡 ([^.]+\.)/)?.[1] ?? '',
    };
  },
};

/** The character's own work: Company, Portfolio or Bank, settling on the numbers that matter. */
export const dashboard: Scene = {
  id: 'dashboard',
  experience: 'the work screen',
  roles: ['founder', 'investor', 'banker'],
  async run(ctx) {
    const { st, page, persona } = ctx;
    await closeSheets(ctx);
    await st.tap(button(nav(page), new RegExp(`^${persona.workTab}`)), { lookMs: 200 });
    await st.hold(1600);
    await st.still('work');
    const key = page
      .getByText(/Company bank|Money lasts|Your investments|Portfolio value|Capital|Deposits/i)
      .first();
    if (await key.count()) await st.reveal(key, 1500, 300);
    await st.hold(1800);
    await st.still('numbers');
    await st.lift();
    const cash = (await text(page.locator('[data-topbar-cash]').first())) || '';
    return { wallet: cash };
  },
};

export const SCENES: readonly Scene[] = [cityIntro, nightOut, skyView, interview, dashboard];
