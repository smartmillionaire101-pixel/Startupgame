import { expect, letters, playAsGuest, setupFounder, tab, test, type Page } from './fixtures';

/**
 * Feedback 7 (two iPhone screenshots), on a 390×844 phone in Simple mode:
 * - the team list's Raise button stood beside "What X brings", half off the
 *   screen's edge, and next to the Phone button; it belongs in the row with
 *   that person's other actions;
 * - the "Add a feature" panel opened showing only its header, with the
 *   backlog's buttons poking out under it.
 */
test.use({ viewport: { width: 390, height: 844 } });

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    if (sessionStorage.getItem('layout-seeded')) return;
    sessionStorage.setItem('layout-seeded', '1');
    localStorage.setItem('runway.simple', '1');
  });
});

type Box = { x: number; y: number; width: number; height: number };
const overlaps = (a: Box, b: Box) =>
  a.x < b.x + b.width - 1 &&
  b.x < a.x + a.width - 1 &&
  a.y < b.y + b.height - 1 &&
  b.y < a.y + a.height - 1;

const ROLES = ['Operations', 'Marketing', 'Engineer', 'Sales', 'Support', 'Product', 'Finance'];

/** The ready-to-hire card, showing the first role with anyone looking. */
async function readyToHire(page: Page) {
  const hireCard = page.locator('section.card').filter({
    has: page.getByRole('heading', { name: /^Hire Ready to hire/ }),
  });
  const offers = hireCard.getByRole('button', { name: 'Offer' });
  for (const role of ROLES) {
    const chip = hireCard.locator('.chips').getByRole('button', { name: role, exact: true });
    await chip.click();
    await expect(chip).toHaveAttribute('aria-pressed', 'true');
    if (await offers.count()) break;
  }
  return hireCard;
}

/** Hire someone ready now at twice their ask. */
async function hire(page: Page, equity: number) {
  const hireCard = await readyToHire(page);
  await hireCard.getByRole('button', { name: 'Offer' }).first().click();
  const sheet = page.getByRole('dialog', { name: /Offer to/ });
  const salary = sheet.getByLabel(/Salary per month/);
  const value = await salary.inputValue();
  // Well above the ask, so they say yes.
  await salary.fill(
    `${Math.round(Number(value.replace(/[^\d.]/g, '')) * 2)}${value.replace(/[\d.,\s]/g, '')}`,
  );
  if (equity) await sheet.getByLabel(/Equity:/).fill(String(equity));
  await sheet.getByRole('button', { name: 'Make offer (2h)' }).click();
  await expect(sheet.getByText('Accepted:')).toBeVisible();
  await sheet.getByRole('button', { name: 'Done' }).click();
  await expect(sheet).toHaveCount(0);
}

test('each person’s Raise sits in their actions row, on screen and clear of the Phone and tabs', async ({
  page,
}) => {
  await playAsGuest(page);
  await setupFounder(page, {
    name: 'Rhea Layout',
    handle: `rhea_${letters(6)}`,
    company: `Rhea Pay ${letters(5)}`,
    idea: 'Payments for market traders',
    market: /Freetown/,
  });
  await tab(page, 'Company').click();
  await page.getByRole('tab', { name: 'Team' }).click();
  await hire(page, 2);
  await hire(page, 0);
  await hire(page, 1);
  await expect(page.getByRole('heading', { name: /Team · 3/ })).toBeVisible();

  const members = page.locator('li.team-member[data-staff]');
  await expect(members).toHaveCount(3);
  // One with equity, one without.
  await expect(members.filter({ hasText: /· \d+(\.\d+)?% ·/ })).not.toHaveCount(0);
  await expect(members.filter({ hasNotText: /· \d+(\.\d+)?% ·/ })).not.toHaveCount(0);

  for (const width of [390, 360]) {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 740 });
    for (let i = 0; i < 3; i++) {
      const li = members.nth(i);
      const raise = li.getByRole('button', { name: 'Raise', exact: true });
      // The button is in the row with Let go / Let go (no pay).
      const row = li.locator('.team-actions');
      await expect(row.getByRole('button', { name: 'Raise', exact: true })).toBeVisible();
      await expect(row.getByRole('button', { name: 'Let go', exact: true })).toBeVisible();
      await expect(row.getByRole('button', { name: 'Let go (no pay)' })).toBeVisible();
      await raise.evaluate((el) => el.scrollIntoView({ block: 'center' }));
      const b = (await raise.boundingBox())!;
      const vw = page.viewportSize()!;
      expect(b.x, `Raise #${i} left edge at ${width}px`).toBeGreaterThanOrEqual(0);
      expect(b.x + b.width, `Raise #${i} right edge at ${width}px`).toBeLessThanOrEqual(vw.width);
      expect(b.y).toBeGreaterThanOrEqual(0);
      expect(b.y + b.height).toBeLessThanOrEqual(vw.height);
      // Not beside the "What X brings" card: below it.
      const card = li.locator('.hire-brings');
      if (await card.count()) {
        const cb = (await card.boundingBox())!;
        expect(overlaps(b, cb), `Raise #${i} over the card`).toBe(false);
        expect(b.y, `Raise #${i} below the card`).toBeGreaterThanOrEqual(cb.y + cb.height);
      }
      // Clear of the Phone button (and its label) and the tab bar.
      for (const sel of ['.hud-phone', '.nav']) {
        for (const el of await page.locator(sel).all()) {
          if (!(await el.isVisible())) continue;
          const ob = (await el.boundingBox())!;
          expect(overlaps(b, ob), `Raise #${i} under ${sel} at ${width}px`).toBe(false);
        }
      }
      // The row's buttons all stay on screen (they wrap on a narrow phone).
      for (const btn of await row.locator('.btn').all()) {
        const bb = (await btn.boundingBox())!;
        expect(bb.x + bb.width).toBeLessThanOrEqual(vw.width);
      }
    }
  }

  // The ready-to-hire list's Offer is under each candidate's card too.
  await page.setViewportSize({ width: 390, height: 844 });
  const cand = (await readyToHire(page)).locator('li.team-member').first();
  const offer = cand.getByRole('button', { name: 'Offer' });
  await offer.evaluate((el) => el.scrollIntoView({ block: 'center' }));
  const ob = (await offer.boundingBox())!;
  const cb = (await cand.locator('.hire-brings').boundingBox())!;
  expect(ob.y).toBeGreaterThanOrEqual(cb.y + cb.height);
  expect(ob.x + ob.width).toBeLessThanOrEqual(390);
});

