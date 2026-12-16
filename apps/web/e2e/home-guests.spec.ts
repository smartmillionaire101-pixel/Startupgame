import { expect, hudMore, letters, playAsGuest, tapPlace, test, type Page } from './fixtures';

/**
 * Player feedback on the home:
 * - "When I invite friends over they are sitting on top of me": every guest
 *   has a spot of their own, apart from you and from each other, and moves
 *   when you go where they are.
 * - "The friends are not leaving my house. I even left and came back, they
 *   are still there": goodbye ends a visit, and so does being out past it.
 * - "Let me have an AI assistant in my house that can decorate for me":
 *   hire the interior designer, see the plan and the price, accept.
 */

async function founder(page: Page) {
  await playAsGuest(page);
  const handle = `hg_${letters(8)}`;
  const status = await page.evaluate(async (h) => {
    const r = await fetch('/api/commands', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-runway': '1' },
      body: JSON.stringify({
        command: {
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
        },
      }),
    });
    return r.status;
  }, handle);
  expect(status).toBe(200);
  await page.reload();
  await expect(page.getByRole('application', { name: /Map of/ })).toBeVisible({ timeout: 30_000 });
}

interface View {
  me: {
    homeGuests: { guests: { personId: string }[] } | null;
    home: { items: unknown[] };
    designer: { job: { status: string; total: number; seed: number } | null } | null;
    loans: { lender: string; monthlyPayment: number; monthsLeft: number }[];
  };
  accounts: { local: { balance: number } };
}
const state = async (page: Page) =>
  ((await page.request.get('/api/state').then((r) => r.json())) as { view: View }).view;

const goHome = async (page: Page) => {
  await tapPlace(page, '[data-place="home"]', 'cycle');
  const scene = page.locator('.home-scene');
  await expect(scene).toBeVisible({ timeout: 20_000 });
  return scene;
};

/** Invite the first `n` people on the list. */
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

/** Everyone's tile and screen centre, once nobody is walking. */
async function settled(page: Page) {
  const scene = page.locator('.home-scene');
  const people = scene.locator('[data-home-avatar], [data-guest]');
  await expect.poll(async () => scene.locator('.is-walking').count(), { timeout: 15_000 }).toBe(0);
  return people.evaluateAll((els) =>
    els.map((e) => {
      const r = e.getBoundingClientRect();
      return {
        id: e.getAttribute('data-guest') ?? 'me',
        tile: e.getAttribute('data-tile') ?? '',
        x: r.x + r.width / 2,
        y: r.y + r.height,
      };
    }),
  );
}

const apart = (ps: { tile: string; x: number; y: number }[]) => {
  expect(new Set(ps.map((p) => p.tile)).size).toBe(ps.length);
  for (let i = 0; i < ps.length; i++)
    for (let j = i + 1; j < ps.length; j++)
      expect(Math.hypot(ps[i]!.x - ps[j]!.x, ps[i]!.y - ps[j]!.y)).toBeGreaterThan(8);
};

test('three friends over: each in a spot of their own, they move for you, and goodbye ends it', async ({
  page,
}) => {
  test.setTimeout(120_000);
  await founder(page);
  const scene = await goHome(page);
  await inviteSome(page, 3);
  let ps = await settled(page);
  expect(ps).toHaveLength(4);
  apart(ps);
  const door = await scene.locator('[data-home-grid]').getAttribute('data-door');
  if (door) for (const p of ps.filter((x) => x.id !== 'me')) expect(p.tile).not.toBe(door);

  // Walk to where a guest is: they get up and go somewhere else.
  const guest = ps.find((p) => p.id !== 'me')!;
  await scene.locator(`rect[data-tile="${guest.tile}"]`).click();
  await expect(scene.locator('[data-home-avatar]')).toHaveAttribute('data-tile', guest.tile, {
    timeout: 10_000,
  });
  ps = await settled(page);
  apart(ps);

  // Say goodbye: ask everyone to leave. They walk out, and the server agrees.
  await scene.locator('[data-action="say-goodbye"]').click();
  const sheet = scene.getByRole('dialog', { name: 'Who’s over' });
  await expect(sheet.locator('[data-guest-row]')).toHaveCount(3);
  await sheet.locator('[data-bye-all]').click();
  await expect(scene.locator('[data-guest]')).toHaveCount(0, { timeout: 10_000 });
  await expect.poll(async () => (await state(page)).me.homeGuests?.guests.length).toBe(0);
  await expect(scene.locator('[data-action="say-goodbye"]')).toHaveCount(0);
});

