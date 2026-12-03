import { expect, openMoney, test } from './fixtures';
import { PHONE, shot, scenario, founder } from './founder-exits-helpers';

/**
 * Founder exits: Money → Fundraising explains the valuation and what would raise it.
 * FEXITS_SHOTS=<dir> saves phone screenshots (390×844 at 2×).
 */
test.use(PHONE);

test('a founder sees why their valuation is what it is', async ({ page }) => {
  test.slow();
  const id = await founder(page, 'Val Uation', 'Valco');
  await scenario(page, id, 'series-a');
  await page.reload();
  await openMoney(page);
  await page.getByRole('tab', { name: 'Fundraising' }).click();
  // Folded on the first screen: one tap opens it.
  const fold = page.locator('[data-fold="valuation"]');
  await fold.locator('summary').click();
  const card = page.locator('[data-valuation-drivers]');
  await expect(card).toBeVisible();
  await expect(card).toContainText('Revenue:');
  await expect(card).toContainText('What would raise it');
  await shot(page, '7-valuation-drivers', fold);
});
