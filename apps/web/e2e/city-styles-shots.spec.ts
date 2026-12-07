import { expect, hudMore, letters, playAsGuest, test, type Page } from './fixtures';

/**
 * Screenshots for "give each city its own style": the designer's picker
 * showing the city's own card, and the home it furnishes in that style at
 * "Comfortable", in 3D on a 390×844 phone at 2×.
 * CITY_STYLES_SHOTS=<dir> turns them on (they're skipped otherwise).
 */
const SHOTS = process.env.CITY_STYLES_SHOTS;
/** essentials | comfort | premium | luxury (default comfort). */
const BUDGET = process.env.CITY_STYLES_BUDGET ?? 'comfort';
test.skip(!SHOTS, 'screenshots only (CITY_STYLES_SHOTS=<dir>)');
test.use({
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 2,
  launchOptions: { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] },
});

const shot = (page: Page, name: string) => page.screenshot({ path: `${SHOTS}/${name}.png` });

async function founder(page: Page, market: string) {
  await playAsGuest(page);
  const handle = `cs_${letters(8)}`;
  const status = await page.evaluate(
    async ({ h, market }) =>
      fetch('/api/commands', {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-runway': '1' },
        body: JSON.stringify({
          command: {
            type: 'player.create',
            handle: h,
            name: 'Sam Styles',
            role: 'founder',
            backgroundId: 'f-engineer',
            market,
            gender: 'female',
            company: {
              name: `Home ${h.slice(3)}`,
              industry: 'fintech',
              revenueModel: 'subscription',
              idea: 'Payments for small shops',
              incorporation: 'local',
            },
          },
        }),
      }).then((r) => r.status),
    { h: handle, market },
  );
  expect(status).toBe(200);
}

/**
 * The top budgets cost more than a new founder has, so for those the founder
 * gets there the way a player would: the company reaches Series A and they
 * sell 20% of their shares in a secondary.
 */
async function cashOut(page: Page) {
  const st = await (await page.request.get('/api/state', { headers: { 'x-runway': '1' } })).json();
  const companyId = st.view.companies[0].id as string;
  const sc = await page.request.post('/api/dev/scenario', {
    headers: { 'x-runway': '1' },
    data: { companyId, scenario: 'series-a' },
  });
  expect(sc.status(), await sc.text()).toBe(200);
  const r = await page.request.post('/api/commands', {
    headers: { 'x-runway': '1' },
    data: { command: { type: 'exit.secondary', companyId, pctBps: 2000, buyerKind: 'fund' } },
  });
  expect(r.status(), await r.text()).toBe(200);
}

async function home3d(page: Page) {
  await page.evaluate(() => {
    localStorage.setItem('runway.mapQuality', '3d');
    localStorage.setItem('runway.hq', '1');
    localStorage.setItem('runway.startAtHome', '1');
    sessionStorage.clear();
    sessionStorage.setItem('rw_dev', '1');
  });
  await page.reload();
  const scene = page.locator('.home-scene');
  await expect(scene).toBeVisible({ timeout: 60_000 });
  await expect(scene).toHaveClass(/is-3d/, { timeout: 60_000 });
  return scene;
}

for (const market of [
  'lagos',
  'nairobi',
  'accra',
  'freetown',
  'kigali',
  'johannesburg',
  'cairo',
  'dubai',
  'london',
  'san-francisco',
])
  test(`the city's own style: ${market}`, async ({ page }) => {
    test.setTimeout(300_000);
    await founder(page, market);
    if (BUDGET === 'premium' || BUDGET === 'luxury') await cashOut(page);
    const scene = await home3d(page);
    await hudMore(scene);
    await scene.getByRole('button', { name: 'Hire a designer' }).click();
    const sheet = scene.getByRole('dialog', { name: 'Interior designer' });
    const card = sheet.locator('[data-designer-style="local"]');
    await card.click();
    await sheet.locator(`[data-designer-budget="${BUDGET}"]`).click();
    await card.scrollIntoViewIfNeeded();
    await page.waitForTimeout(500);
    await shot(page, `${market}-${BUDGET}-1-picker`);
    await sheet.locator('[data-designer-propose]').click();
    await expect(sheet.locator('[data-designer-step="preview"]')).toBeVisible({ timeout: 15_000 });
    await sheet.locator('[data-designer-step="preview"] [data-designer-accept]').click();
    await expect(sheet).toBeHidden({ timeout: 15_000 });
    // The designer walks about; give the room time to settle.
    await page.waitForTimeout(6000);
    await shot(page, `${market}-${BUDGET}-2-result-3d`);
  });