test('friends over, you go out past their time: home is empty when you come back', async ({
  page,
}) => {
  test.setTimeout(120_000);
  await founder(page);
  let scene = await goHome(page);
  await inviteSome(page, 2);
  apart(await settled(page));
  await scene.getByRole('button', { name: 'Go out', exact: true }).click();
  await expect(scene).toBeHidden();
  // Out for an hour of game time (they see themselves out after half an hour).
  const moved = await page.evaluate(async () => {
    const r = await fetch('/api/dev/clock', {
      method: 'POST',
      headers: { 'x-runway': '1', 'content-type': 'application/json' },
      body: JSON.stringify({ market: 'lagos', minutes: 60 }),
    });
    return r.status;
  });
  expect(moved).toBe(200);
  await expect.poll(async () => (await state(page)).me.homeGuests?.guests.length).toBe(0);
  scene = await goHome(page);
  await page.waitForTimeout(1500);
  await expect(scene.locator('[data-guest]')).toHaveCount(0);
});

test('hire the interior designer: a style and a budget, the plan and its price, accept', async ({
  page,
}) => {
  test.setTimeout(120_000);
  await founder(page);
  const scene = await goHome(page);
  const before = await state(page);
  expect(before.me.home.items).toHaveLength(0);

  await hudMore(scene);
  await scene.getByRole('button', { name: 'Hire a designer' }).click();
  const sheet = scene.getByRole('dialog', { name: 'Interior designer' });
  // Round 11: the style and budget form is behind "Choose it myself".
  await sheet.locator('[data-designer-custom]').click();
  await expect(sheet.locator('[data-designer-step="pick"]')).toBeVisible();
  await sheet.locator('[data-designer-style="afro"]').click();
  await sheet.locator('[data-designer-budget="essentials"]').click();
  await sheet.locator('[data-designer-propose]').click();
  await expect(sheet.locator('[data-designer-step="preview"]')).toBeVisible({ timeout: 10_000 });
  // The designer is over while the job is on.
  await expect(scene.locator('[data-guest^="designer:"]')).toHaveCount(1, { timeout: 10_000 });
  const total = Number(
    await sheet.locator('[data-designer-total]').getAttribute('data-designer-total'),
  );
  expect(total).toBeGreaterThan(0);
  expect(total).toBeLessThan(before.accounts.local.balance);
  expect(await sheet.locator('[data-designer-line]').count()).toBeGreaterThan(5);

  // Another take: a new plan, still within the budget.
  await sheet.locator('[data-designer-reroll]').click();
  await expect(sheet.locator('[data-designer-step="preview"]')).toBeVisible();

  await expect.poll(async () => (await state(page)).me.designer?.job?.seed).toBe(1);
  const quoted = (await state(page)).me.designer!.job!.total;
  await expect(sheet.locator('[data-designer-total]')).toHaveAttribute(
    'data-designer-total',
    String(quoted),
  );
  await sheet.locator('[data-designer-accept]').click();
  await expect(sheet).toBeHidden({ timeout: 10_000 });
  await expect
    .poll(async () => (await state(page)).accounts.local.balance, { timeout: 10_000 })
    .toBe(before.accounts.local.balance - quoted);
  const after = await state(page);
  expect(after.me.home.items.length).toBeGreaterThan(5);
  expect(after.me.designer?.job?.status).toBe('done');
  // Placed in the home: the sofa and the bed stand where they go.
  await expect(scene.locator('[data-furniture="sofa"][data-owned="1"]')).toHaveCount(1);
  await expect(scene.locator('[data-furniture="bed"][data-owned="1"]')).toHaveCount(1);
});

/**
 * Designer luxury ("how can we allow no expense spared for a new founder in
 * Lagos? I need that option"): the budget card shows what you have; paying
 * now fits the plan to it; paying in instalments takes the whole budget for a
 * deposit and the fee today, the rest monthly as a loan in the Bank app.
 */
