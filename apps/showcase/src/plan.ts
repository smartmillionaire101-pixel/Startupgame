/**
 * The daily plan: whose day it is, the format, and which experience the post
 * shows. One account posts for all three characters, so they take turns
 * (Maya, Sarah, Omar), the format alternates between a video and a photo
 * carousel, and the experiences come round in turn so that, over the weeks,
 * every one is shown. A scene that can't be played today (the world is live)
 * gives way to the next one due.
 */
import type { Role } from './personas.js';
import { SCENES, type Ride, type Scene } from './scenes.js';

export type PostFormat = 'video' | 'photos';

export const TURNS: readonly Role[] = ['founder', 'investor', 'banker'];

/** What the plan remembers between days (kept in the world's state.json). */
export interface PlanMemory {
  /** Experiences already shown since the rotation last came round. */
  shown: string[];
}

export interface DayPlan {
  day: number;
  role: Role;
  format: PostFormat;
  /** The experience scenes to try, best first (the post uses the first that plays). */
  main: Scene[];
  /** How the character gets about (their usual way). */
  ride: Ride;
}

/** The scenes that open and close a post; the rest are experiences in their own right. */
const FRAME = new Set(['city', 'dashboard']);

/** The usual way about for each character: Maya watches every dollar; Sarah and Omar take taxis. */
const RIDE: Record<Role, Ride> = { founder: 'Cycle', investor: 'Taxi', banker: 'Taxi' };

export function planDay(day: number, memory: PlanMemory): DayPlan {
  const role = TURNS[(day - 1) % TURNS.length]!;
  const format: PostFormat = day % 2 === 1 ? 'video' : 'photos';
  const theirs = SCENES.filter((s) => s.roles.includes(role) && !FRAME.has(s.id));
  // Not yet shown first (in the order they're listed), then the rest.
  const fresh = theirs.filter((s) => !memory.shown.includes(s.experience));
  const main = [...fresh, ...theirs.filter((s) => !fresh.includes(s))];
  return { day, role, format, main, ride: RIDE[role] };
}

/** Remember an experience as shown; when every one has been, the rotation starts again. */
export function remember(memory: PlanMemory, experience: string): PlanMemory {
  const all = new Set(SCENES.filter((s) => !FRAME.has(s.id)).map((s) => s.experience));
  const shown = [...new Set([...memory.shown, experience])];
  return { shown: shown.length >= all.size ? [] : shown };
}
