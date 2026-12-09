import { expect, letters, playAsGuest, setupFounder, test, type Page } from './fixtures';

/**
 * Player report (voice note): at baggage reclaim on a phone "it doesn't fully
 * open anymore, so I can't really click collect baggage". The 3D arrivals hall
 * is taller than the drawn one and never gave way, so the sheet under it was
 * squeezed to a sliver and "Pick up your bag" sat cut off at the nav. At phone
 * sizes the steps, the caption and the button are all on screen, clear of the
 * nav pill and the phone button, and the button works. BAGGAGE_SHOTS=<dir>
 * saves screenshots.
 */
const SHOTS = process.env.BAGGAGE_SHOTS;

test.use({
  // Software WebGL, so the hall is the 3D terminal a phone gets.
  launchOptions: { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] },
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 2,
});

const PHONES = [
  { width: 390, height: 844 },
  { width: 360, height: 740 },
  // An iPhone in Safari, the toolbars showing.
  { width: 390, height: 664 },
];

/** The arrivals sheet's way on is whole, on screen and not under the HUD. */
async function guideOnScreen(page: Page) {
  const sheet = page.locator('[data-arrival]');
  await sheet.evaluate((el) => (el.scrollTop = 0));
  const box = await page.evaluate(() => {
    const rect = (s: string) => {
      const el = document.querySelector(s);
      if (!el) throw new Error(`no ${s}`);
      const r = el.getBoundingClientRect();
      return { top: r.top, bottom: r.bottom, left: r.left, right: r.right };
    };
    const next = rect('.arr-next');
    const hit = document.elementFromPoint(
      (next.left + next.right) / 2,
      (next.top + next.bottom) / 2,
    );
    return {
      vh: innerHeight,
      sheet: rect('[data-arrival]'),
      guide: rect('.arr-guide'),
      next,
      nav: rect('.nav'),
      phone: rect('[data-phone-button]'),
      hitsNext: !!hit?.closest('.arr-next'),
    };
  });
  // The sheet opens below the hall and ends above the nav pill and the phone.
  expect(box.sheet.bottom).toBeLessThanOrEqual(box.vh);
  expect(box.sheet.bottom).toBeLessThanOrEqual(box.nav.top + 1);
  expect(box.sheet.bottom).toBeLessThanOrEqual(box.phone.top + 1);
  // The guide (steps, caption, the button) is whole inside it, not scrolled away.
  expect(box.guide.top).toBeGreaterThanOrEqual(box.sheet.top);
  expect(box.guide.bottom).toBeLessThanOrEqual(box.sheet.bottom + 1);
  expect(box.next.bottom).toBeLessThanOrEqual(box.nav.top);
  expect(box.next.bottom).toBeLessThanOrEqual(box.phone.top);
  // And nothing lies over the button.
  expect(box.hitsNext).toBe(true);
}

test('baggage reclaim on a phone: the sheet opens fully and "Pick up your bag" works', async ({
  page,
}) => {
  test.setTimeout(300_000);
  await page.addInitScript(() => {
    localStorage.setItem('runway.arrivals', '1');
    localStorage.setItem('runway.mapQuality', '3d');
    localStorage.setItem('runway.flightPace', '3');
  });
  await playAsGuest(page);
  const n = letters(6);
  await setupFounder(page, {
    name: `Bags ${n}`,
    handle: `bags_${n}`,
    company: `Carousel ${letters(5)}`,
    idea: 'Payments for travellers',
  });
  await expect(page.getByRole('application', { name: /Map of Lagos/ })).toBeVisible({
    timeout: 30_000,
  });
  await page.getByRole('button', { name: /^Phone/ }).click();
  const phone = page.getByRole('dialog', { name: 'Phone' });
  await phone.locator('[data-app="travel"]').click();
  const london = phone.locator('[data-flight="london"]');
  await london.getByRole('button', { name: 'Book a flight to London' }).click();
  await london.locator('[data-hotel-book]').click();
  await page
    .getByRole('dialog', { name: 'How do you want to get there?' })
    .locator('[data-mode="skip"]')
    .click({ timeout: 3000 })
    .catch(() => undefined);
  const trip = page.getByRole('region', { name: 'Your trip' });
  await expect(trip).toBeVisible({ timeout: 20_000 });
  await trip.getByRole('button', { name: 'Check in for London' }).click();
  await trip.getByRole('button', { name: 'Go through security' }).click();
  await trip.getByRole('button', { name: 'Go to the gate' }).click();
  await trip.getByRole('button', { name: 'Board for London' }).click();
  const flight = page.getByRole('dialog', { name: 'Flight to London' });
  await expect(flight).toBeVisible({ timeout: 30_000 });
  await flight
    .getByRole('button', { name: 'Skip' })
    .click({ force: true, timeout: 10_000 })
    .catch(() => undefined);
  await expect(flight).toBeHidden({ timeout: 120_000 });

  const arrivals = page.locator('.airport-scene');
  const sheet = arrivals.locator('[data-arrival]');
  await expect(sheet).toBeVisible({ timeout: 20_000 });
  // The phone's 3D hall, the one that squeezed the sheet.
  await expect(arrivals.locator('.arr-hall.is-3d')).toBeVisible();
  await sheet.locator('.arr-step').nth(1).click();
  await expect(sheet.locator('[data-arrival-step="baggage"]')).toBeVisible();

  for (const size of PHONES) {
    await page.setViewportSize(size);
    await expect(sheet.locator('.arr-next')).toContainText('Pick up your bag');
    await expect(() => guideOnScreen(page)).toPass({ timeout: 5000 });
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/baggage-${size.width}x${size.height}.png` });
  }

  // A plain tap (no force) picks the bag up and walks you on to the hall.
  await sheet.getByRole('button', { name: /Pick up your bag/ }).click();
  await expect(sheet.locator('[data-arrival-step="hall"]')).toBeVisible();
  await expect(sheet.locator('.arr-step').nth(1)).toHaveClass(/is-done/);
});