test('a new founder in Lagos: No expense spared fitted to their cash, or in full on instalments', async ({
  page,
}) => {
  test.setTimeout(150_000);
  await founder(page);
  const scene = await goHome(page);
  const before = await state(page);
  const cash = before.accounts.local.balance;

  await hudMore(scene);
  await scene.getByRole('button', { name: 'Hire a designer' }).click();
  const sheet = scene.getByRole('dialog', { name: 'Interior designer' });
  await sheet.locator('[data-designer-custom]').click();
  await sheet.locator('[data-designer-style="local"]').click();
  const card = sheet.locator('[data-designer-budget="luxury"]');
  await card.click();
  await expect(card.locator('[data-designer-cash]')).toHaveAttribute(
    'data-designer-cash',
    String(cash),
  );
  await expect(card.locator('[data-designer-fit]')).toBeVisible();

  // Pay now: fitted to the cash, fee included.
  await sheet.locator('[data-designer-propose]').click();
  const preview = sheet.locator('[data-designer-step="preview"]');
  await expect(preview).toBeVisible({ timeout: 10_000 });
  await expect(preview.locator('[data-designer-fitted]')).toBeVisible();
  const fitted = Number(
    await preview.locator('[data-designer-total]').getAttribute('data-designer-total'),
  );
  expect(fitted).toBeGreaterThan(0);
  expect(fitted).toBeLessThanOrEqual(cash);
  await preview.locator('[data-designer-decline]').click();

  // In instalments: the whole budget, more than the cash, a deposit and the fee today.
  await hudMore(scene);
  await scene.getByRole('button', { name: 'Hire a designer' }).click();
  await sheet.locator('[data-designer-custom]').click();
  await sheet.locator('[data-designer-style="local"]').click();
  await sheet.locator('[data-designer-budget="luxury"]').click();
  await sheet.locator('[data-designer-pay="instalments"]').click();
  await sheet.locator('[data-designer-propose]').click();
  await expect(preview).toBeVisible({ timeout: 10_000 });
  const total = Number(
    await preview.locator('[data-designer-total]').getAttribute('data-designer-total'),
  );
  expect(total).toBeGreaterThan(cash);
  const monthly = Number(
    await preview.locator('[data-designer-monthly]').getAttribute('data-designer-monthly'),
  );
  expect(monthly).toBeGreaterThan(0);
  await preview.locator('[data-designer-accept]').click();
  await expect(sheet).toBeHidden({ timeout: 10_000 });
  await expect
    .poll(async () => (await state(page)).me.designer?.job?.status, { timeout: 10_000 })
    .toBe('done');
  const after = await state(page);
  expect(after.accounts.local.balance).toBeGreaterThan(0);
  expect(after.accounts.local.balance).toBeLessThan(cash);
  const loan = after.me.loans.find((l) => l.lender.includes('designer instalments'))!;
  expect(loan.monthlyPayment).toBe(monthly);
  expect(loan.monthsLeft).toBe(24);
  await expect(scene.locator('[data-furniture="sofa"][data-owned="1"]')).toHaveCount(1);
});

/**
 * Round 11 ("I'd like to just click on it, let it do designs and give me
 * options, I select the design I want for all floors and pay"): one tap,
 * three designs for the whole home, pick one, pay.
 */
test('the designer shows three designs; pick one and pay', async ({ page }) => {
  test.setTimeout(120_000);
  await founder(page);
  const scene = await goHome(page);
  const before = await state(page);

  await hudMore(scene);
  await scene.getByRole('button', { name: 'Hire a designer' }).click();
  const sheet = scene.getByRole('dialog', { name: 'Interior designer' });
  await expect(sheet.locator('[data-designer-step="start"]')).toBeVisible();
  await sheet.locator('[data-designer-three]').click();
  const options = sheet.locator('[data-designer-option]');
  await expect(options).toHaveCount(3, { timeout: 10_000 });
  // Nothing bought yet.
  expect((await state(page)).accounts.local.balance).toBe(before.accounts.local.balance);
  await options.nth(1).click();
  const preview = sheet.locator('[data-designer-step="preview"]');
  await expect(preview).toBeVisible({ timeout: 10_000 });
  // Back to the three, and on to another.
  await preview.locator('[data-designer-back]').click();
  await expect(options).toHaveCount(3);
  await options.nth(0).click();
  await expect(preview).toBeVisible({ timeout: 10_000 });
  const quoted = Number(
    await preview.locator('[data-designer-total]').getAttribute('data-designer-total'),
  );
  expect(quoted).toBeGreaterThan(0);
  await preview.locator('[data-designer-accept]').click();
  await expect(sheet).toBeHidden({ timeout: 10_000 });
  await expect
    .poll(async () => (await state(page)).me.designer?.job?.status, { timeout: 10_000 })
    .toBe('done');
});

test('a plan waiting from before: the designer opens on its start, the plan a tap away', async ({
  page,
}) => {
  test.setTimeout(120_000);
  await founder(page);
  const scene = await goHome(page);
  await hudMore(scene);
  await scene.getByRole('button', { name: 'Hire a designer' }).click();
  const sheet = scene.getByRole('dialog', { name: 'Interior designer' });
  await sheet.locator('[data-designer-custom]').click();
  await sheet.locator('[data-designer-style="afro"]').click();
  await sheet.locator('[data-designer-budget="essentials"]').click();
  await sheet.locator('[data-designer-propose]').click();
  await expect(sheet.locator('[data-designer-step="preview"]')).toBeVisible({ timeout: 10_000 });
  await sheet.getByRole('button', { name: 'Close' }).click();
  await expect(sheet).toBeHidden();

  await hudMore(scene);
  await scene.getByRole('button', { name: 'Hire a designer' }).click();
  await expect(sheet.locator('[data-designer-step="start"]')).toBeVisible();
  await expect(sheet.locator('[data-designer-three]')).toBeVisible();
  await sheet.locator('[data-designer-last]').click();
  await expect(sheet.locator('[data-designer-step="preview"]')).toBeVisible();
});
