import { devices, type Browser } from '@playwright/test';
import {
  expect,
  letters,
  playAsGuest,
  setupFounder,
  tab,
  test,
  withoutNetlifyDrawer,
  type Page,
} from './fixtures';

/**
 * Shared steps for the founder-exits specs (round 7 player feedback from a London founder at Series A):
 * an acquisition offer accepted from Company → Sell with the payout; a
 * company you acquire seen and run from Company; a founder loan repaid from
 * Money → Finance; a secondary at Series A at a fair, explained price; and
 * the valuation's drivers on Money → Fundraising.
 *
 * FEXITS_SHOTS=<dir> saves phone screenshots (390×844 at 2×).
 */

const SHOTS = process.env.FEXITS_SHOTS;
/** Phone screenshots at 390×844, 2×. */
export const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 };

export async function shot(page: Page, name: string, locator?: ReturnType<Page['locator']>) {
  if (!SHOTS) return;
  await expect(page.locator('.toast')).toHaveCount(0, { timeout: 15_000 });
  // Scroll it to the top, clear of the bar of pills over the page.
  if (locator)
    await locator.evaluate((e) => {
      e.scrollIntoView({ block: 'start' });
      window.scrollBy(0, -96);
    });
  await page.screenshot({ path: `${SHOTS}/${name}.png` });
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- the e2e reads the view loosely
export const state = (page: Page): Promise<any> =>
  page.request.get('/api/state').then((r) => r.json().then((j) => j.view));

export async function command(page: Page, cmd: unknown) {
  const r = await page.request.post('/api/commands', {
    headers: { 'x-runway': '1' },
    data: { command: cmd },
  });
  expect(r.status(), await r.text()).toBe(200);
  return (await r.json()).result;
}

export async function scenario(page: Page, companyId: string, which: 'series-a' | 'offer') {
  const r = await page.request.post('/api/dev/scenario', {
    headers: { 'x-runway': '1' },
    data: { companyId, scenario: which },
  });
  expect(r.status(), await r.text()).toBe(200);
}

export const companyTab = (page: Page, name: string) =>
  page.getByRole('tab', { name, exact: true });

/** A London founder; returns their company id. */
export async function founder(page: Page, name: string, company: string): Promise<string> {
  await playAsGuest(page);
  const handle = `fx_${letters(8)}`;
  await setupFounder(page, {
    name,
    handle,
    company: `${company} ${handle.slice(3, 7)}`,
    idea: 'Software for clinics',
    market: /London/,
    industry: 'saas',
  });
  await expect(tab(page, 'Today')).toBeVisible({ timeout: 30_000 });
  return (await state(page)).companies[0].id as string;
}

export async function second(browser: Browser) {
  const { defaultBrowserType: _, ...phone } = devices['Pixel 7'];
  const ctx = await browser.newContext({
    ...phone,
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    baseURL: test.info().project.use.baseURL,
  });
  const page = await ctx.newPage();
  await withoutNetlifyDrawer(page);
  return { ctx, page };
}
