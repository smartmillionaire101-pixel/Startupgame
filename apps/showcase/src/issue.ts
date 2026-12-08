/**
 * The day's approval queue: one GitHub issue with the post (the video, or the
 * photos), its caption for each platform, and a box to tick for each. At
 * 1 pm UK time the posting job posts only what's ticked; a comment asking for
 * changes holds the post back.
 */
import type { Captions } from './captions.js';
import type { Persona } from './personas.js';
import type { PostMedia } from './post.js';

export const PLATFORMS = ['instagram', 'x'] as const;
export type Platform = (typeof PLATFORMS)[number];

const NAME: Record<Platform, string> = { instagram: 'Instagram', x: 'X' };

/** The approval line for one platform; the posting job looks for it ticked. */
export const approvalLine = (platform: Platform, checked = false) =>
  `- [${checked ? 'x' : ' '}] Approve for ${NAME[platform]}`;

/** Which platforms an issue body approves. */
export function approved(body: string): Platform[] {
  return PLATFORMS.filter((p) => body.includes(approvalLine(p, true)));
}

const quote = (text: string) =>
  text
    .split('\n')
    .map((l) => `> ${l}`)
    .join('\n');

export function issueTitle(day: number, date: string, persona: Persona) {
  return `Today's post · Day ${day} · ${persona.name} (${date})`;
}

export function issueBody(
  day: number,
  persona: Persona,
  media: PostMedia,
  captions: Captions,
  mediaBase: string,
): string {
  const url = (file: string) => `${mediaBase}/${file}`;
  const shown =
    media.format === 'video' && media.video
      ? [
          media.preview
            ? `<a href="${url(media.video)}"><img src="${url(media.preview)}" width="270" alt="${persona.name}'s video (preview)"></a>`
            : '',
          `**[Download the video (MP4, 4:5)](${url(media.video)})**`,
        ]
      : [
          media.photos
            .map(
              (f) =>
                `<a href="${url(f)}"><img src="${url(f)}" width="200" alt="${persona.name}: ${f}"></a>`,
            )
            .join(' '),
          `${media.photos.length} photos (4:5). Tap one for full size.`,
        ];
  return [
    `**Day ${day} · ${persona.name}** · ${persona.role} in ${persona.city} · ${media.format === 'video' ? 'Video' : 'Photo carousel'} · ${media.experience}`,
    ...shown.filter(Boolean),
    `### Instagram\n\n${quote(captions.instagram)}`,
    `### X\n\n${quote(captions.x)}`,
    `### Approve\n\nTick to post at 1 pm UK time. Want changes? Leave a comment instead, and it won't be posted.\n\n${PLATFORMS.map((p) => approvalLine(p)).join('\n')}`,
    `<details><summary>What happened in the game</summary>\n\n${[
      ...Object.entries(media.facts).map(([k, v]) => `- ${k}: ${v}`),
      ...media.events.map((e) => `- life event: ${e.event} → ${e.choice || 'decided later'}`),
    ].join('\n')}\n\n</details>`,
  ].join('\n\n');
}
