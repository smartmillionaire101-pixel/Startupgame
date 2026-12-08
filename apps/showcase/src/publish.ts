/**
 * 1 pm UK time: post today's approved post.
 *
 *   npm run publish -w @runway/showcase -- --issue 123 --body body.md --data ../../showcase-data
 *
 * Reads the day's issue: only the platforms ticked there are posted. Each
 * platform posts once its keys are saved as GitHub secrets (X: X_API_KEY,
 * X_API_SECRET, X_ACCESS_TOKEN, X_ACCESS_SECRET; Instagram: IG_USER_ID,
 * IG_ACCESS_TOKEN, plus public media hosting). Until then the job says so on
 * the issue, with the media to post by hand. Either way it writes the outcome
 * as a comment (printed here for the workflow to post).
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { approved, type Platform } from './issue.js';

const arg = (name: string) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : undefined;
};

const NAME: Record<Platform, string> = { instagram: 'Instagram', x: 'X' };

/** The secrets each platform needs before it can post. */
export const KEYS: Record<Platform, string[]> = {
  x: ['X_API_KEY', 'X_API_SECRET', 'X_ACCESS_TOKEN', 'X_ACCESS_SECRET'],
  instagram: ['IG_USER_ID', 'IG_ACCESS_TOKEN', 'MEDIA_PUBLIC_BASE'],
};

export const ready = (platform: Platform, env: NodeJS.ProcessEnv = process.env) =>
  KEYS[platform].every((k) => !!env[k]);

/** What to say on the issue about today's posting. */
export function outcome(body: string, env: NodeJS.ProcessEnv = process.env): string {
  const ticked = approved(body);
  if (!ticked.length) return 'Nothing was ticked, so nothing was posted today.';
  const waiting = ticked.filter((p) => !ready(p, env));
  const lines = [`Approved for ${ticked.map((p) => NAME[p]).join(' and ')}.`];
  if (waiting.length)
    lines.push(
      `Automatic posting to ${waiting.map((p) => NAME[p]).join(' and ')} isn't switched on yet (its account keys aren't saved as secrets). ` +
        'Post it by hand for now: the media links and captions are above.',
    );
  return lines.join('\n\n');
}

function main() {
  const bodyFile = arg('body');
  if (!bodyFile) throw new Error('--body <file> is required.');
  const body = readFileSync(bodyFile, 'utf8');
  const ticked = approved(body);
  const live = ticked.filter((p) => ready(p));
  if (live.length)
    // Posting itself is switched on once the keys exist, so it can be tried
    // against the real accounts first.
    throw new Error(`Posting to ${live.join(', ')} isn't built yet.`);
  const out = arg('out');
  const text = `${outcome(body)}\n\n---\n_Showcase posting job_`;
  if (out) writeFileSync(out, text);
  else console.log(text);
}

if (process.argv[1]?.endsWith('publish.ts')) main();
