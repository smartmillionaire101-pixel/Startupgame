/**
 * Captions for the day's post, one for Instagram and one for X, written in
 * the character's voice from what actually happened on screen (the scene's
 * facts and any life event they answered). Claude writes them when there's an
 * API key; otherwise a plain caption is made from the same facts.
 */
import type Anthropic from '@anthropic-ai/sdk';
import type { Persona } from './personas.js';
import type { PostMedia } from './post.js';

export interface Captions {
  instagram: string;
  x: string;
}

/** Every caption ends with this, so nobody mistakes a game character for a person. */
export const AI_TAG = '(AI character · Runway game)';

const X_LIMIT = 280;

const SCHEMA = {
  type: 'object',
  properties: {
    instagram: { type: 'string' },
    x: { type: 'string' },
  },
  required: ['instagram', 'x'],
  additionalProperties: false,
} as const;

function brief(persona: Persona, media: PostMedia, story?: string) {
  const what =
    media.format === 'video'
      ? 'a 30-second video of real gameplay: out into the city, then the experience, then a glance at their work, ending on the Runway logo'
      : `a carousel of ${media.photos.length} photos: ${media.photos.map((p) => p.replace(/^.*-photo-\d+-|\.jpg$/g, '')).join(', ')}`;
  return [
    `Character: ${persona.name} (@${persona.handle}), a ${persona.role} in ${persona.city}. ${persona.bio}`,
    `Voice: ${persona.voice}`,
    `Today's post is ${what}.`,
    `The experience shown: ${media.experience}.`,
    `What happened on screen (from the game): ${JSON.stringify(media.facts)}`,
    media.events.length
      ? `Life events they answered: ${media.events.map((e) => `${e.event} → ${e.choice}`).join('; ')}`
      : '',
    story ? `Their day, in their words: ${story}` : '',
  ]
    .filter(Boolean)
    .join('\n');
}

const RULES = `Write the captions for one social post from Runway, a startup life game, told by one of its three AI characters.
- First person, the character's voice. Specific: use the real names, places, prices and choices given. Never invent events that aren't in the facts.
- Instagram: a hook on the first line, 2 to 5 short lines about the moment, one question to the reader, a line saying you can play Runway (build a company, back one, or run a bank; link in bio), then up to 5 relevant hashtags.
- X: one short post, at most 230 characters before the tag, no hashtags or at most one.
- Both end with the exact tag "${AI_TAG}" on its own line. Never claim to be a real person; never give real financial advice.`;

/** Captions written by Claude. */
export async function writeCaptions(
  client: Anthropic,
  model: string,
  persona: Persona,
  media: PostMedia,
  story?: string,
): Promise<Captions> {
  const response = await client.messages.create({
    model,
    max_tokens: 4_000,
    system: RULES,
    output_config: { effort: 'medium', format: { type: 'json_schema', schema: SCHEMA } },
    messages: [{ role: 'user', content: brief(persona, media, story) }],
  });
  if (response.stop_reason === 'refusal') throw new Error('The captions were declined.');
  const textBlock = response.content.find((b) => b.type === 'text');
  if (!textBlock || textBlock.type !== 'text') throw new Error('No captions came back.');
  return tidy(JSON.parse(textBlock.text) as Captions);
}

/** Make sure both end with the tag and the X post fits. */
export function tidy(c: Captions): Captions {
  const withTag = (s: string) => (s.includes(AI_TAG) ? s.trim() : `${s.trim()}\n\n${AI_TAG}`);
  let x = withTag(c.x);
  if (x.length > X_LIMIT) {
    const body = x.replace(AI_TAG, '').trim();
    x = `${body.slice(0, X_LIMIT - AI_TAG.length - 4).trimEnd()}…\n\n${AI_TAG}`;
  }
  return { instagram: withTag(c.instagram), x };
}

/** A plain caption from the facts, for when there's no API key. */
export function plainCaptions(persona: Persona, media: PostMedia): Captions {
  const f = media.facts;
  const bits = [
    f.place
      ? `${f.ride ? `${f.ride} to` : 'At'} ${f.place}${f.bought ? `: ${f.bought}` : ''}.`
      : '',
    f.view ? `Up ${f.view}${f.sight ? `, looking out over ${f.sight}` : ''}.` : '',
    f.score ? `Customer interview with ${f.customer || 'a trader'}: ${f.score}/100.` : '',
    ...media.events.map((e) => `${e.event}: ${e.choice || 'decided later'}.`),
  ].filter(Boolean);
  const line = `A day as ${persona.name} in ${persona.city}.`;
  return tidy({
    instagram: [
      line,
      ...bits,
      '',
      'Play Runway: build a company, back one, or run a bank. Link in bio.',
    ].join('\n'),
    x: [line, ...bits].join(' '),
  });
}