test('the Add a feature panel opens tall, shows features to add, and nothing shows under it', async ({
  page,
}) => {
  await playAsGuest(page);
  await setupFounder(page, {
    name: 'Rory Layout',
    handle: `rory_${letters(6)}`,
    company: `Rory Pay ${letters(5)}`,
    idea: 'Payments for market traders',
    market: /Freetown/,
  });
  await tab(page, 'Company').click();
  await page.getByRole('tab', { name: 'Roadmap' }).click();
  // Two features first, so the backlog has buttons that could poke out.
  const sheet = page.getByRole('dialog', { name: 'Add a feature' });
  for (const name of ['Bug bash', 'Onboarding flow']) {
    await page.getByRole('button', { name: 'Add a feature' }).click();
    await sheet.getByRole('button', { name: `Add ${name} to roadmap` }).click();
    await expect(page.getByText(`${name} added to your roadmap.`)).toBeVisible();
    await expect(sheet).toHaveCount(0);
  }
  // Open it from down the page, as in the screenshot.
  await page.locator('.rm-list').last().scrollIntoViewIfNeeded();
  await page.getByRole('button', { name: 'Add a feature' }).click();
  await expect(sheet).toBeVisible();
  const scrollY = await page.evaluate(() => window.scrollY);
  await page.waitForTimeout(500); // the slide-up

  const vh = 844;
  const sb = (await sheet.boundingBox())!;
  // Near full height, down to the bottom edge.
  expect(sb.height).toBeGreaterThan(vh * 0.7);
  expect(Math.round(sb.y + sb.height)).toBeGreaterThanOrEqual(vh - 1);

  // At least one feature to add, whole, inside the panel, without scrolling.
  const first = sheet.locator('.rm-project').first();
  const fb = (await first.boundingBox())!;
  expect(fb.y).toBeGreaterThanOrEqual(sb.y);
  expect(fb.y + fb.height).toBeLessThanOrEqual(vh);
  await expect(first.getByRole('button', { name: /^Add .* to roadmap$/ })).toBeInViewport({
    ratio: 1,
  });
  expect(await page.evaluate(() => window.scrollY)).toBe(scrollY);

  // Nothing from behind on top of it or poking out under it: every point of
  // the panel, and of the screen under it, is the panel (or its backdrop).
  const strays = await page.evaluate(() => {
    const dialog = document.querySelector('[role="dialog"][aria-label="Add a feature"]')!;
    const backdrop = dialog.parentElement!;
    const r = dialog.getBoundingClientRect();
    const out: string[] = [];
    for (let y = Math.max(0, r.top + 2); y < innerHeight; y += 20)
      for (let x = 4; x < innerWidth; x += 40) {
        const el = document.elementFromPoint(x, y);
        if (!el) continue;
        if (y < r.bottom ? dialog.contains(el) : backdrop.contains(el)) continue;
        // Toasts float over everything on purpose.
        if (el.closest('.toasts')) continue;
        out.push(`${x},${Math.round(y)} ${el.tagName}.${el.className}`);
      }
    return out;
  });
  expect(strays).toEqual([]);
});
