/**
 * Who's over at your home (player feedback: "The friends are not leaving my
 * house. I even left and came back, they are still there").
 *
 * Before this, `home.invite` changed your needs and nothing else: the guest
 * you saw walk in lived only in the client's memory for the whole browser
 * session, with no end time, so they sat there until the tab was closed.
 * Now a visit is the engine's: `home.invite` records the guest with an end
 * (a game minute, `gameMinute`), and the visit ends
 *
 * - at that end (`VISIT_MIN` game minutes after they came: a few real minutes),
 * - when you say goodbye to one of them or ask everyone to leave
 *   (`home.guests.leave`),
 * - soon after you go out (`home.guests.leave { away: true }` cuts what's left
 *   to `AWAY_GRACE_MIN`; pop back in time and they're still there),
 * - when you go to sleep (`home.act` sleep), fly to another city, or the month ends.
 *
 * Guests are bookkeeping only: no money, need or outcome reads them, so no
 * release note is needed (docs/adr/0001) and an old command log replays to
 * the same outcomes. Every reader goes through `liveHomeGuests`, which also
 * drops anything malformed or past its end: a save with stuck guests is
 * clean the moment it's read. Deterministic: no RNG.
 */
import { getMarket, locationOf } from './helpers.js';
import { gameMinute } from './places.js';
import type { HomeGuest, Player, World } from './types.js';

/** A visit lasts three game hours (six real minutes on a day-long month). */
export const VISIT_MIN = 180;
/** Gone out: they see themselves out this long after you leave. */
export const AWAY_GRACE_MIN = 30;
/** At most this many over at once (the one who came first leaves to make room). */
export const MAX_HOME_GUESTS = 6;

/** The game minute in your home city. */
export const homeMinute = (world: World, p: Player, now: number): number =>
  gameMinute(getMarket(world, p.market), now);

const valid = (g: Partial<HomeGuest> | null | undefined): g is HomeGuest =>
  !!g &&
  typeof g.personId === 'string' &&
  g.personId.length > 0 &&
  typeof g.name === 'string' &&
  Number.isFinite(g.since) &&
  Number.isFinite(g.until) &&
  g.until! > g.since!;

/**
 * Who's over right now: valid entries, not past their end, one per person,
 * at most `MAX_HOME_GUESTS`, and only while you're in your home city. Pure.
 */
export function liveHomeGuests(world: World, p: Player, now: number): HomeGuest[] {
  const list = p.homeGuests;
  if (!Array.isArray(list) || !list.length) return [];
  if (locationOf(p) !== p.market) return [];
  const at = homeMinute(world, p, now);
  const seen = new Set<string>();
  const out: HomeGuest[] = [];
  for (let i = list.length - 1; i >= 0; i--) {
    const g = list[i];
    if (!valid(g) || g.until <= at || g.since > at + VISIT_MIN || seen.has(g.personId)) continue;
    seen.add(g.personId);
    out.unshift(g);
  }
  return out.slice(-MAX_HOME_GUESTS);
}

/** Drop whoever has gone (mutates); returns who left. */
export function pruneHomeGuests(world: World, p: Player, now: number): HomeGuest[] {
  if (!p.homeGuests) return [];
  const live = liveHomeGuests(world, p, now);
  const gone = p.homeGuests.filter((g) => !live.includes(g));
  if (live.length) p.homeGuests = live;
  else delete p.homeGuests;
  return gone;
}

/** Everyone goes (sleep, the month's end). */
export function clearHomeGuests(p: Player) {
  delete p.homeGuests;
}

/** Someone comes over (or stays longer, if they're here already). */
export function addHomeGuest(
  world: World,
  p: Player,
  guest: Pick<HomeGuest, 'personId' | 'name' | 'kind'>,
  now: number,
  minutes = VISIT_MIN,
): HomeGuest {
  pruneHomeGuests(world, p, now);
  const at = homeMinute(world, p, now);
  const g: HomeGuest = { ...guest, since: at, until: at + Math.max(1, Math.round(minutes)) };
  const rest = (p.homeGuests ?? []).filter((x) => x.personId !== guest.personId);
  p.homeGuests = [...rest, g].slice(-MAX_HOME_GUESTS);
  return g;
}

/** Move a guest's end (the designer's finishing touches). No-op when they aren't here. */
export function extendHomeGuest(
  world: World,
  p: Player,
  personId: string,
  now: number,
  minutes: number,
) {
  pruneHomeGuests(world, p, now);
  const g = p.homeGuests?.find((x) => x.personId === personId);
  if (g) g.until = homeMinute(world, p, now) + Math.max(1, Math.round(minutes));
}

/**
 * `home.guests.leave`: say goodbye to one guest (`personId`), ask everyone to
 * leave, or (`away`) go out and leave them to see themselves out soon.
 */
export function guestsLeave(
  world: World,
  p: Player,
  now: number,
  opts: { personId?: string; away?: boolean } = {},
) {
  pruneHomeGuests(world, p, now);
  const here = p.homeGuests ?? [];
  if (opts.away) {
    const by = homeMinute(world, p, now) + AWAY_GRACE_MIN;
    for (const g of here) g.until = Math.min(g.until, by);
    return {
      left: [] as string[],
      staying: here.map((g) => ({ personId: g.personId, until: g.until })),
      message: here.length ? 'They’ll see themselves out if you’re long.' : 'Nobody’s over.',
    };
  }
  const going = opts.personId ? here.filter((g) => g.personId === opts.personId) : here;
  const stay = here.filter((g) => !going.includes(g));
  if (stay.length) p.homeGuests = stay;
  else delete p.homeGuests;
  const names = going.map((g) => g.name.split(' ')[0]!);
  return {
    left: going.map((g) => g.personId),
    staying: stay.map((g) => ({ personId: g.personId, until: g.until })),
    message: !names.length
      ? 'Nobody’s over.'
      : names.length === 1
        ? `${names[0]} said goodbye.`
        : `${names.slice(0, -1).join(', ')} and ${names.at(-1)} said goodbye.`,
  };
}

/** `view.me.homeGuests`: who's over and until when (game minutes), and the minute now. */
export function homeGuestsView(world: World, p: Player, now: number | undefined) {
  if (now === undefined) return null;
  return {
    now: homeMinute(world, p, now),
    guests: liveHomeGuests(world, p, now).map((g) => ({
      personId: g.personId,
      name: g.name,
      kind: g.kind,
      since: g.since,
      until: g.until,
    })),
  };
}
