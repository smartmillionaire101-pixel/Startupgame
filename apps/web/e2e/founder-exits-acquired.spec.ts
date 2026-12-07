import { expect, tab, test } from './fixtures';
import {
  PHONE,
  shot,
  state,
  command,
  scenario,
  companyTab,
  founder,
  second,
} from './founder-exits-helpers';

/**
 * Founder exits: a founder acquires a company in their city, then sees it at the top of Company, runs it and merges it in.
 * FEXITS_SHOTS=<dir> saves phone screenshots (390×844 at 2×).
 */
test.use(PHONE);

test('a founder acquires a company, then sees and runs it from Company', async ({
  page,
  browser,
}) => {
  test.slow();
  const buyerId = await founder(page, 'Bea Buyer', 'Buyco');
  await scenario(page, buyerId, 'series-a');
  const b = await second(browser);
  const targetId = await founder(b.page, 'Tom Target', 'Targetly');
  await command(page, {
    type: 'acquire.propose',
    buyerCompanyId: buyerId,
    targetCompanyId: targetId,
    price: 20_000_000,
    retention: 0,
  });
  const deal = ((await state(b.page)).deals as { id: string; terms: { kind: string } }[]).find(
    (d) => d.terms.kind === 'acquisition',
  )!;
  await command(b.page, { type: 'deal.act', dealId: deal.id, action: 'accept' });
  await b.ctx.close();

  await page.reload();
  await tab(page, 'Company').click();
  const sw = page.locator('[data-company-switch]');
  await expect(sw).toBeVisible();
  await sw.getByRole('button', { name: /Targetly/ }).click();
  const card = page.locator(`[data-subsidiary="${targetId}"]`);
  await expect(card).toBeVisible();
  await expect(card).toContainText('You bought');
  await shot(page, '3-acquired-subsidiary');
  // Manage it: its team, then merge it in.
  await companyTab(page, 'Team').click();
  await expect(page.locator('[data-company-panel]')).toBeVisible();
  await card.getByRole('button', { name: /^Merge into/ }).click();
  await card.getByRole('button', { name: 'Merge it in' }).click();
  await expect(page.getByText(/is now part of/)).toBeVisible();
  await expect(page.locator('[data-company-switch]')).toHaveCount(0);
  const v = await state(page);
  expect(v.companies.filter((c: { status: string }) => c.status === 'active').length).toBe(1);
});
