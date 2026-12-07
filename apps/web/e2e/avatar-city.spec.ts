import { expect, letters, playAsGuest, setupFounder, test, type Page } from './fixtures';

/**
 * Player feedback: "my avatar is the same only when I'm in the house. It's
 * default when I'm in the city." A look made in Me → Edit my look (a dark
 * skin tone, an afro, a red top) is the one you wear everywhere: on foot in
 * the 3D city (the full person, as the rooms draw you: your own hair, not the
 * crowd's), seated on your bike, dressed anew while on the map (no reload),
 * at home, and on the Lite map.
 *
 * The 3D views are read through their test hooks (`__city3d.actors.avatarInfo`,
 * `__home3d.me`): the look they were given, and the colours actually drawn.
 */
test.use({
  viewport: { width: 390, height: 844 },
  launchOptions: { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] },
});

const SKIN = '#5c3a21';
const RED = '#dc2626';
const BLUE = '#2563eb';

interface Drawn {
  look: { skin: string; hair: string; hairStyle: string; top: string };
  where: 'on-foot' | 'seated';
  model: boolean;
  colours: string[];
  ownHead: boolean;
  hairDrawn?: string | null;
  kitHair?: boolean | null;
}
type City3d = { actors: { avatarInfo(): Drawn; setRide(spec: unknown): void } };
type Home3d = { me(): { look: Drawn['look']; hairDrawn: string | null; colours: string[] } | null };

const drawn = (page: Page) =>
  page.evaluate(
    () => (window as unknown as { __city3d?: City3d }).__city3d?.actors.avatarInfo() ?? null,
  );
const atHome = (page: Page) =>
  page.evaluate(() => (window as unknown as { __home3d?: Home3d }).__home3d?.me() ?? null);

/** Pick `want` in a creator row (unless it's already on). */
async function pick(dialog: ReturnType<Page['getByRole']>, group: string, want: string) {
  const option = dialog
    .getByRole('group', { name: group, exact: true })
    .locator(`button[data-value="${want}"]`);
  if ((await option.getAttribute('aria-pressed')) !== 'true') await option.click();
  await expect(option).toHaveAttribute('aria-pressed', 'true');
}

