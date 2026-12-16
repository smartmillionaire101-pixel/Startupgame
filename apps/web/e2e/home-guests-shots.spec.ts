import { expect, hudMore, letters, playAsGuest, tapPlace, test, type Page } from './fixtures';

/**
 * Screenshots for the home feedback round (guests apart, guests gone, the
 * interior designer), in 3D and in Lite, on a 390×844 phone at 2×.
 * HOME_GUESTS_SHOTS=<dir> turns them on (they're skipped otherwise).
 */
const SHOTS = process.env.HOME_GUESTS_SHOTS;
test.skip(!SHOTS, 'screenshots only (HOME_GUESTS_SHOTS=<dir>)');
test.use({
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 2,
  launchOptions: { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] },
});

const shot = (page: Page, name: string) => page.screenshot({ path: `${SHOTS}/${name}.png` });

async function founder(page: Page) {
  await playAsGuest(page);
  const handle = `gs_${letters(8)}`;
  const status = await page.evaluate(async (h) => {
    const post = (command: unknown) =>
      fetch('/api/commands', {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-runway': '1' },
        body: JSON.stringify({ command }),
      }).then((r) => r.status);
    const made = await post({
      type: 'player.create',
      handle: h,
      name: 'Gina Guests',
      role: 'founder',
      backgroundId: 'f-engineer',
      market: 'lagos',
      gender: 'female',
      company: {
        name: `Nest ${h.slice(3)}`,
        industry: 'fintech',
        revenueModel: 'subscription',
        idea: 'Payments for market traders',
        incorporation: 'local',
      },
    });
    return made;
  }, handle);
  expect(status).toBe(200);
}

/** Into the home, in 3D or Lite (a new session that starts at home). */
async function home(page: Page, mode: '3d' | 'lite') {
  await page.evaluate((m) => {
    localStorage.setItem('runway.mapQuality', m);
    if (m === '3d') localStorage.setItem('runway.hq', '1');
    localStorage.setItem('runway.startAtHome', '1');
    sessionStorage.clear();
    sessionStorage.setItem('rw_dev', '1');
  }, mode);
  await page.reload();
  const scene = page.locator('.home-scene');
  await expect(scene).toBeVisible({ timeout: 60_000 });
  if (mode === '3d') await expect(scene).toHaveClass(/is-3d/, { timeout: 60_000 });
  return scene;
}

async function inviteSome(page: Page, n: number) {
  const scene = page.locator('.home-scene');
  for (let i = 0; i < n; i++) {
    await hudMore(scene);
    await scene.getByRole('button', { name: 'Invite', exact: true }).click();
    const sheet = scene.getByRole('dialog', { name: 'Invite someone over' });
    await sheet.locator('[data-invite]').nth(i).click();
    await expect(sheet).toBeHidden();
  }
  await expect(scene.locator('[data-guest]')).toHaveCount(n, { timeout: 10_000 });
}

const still = async (page: Page) => {
  await expect
    .poll(async () => page.locator('.home-scene .is-walking').count(), { timeout: 90_000 })
    .toBe(0);
  await page.waitForTimeout(1500);
};

const closeHud = async (page: Page) => {
  const more = page.locator('[data-hud-rail]:visible [data-hud-more]').last();
  if ((await more.getAttribute('aria-expanded')) === 'true') await more.click();
};

for (const mode of ['3d', 'lite'] as const)
  test(`guests seated apart from you, then gone (${mode})`, async ({ page }) => {
    test.setTimeout(300_000);
    await founder(page);
    // A sofa to sit on.
    await page.evaluate(() =>
      fetch('/api/commands', {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-runway': '1' },
        body: JSON.stringify({ command: { type: 'home.buy', itemId: 'sofa-2' } }),
      }),
    );
    const scene = await home(page, mode);
    // You sit on the sofa first.
    await scene.locator('[data-obj="sofa"]').click();
    await scene.locator('[data-verb="sit"]').click();
    await still(page);
    await inviteSome(page, 3);
    await closeHud(page);
    await still(page);
    await shot(page, `guests-${mode}-before`);
    // You get up and go where a guest stands: they move.
    await page.locator('.rest-chip').getByRole('button', { name: 'Get up' }).click();
    const standing = scene.locator('[data-guest][data-pose="stand"]').first();
    const box = (await standing.boundingBox())!;
    await page.mouse.click(box.x + box.width / 2, box.y + box.height - 2);
    await page.waitForTimeout(800);
    await still(page);
    await shot(page, `guests-${mode}-after`);
    await scene.locator('[data-action="say-goodbye"]').click();
    const sheet = scene.getByRole('dialog', { name: 'Who’s over' });
    await shot(page, `guests-${mode}-goodbye-sheet`);
    await sheet.locator('[data-bye-all]').click();
    // (Software WebGL draws a few frames a second: walking out takes a while.)
    await expect(scene.locator('[data-guest]')).toHaveCount(0, { timeout: 90_000 });
    await page.waitForTimeout(1500);
    await shot(page, `guests-${mode}-empty`);
  });

test('the interior designer: pick, preview, result in 3D and in Lite', async ({ page }) => {
  test.setTimeout(400_000);
  await founder(page);
  let scene = await home(page, '3d');
  await shot(page, 'designer-0-before-3d');
  await hudMore(scene);
  await scene.getByRole('button', { name: 'Hire a designer' }).click();
  const sheet = scene.getByRole('dialog', { name: 'Interior designer' });
  await sheet.locator('[data-designer-custom]').click();
  await sheet.locator('[data-designer-style="afro"]').click();
  await sheet.locator('[data-designer-budget="comfort"]').click();
  await shot(page, 'designer-1-pick');
  await sheet.locator('[data-designer-propose]').click();
  await expect(sheet.locator('[data-designer-step="preview"]')).toBeVisible({ timeout: 15_000 });
  await page.waitForTimeout(1500);
  await shot(page, 'designer-2-preview');
  await sheet.locator('[data-designer-preview]').click();
  await expect(scene.locator('[data-designer-previewing]')).toBeVisible();
  await page.waitForTimeout(4000);
  await shot(page, 'designer-3-preview-in-home-3d');
  await scene.locator('[data-designer-previewing] [data-designer-accept]').click();
  await expect(scene.locator('[data-designer-previewing]')).toBeHidden({ timeout: 15_000 });
  await page.waitForTimeout(4000);
  await shot(page, 'designer-4-result-3d');
  // Lite: from the map (a new session).
  await page.evaluate(() => {
    localStorage.setItem('runway.mapQuality', 'lite');
    localStorage.setItem('runway.startAtHome', '0');
  });
  await page.reload();
  await expect(page.getByRole('application', { name: /Map of/ })).toBeVisible({ timeout: 60_000 });
  await tapPlace(page, '[data-place="home"]', 'cycle');
  scene = page.locator('.home-scene');
  await expect(scene).toBeVisible({ timeout: 30_000 });
  await page.waitForTimeout(2000);
  await shot(page, 'designer-5-result-lite');
});
