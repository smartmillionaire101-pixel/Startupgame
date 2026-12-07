import { expect, tab, test } from './fixtures';
import { PHONE, shot, state, scenario, companyTab, founder } from './founder-exits-helpers';

/**
 * Founder exits: a founder receives an acquisition offer in Company → Sell, accepts it and sees the payout and their exit.
 * FEXITS_SHOTS=<dir> saves phone screenshots (390×844 at 2×).
 */
test.use(PHONE);

test('a founder receives an acquisition offer, accepts it and sees the payout', async ({
  page,
}) => {
  test.slow();
  const id = await founder(page, 'Sidi Seller', 'Alafia');
  await scenario(page, id, 'offer');
  await page.reload();
  await tab(page, 'Company').click();
  await companyTab(page, 'Sell').click();
  const sell = page.locator(`[data-sell="${id}"]`);
  await expect(sell).toBeVisible();
  const offer = sell.locator('[data-offer]').first();
  await expect(offer).toBeVisible();
  await expect(offer.locator('[data-you-get]')).toContainText('£');
  await offer.getByRole('button', { name: 'Who gets what' }).click();
  // Your own line first, never a raw id.
  await expect(offer.locator('tr.is-you').first()).toContainText('You');
  await expect(offer).not.toContainText('sec:');
  await shot(page, '1-sell-offer', offer);
  const before = (await state(page)).accounts.local.balance as number;
  await offer.getByRole('button', { name: 'Accept and sell' }).click();
  await offer.getByRole('button', { name: /^Sell .* for / }).click();
  await expect(page.getByText('Accepted.').first()).toBeVisible();
  // The fund on the cap table votes yes; the sale closes and the money is the founder's.
  await expect
    .poll(async () => (await state(page)).companies[0].status, { timeout: 15_000 })
    .toBe('acquired');
  const v = await state(page);
  expect(v.accounts.local.balance).toBeGreaterThan(before);
  expect(v.exits[0].companyId).toBe(id);
  await page.reload();
  await tab(page, 'Company').click();
  await expect(page.getByText('Your exits')).toBeVisible();
  await expect(page.getByText(/Sold for .* You got/)).toBeVisible();
  await shot(page, '2-sold-payout');
});