test('your look in the 3D city, on your bike, at home and on the Lite map', async ({ page }) => {
  test.setTimeout(300_000);
  await page.addInitScript(() => {
    try {
      // The 3D city (the fixtures pick Lite), until the spec asks for Lite.
      if (sessionStorage.getItem('e2e.lite') !== '1')
        localStorage.setItem('runway.mapQuality', '3d');
    } catch {
      /* storage blocked */
    }
  });
  await playAsGuest(page);
  await setupFounder(page, {
    name: 'Amara Look',
    handle: `amara_${letters(6)}`,
    company: `Afro Ledger ${letters(5)}`,
    idea: 'Payments for salons',
    gender: 'female',
  });
  const map = page.getByRole('application', { name: /Map of Lagos/ });
  await expect(map).toBeVisible({ timeout: 30_000 });

  // ---- Me → Edit my look: a dark skin tone, an afro, a red top.
  await page.getByRole('button', { name: 'Me', exact: true }).click();
  await page.getByRole('button', { name: 'Edit my look' }).click();
  const edit = page.getByRole('dialog', { name: 'Edit my look' });
  await pick(edit, 'Skin tone', SKIN);
  await edit.getByRole('tab', { name: 'Hair' }).click();
  await pick(edit, 'Hairstyle', 'afro');
  await edit.getByRole('tab', { name: 'Top' }).click();
  await pick(edit, 'Top colour', RED);
  await edit.getByRole('button', { name: 'Save my look' }).click();
  await expect(edit).toBeHidden();
  await expect(page.locator('.toasts')).toContainText('Look saved.');

  // ---- The 3D city: you on foot, the full person with your own afro.
  await page.getByRole('button', { name: 'City', exact: true }).click();
  await expect(map).toHaveAttribute('data-map3d', 'ready', { timeout: 60_000 });
  await expect
    .poll(() => drawn(page), { timeout: 60_000 })
    .toMatchObject({
      where: 'on-foot',
      model: true,
      ownHead: true,
      hairDrawn: 'afro',
      look: { skin: SKIN, hairStyle: 'afro', top: RED },
    });
  expect((await drawn(page))!.colours).toEqual(expect.arrayContaining([SKIN, RED]));

  // ---- On your bike: the seated you wears it too (your afro, not the kit's hair).
  await page.evaluate(() =>
    (window as unknown as { __city3d: City3d }).__city3d.actors.setRide({
      id: 'my-bike',
      body: '#0ea5e9',
      accent: '#111827',
      len: 0.3,
      wid: 0.12,
      h: 11,
      extra: 'rider',
    }),
  );
  await expect
    .poll(() => drawn(page), { timeout: 60_000 })
    .toMatchObject({ where: 'seated', model: true, ownHead: true, kitHair: false });
  expect((await drawn(page))!.colours).toEqual(expect.arrayContaining([SKIN, RED]));
  await page.evaluate(() =>
    (window as unknown as { __city3d: City3d }).__city3d.actors.setRide(null),
  );

  // ---- Dressed anew while on the map (as the wardrobe does): you change, no reload.
  const me = (
    (await page.request.get('/api/state').then((r) => r.json())) as {
      view: { me: { appearance: Record<string, string> } };
    }
  ).view.me;
  const put = await page.request.post('/api/commands', {
    headers: { 'x-runway': '1' },
    data: {
      command: { type: 'player.appearance', appearance: { ...me.appearance, topColor: BLUE } },
    },
  });
  expect(put.ok()).toBe(true);
  await expect
    .poll(async () => (await drawn(page))?.colours ?? [], { timeout: 30_000 })
    .toContain(BLUE);
  expect(await drawn(page)).toMatchObject({
    where: 'on-foot',
    hairDrawn: 'afro',
    look: { skin: SKIN, hairStyle: 'afro', top: BLUE },
  });

  // ---- Home (3D): the same look.
  const home = map.locator('[data-label="home"]');
  await expect(home).toBeAttached({ timeout: 30_000 });
  await home.dispatchEvent('pointerdown', { pointerId: 1, clientX: 10, clientY: 10 });
  await home.dispatchEvent('pointerup', { pointerId: 1, clientX: 10, clientY: 10 });
  await map.locator('[data-badge-card="home"]').getByRole('button', { name: 'Go' }).click();
  const chooser = page.getByRole('dialog', { name: 'How do you want to get there?' });
  if (await chooser.isVisible().catch(() => false))
    await chooser.locator('[data-mode="skip"]').dispatchEvent('click');
  await expect(page.locator('.home-scene')).toBeVisible({ timeout: 30_000 });
  await expect
    .poll(() => atHome(page), { timeout: 60_000 })
    .toMatchObject({ hairDrawn: 'afro', look: { skin: SKIN, hairStyle: 'afro', top: BLUE } });
  expect((await atHome(page))!.colours).toEqual(expect.arrayContaining([SKIN, BLUE]));

  // ---- The Lite map: your figure (and its picture) in the same look.
  await page.evaluate(() => {
    sessionStorage.setItem('e2e.lite', '1');
    localStorage.setItem('runway.mapQuality', 'lite');
  });
  await page.reload();
  const lite = page.getByRole('application', { name: /Map of Lagos/ });
  await expect(lite).toBeVisible({ timeout: 30_000 });
  const fig = lite.locator('g.city-avatar [data-hair]').first();
  await expect(fig).toHaveAttribute('data-hair', 'afro');
  await expect(fig).toHaveAttribute('data-skin', SKIN);
  await expect(fig).toHaveAttribute('data-top', BLUE);
});
