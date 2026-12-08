import { describe, expect, it } from 'vitest';
import { commandSchema } from '@runway/engine';
import { finishFrom } from '../src/brain.js';
import { AI_TAG, tidy } from '../src/captions.js';
import { PLATFORMS as POST_PLATFORMS, approvalLine, approved, issueBody } from '../src/issue.js';
import { planDay, remember } from '../src/plan.js';
import { pickPhotos, type PostMedia } from '../src/post.js';
import { outcome } from '../src/publish.js';
import { PERSONAS, PLATFORMS } from '../src/personas.js';
import { section, sectionIndex, trim } from '../src/trim.js';

const founder = PERSONAS.find((p) => p.role === 'founder')!;

describe('showcase characters', () => {
  it('sign up with valid commands, each in its city', () => {
    for (const p of PERSONAS) {
      expect(commandSchema.safeParse({ ...p.setup, market: 'lagos' }).success).toBe(true);
      expect(p.setup.role).toBe(p.role);
    }
    expect(PERSONAS.map((p) => String(p.market))).toEqual([
      '/San Francisco/',
      '/San Francisco/',
      '/Dubai/',
    ]);
  });
});

describe('trimming state for an agent', () => {
  it('cuts long lists, long strings and deep nesting', () => {
    const t = trim({ list: Array.from({ length: 20 }, (_, i) => i), s: 'a'.repeat(500) }) as {
      list: unknown[];
      s: string;
    };
    expect(t.list).toHaveLength(9);
    expect(t.list.at(-1)).toBe('…12 more');
    expect(t.s.length).toBe(241);
    expect(trim({ a: { b: { c: 1 } } }, { maxItems: 8, maxString: 240, maxDepth: 1 })).toEqual({
      a: '{1 fields}',
    });
  });

  it('keeps a section within its budget and says when a section is missing', () => {
    const view = { big: Array.from({ length: 500 }, (_, i) => ({ i, text: 'x'.repeat(200) })) };
    expect(section(view, 'big', 2_000).length).toBeLessThanOrEqual(2_010);
    expect(section(view, 'nope')).toContain('No section');
    expect(sectionIndex({ big: view.big, empty: null })).toMatch(/^big \(\d+k\)$/);
  });
});

describe("an agent's finished day", () => {
  it('needs a story, valid scenes and a caption for every platform', () => {
    const input = {
      story: 'A day.',
      highlights: ['One'],
      shots: ['work', 'bogus', 'work'],
      captions: Object.fromEntries(PLATFORMS.map((p) => [p, `${p} caption`])),
    };
    expect(finishFrom(input, founder, [], 't')?.shots).toEqual(['work']);
    expect(finishFrom({ ...input, captions: { x: 'only x' } }, founder, [], 't')).toBeNull();
    expect(finishFrom({ ...input, shots: ['bogus'] }, founder, [], 't')).toBeNull();
  });
});

describe('the approval issue', () => {
  const media: PostMedia = {
    format: 'video',
    video: 'day-003-founder-clip.mp4',
    preview: 'day-003-founder-preview.gif',
    photos: [],
    experience: 'a night out',
    scene: 'night-out',
    facts: { place: 'Fillmore Street Social', ride: 'Cycle' },
    events: [{ event: 'A gym opens nearby', choice: 'Try one class' }],
  };
  const captions = tidy({ instagram: 'IG words', x: 'X words' });

  it('leads with the video and has one unticked box per platform', () => {
    const body = issueBody(3, founder, media, captions, 'https://example.test/days/day-003');
    expect(body.indexOf('preview.gif')).toBeLessThan(body.indexOf('### Instagram'));
    expect(body).toContain('https://example.test/days/day-003/day-003-founder-clip.mp4');
    for (const p of POST_PLATFORMS) expect(body).toContain(approvalLine(p));
    expect(body).toContain('A gym opens nearby → Try one class');
    expect(approved(body)).toEqual([]);
  });

  it('shows every photo of a carousel', () => {
    const body = issueBody(
      4,
      founder,
      { ...media, format: 'photos', video: undefined, photos: ['a.jpg', 'b.jpg'] },
      captions,
      '.',
    );
    expect(body).toContain('./a.jpg');
    expect(body).toContain('2 photos');
  });

  it('reads back which platforms were ticked', () => {
    expect(approved([approvalLine('instagram', true), approvalLine('x')].join('\n'))).toEqual([
      'instagram',
    ]);
  });
});

describe('captions', () => {
  it('always carry the AI tag and keep X within 280 characters', () => {
    const c = tidy({ instagram: 'Hello', x: 'y'.repeat(400) });
    expect(c.instagram.endsWith(AI_TAG)).toBe(true);
    expect(c.x.endsWith(AI_TAG)).toBe(true);
    expect(c.x.length).toBeLessThanOrEqual(280);
  });
});

describe('the daily plan', () => {
  it('takes turns: Maya, Sarah, Omar; video, then photos', () => {
    const days = [1, 2, 3, 4].map((d) => planDay(d, { shown: [] }));
    expect(days.map((d) => d.role)).toEqual(['founder', 'investor', 'banker', 'founder']);
    expect(days.map((d) => d.format)).toEqual(['video', 'photos', 'video', 'photos']);
  });

  it('shows experiences not yet shown first, and starts again once all have been', () => {
    const first = planDay(1, { shown: [] }).main[0]!.experience;
    const next = planDay(4, remember({ shown: [] }, first)).main[0]!.experience;
    expect(next).not.toBe(first);
    let memory = { shown: [] as string[] };
    for (const s of planDay(1, memory).main) memory = remember(memory, s.experience);
    expect(memory.shown).toEqual([]);
  });

  it('builds a carousel from the city, the experience and the numbers', () => {
    const photos = pickPhotos([
      'm-photo-01-home.jpg',
      'm-photo-02-city.jpg',
      'm-photo-03-ride.jpg',
      'm-photo-04-venue.jpg',
      'm-photo-05-work.jpg',
      'm-photo-06-numbers.jpg',
    ]);
    expect(photos).toEqual([
      'm-photo-02-city.jpg',
      'm-photo-03-ride.jpg',
      'm-photo-04-venue.jpg',
      'm-photo-06-numbers.jpg',
    ]);
  });
});

describe('the 1 pm posting job', () => {
  const body = [approvalLine('instagram', true), approvalLine('x')].join('\n');

  it('posts nothing when nothing is ticked', () => {
    expect(outcome(approvalLine('x'), {})).toContain('nothing was posted');
  });

  it('says when a ticked platform has no keys yet', () => {
    const text = outcome(body, {});
    expect(text).toContain('Approved for Instagram.');
    expect(text).toContain("isn't switched on yet");
  });
});
