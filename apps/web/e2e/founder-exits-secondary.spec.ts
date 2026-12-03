import { expect, openMoney, tab, test } from './fixtures';
import { PHONE, shot, state, scenario, companyTab, founder } from './founder-exits-helpers';

/**
 * Founder exits: a Series A founder sells 20% of their shares in a secondary at a fair, explained price.
 * FEXITS_SHOTS=<dir> saves phone screenshots (390×844 at 2×).
 */
test.use(PHONE);

test('a Series A founder sells a secondary at a fair, explained price', async ({ page }) => {
  test.slow();
  const id = await founder(page, 'Sam Secondary', 'Shareco');
  await scenario(page, id, 'series-a');
  await page.reload();
  // The wealth card marks the stake at the last round price and says what a secondary pays.
  await openMoney(page);
  await page.getByRole('tab', { name: 'Exit' }).click();
  await expect(page.getByText(/^Secondary at £[\d.,]+\/share$/).first()).toBeVisible();
  await shot(page, '5a-wealth-secondary-offer', page.locator('.wealth-card').first());
  await tab(page, 'Company').click();
  await companyTab(page, 'Sell').click();
  const sec = page.locator(`[data-secondary="${id}"]`);
  await expect(sec).toBeVisible();
  await expect(sec.locator('[data-secondary-terms]')).toContainText('the last round price');
  await sec.getByRole('radio', { name: '20%' }).click();
  await shot(page, '5-secondary', sec);
  const before = await state(page);
  await sec.getByRole('button', { name: /^Sell 20% of your shares/ }).click();
  await expect(page.getByText('Sold. The money is in your account.')).toBeVisible();
  const after = await state(page);
  expect(after.accounts.local.balance).toBeGreaterThan(before.accounts.local.balance);
  const mine = (v: typeof after) =>
    v.companies[0].capTable.rows.find((r: { holderId: string }) => r.holderId === v.me.id).shares;
  expect(mine(after)).toBeLessThan(mine(before));
  // The wealth card: realised cash, and the secondary price beside the mark.
  await openMoney(page);
  await page.getByRole('tab', { name: 'Exit' }).click();
  await expect(page.locator('[data-wealth="realised"]').first()).not.toContainText('£0 received');
  await shot(page, '6-wealth-after-secondary', page.locator('.wealth-card').first());
});
