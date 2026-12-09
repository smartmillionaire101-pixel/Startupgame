/**
 * Motion graphics: an animated page (HTML and CSS, the game's colours and the
 * characters' portraits) filmed frame by frame into a video with the music.
 * The page's clock is the recorder's (as for gameplay), so every frame lands
 * exactly 1/30 s after the last and the film is perfectly smooth.
 */
import { chromium } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { mkdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { FPS, MUSIC, RECORDING_ARGS, controlledClock } from './story.js';

/** 4:5 at 1080 × 1350: drawn at 400 × 500 and scaled 2.7×. */
const SCREEN = { width: 400, height: 500 };
const SCALE = 2.7;

export async function renderMotion(opts: {
  /** The animated page (a local HTML file). */
  page: string;
  /** Length in seconds. */
  seconds: number;
  outFile: string;
  music?: string;
}) {
  const frames = `${opts.outFile}.frames`;
  rmSync(frames, { recursive: true, force: true });
  mkdirSync(frames, { recursive: true });
  const browser = await chromium.launch({ args: RECORDING_ARGS });
  try {
    const context = await browser.newContext({ viewport: SCREEN, deviceScaleFactor: SCALE });
    await context.addInitScript({
      content: `var __name = (f) => f; (${controlledClock.toString()})();`,
    });
    const page = await context.newPage();
    await page.goto(pathToFileURL(opts.page).href);
    await page.evaluate(() => document.fonts.ready);
    // The animations ran while the page loaded: wind them all back to the start.
    await page.evaluate(() => {
      for (const a of document.getAnimations()) {
        a.pause();
        a.currentTime = 0;
      }
    });
    const step = () =>
      page.evaluate(
        (ms) => (window as unknown as { __scStep: (m: number) => void }).__scStep(ms),
        1000 / FPS,
      );
    const total = Math.round(opts.seconds * FPS);
    for (let i = 0; i < total; i++) {
      await page.screenshot({
        path: join(frames, `${String(i).padStart(5, '0')}.png`),
        type: 'png',
      });
      await step();
    }
  } finally {
    await browser.close();
  }
  const fadeOut = Math.max(0, opts.seconds - 2).toFixed(2);
  execFileSync('ffmpeg', [
    '-y',
    '-loglevel',
    'error',
    '-framerate',
    String(FPS),
    '-i',
    join(frames, '%05d.png'),
    '-stream_loop',
    '-1',
    '-i',
    opts.music ?? MUSIC,
    '-filter_complex',
    `[1:a]afade=t=in:d=0.6,afade=t=out:st=${fadeOut}:d=2,volume=0.85[a]`,
    '-map',
    '0:v',
    '-map',
    '[a]',
    '-t',
    opts.seconds.toFixed(3),
    '-c:v',
    'libx264',
    '-preset',
    'slow',
    '-crf',
    '16',
    '-pix_fmt',
    'yuv420p',
    '-r',
    String(FPS),
    '-c:a',
    'aac',
    '-b:a',
    '192k',
    '-movflags',
    '+faststart',
    opts.outFile,
  ]);
  rmSync(frames, { recursive: true, force: true });
}
