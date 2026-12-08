/**
 * Make the day's post: play the planned scenes in the game, filmed (a video)
 * or as stills (a photo carousel), and gather what happened for the caption.
 *
 * A video opens on the city, shows the day's experience, glances at the
 * character's work and ends on the logo card: about 30 seconds in 4:5. A
 * carousel is up to six photos from the same moments. If the planned
 * experience can't be played today, the next one due is tried instead, and
 * the film is cut back so nothing of the failed attempt is left.
 */
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import type { DayPlan, PostFormat } from './plan.js';
import type { Persona } from './personas.js';
import { cityIntro, clearWay, dashboard, type Facts, type SceneContext } from './scenes.js';
import { Story } from './story.js';

export interface PostMedia {
  format: PostFormat;
  /** The video (MP4, 4:5), for a video post. */
  video?: string;
  /** A small looping preview of the video (GIF) for the approval issue. */
  preview?: string;
  /** The photos, in order, for a carousel. */
  photos: string[];
  /** The experience the post shows, and the scene that showed it. */
  experience: string;
  scene: string;
  /** What happened, for the caption: the scene's facts and any life events. */
  facts: Facts;
  events: Facts[];
}

/** Up to this many photos in a carousel (Instagram allows 20, X shows 4 at once). */
const MAX_PHOTOS = 6;

export async function makePost(opts: {
  base: string;
  token: string;
  persona: Persona;
  plan: DayPlan;
  outDir: string;
  log?: (line: string) => void;
}): Promise<PostMedia> {
  const { persona, plan, outDir } = opts;
  const log = opts.log ?? console.log;
  const name = `day-${String(plan.day).padStart(3, '0')}-${persona.role}`;
  const st = await Story.open({
    base: opts.base,
    token: opts.token,
    outDir,
    name,
    format: 'post',
    mode: plan.format === 'video' ? 'video' : 'photos',
  });
  const ctx: SceneContext = { st, page: st.page, persona, ride: plan.ride, events: [] };
  let facts: Facts = {};
  let scene = '';
  let experience = '';
  try {
    await st.begin();
    await clearWay(ctx);
    // Opening: out into the city (short in a video; one photo in a carousel).
    await cityIntro.run(ctx).catch((err) => log(`  city: ${(err as Error).message}`));
    // The day's experience: the first that plays.
    for (const candidate of plan.main) {
      const back = st.mark();
      try {
        facts = await candidate.run(ctx);
        scene = candidate.id;
        experience = candidate.experience;
        log(`  ${persona.name}: ${candidate.id} ${JSON.stringify(facts)}`);
        break;
      } catch (err) {
        log(
          `  ${persona.name}: ${candidate.id} didn't play (${(err as Error).message.split('\n')[0]})`,
        );
        st.rewind(back);
        await clearWay(ctx);
      }
    }
    if (!scene) throw new Error(`${persona.name}: no experience could be played today.`);
    // A last look at their work, then the logo.
    const work = await dashboard.run(ctx).catch(() => ({}) as Facts);
    facts = { ...work, ...facts };
    if (plan.format === 'video') {
      st.slide('outro', { joinedOnly: true });
      await st.endCard();
      await st.hold(2400);
    }
  } catch (err) {
    await st.finish().catch(() => undefined);
    throw err;
  }
  const done = await st.finish();
  const media: PostMedia = {
    format: plan.format,
    photos: [],
    experience,
    scene,
    facts,
    events: ctx.events,
  };
  if (plan.format === 'video') {
    media.video = done.joined;
    media.preview = `${name}-preview.gif`;
    execFileSync('ffmpeg', [
      '-y',
      '-loglevel',
      'error',
      '-i',
      join(outDir, done.joined),
      '-vf',
      'fps=8,scale=270:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=96[p];[b][p]paletteuse=dither=bayer',
      join(outDir, media.preview),
    ]);
  } else {
    media.photos = pickPhotos(st.photos);
  }
  return media;
}

/**
 * The carousel: the experience's photos first-hand, framed by one of the city
 * at the start and the work screen at the end, up to MAX_PHOTOS.
 */
export function pickPhotos(all: string[]): string[] {
  const is = (label: string) => (f: string) => f.includes(`-${label}.jpg`);
  const city = all.find(is('city')) ?? all.find(is('home'));
  const numbers = all.find(is('numbers')) ?? all.find(is('work'));
  const middle = all.filter((f) => f !== city && f !== numbers && !is('home')(f) && !is('work')(f));
  const room = MAX_PHOTOS - (city ? 1 : 0) - (numbers ? 1 : 0);
  return [city, ...middle.slice(0, room), numbers].filter((f): f is string => !!f);
}
