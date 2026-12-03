import { expect, openMoney, test } from './fixtures';
import { PHONE, shot, state, command, founder } from './founder-exits-helpers';

/**
 * Founder exits: money put in without shares is a founder loan, repaid with “Repay me” in Money → Finance.
 * FEXITS_SHOTS=<dir> saves phone screenshots (390×844 at 2×).
 */
test.use(PHONE);

test('a founder is repaid a founder loan from Money → Finance', async ({ page }) => {
  test.slow();
  const id = await founder(page, 'Lola Lender', 'Loanly');
  const savings = (await state(page)).accounts.local.balance as number;
  const lent = Math.floor(savings / 2 / 100) * 100;
  await command(page, { type: 'company.inject', companyId: id, amount: lent });
  await page.reload();
  await openMoney(page);
  await page.getByRole('tab', { name: 'Finance' }).click();
  const card = page.locator('[data-founder-loan]');
  await expect(card).toHaveAttribute('data-founder-loan', String(lent));
  await card.getByRole('button', { name: 'All it can' }).click();
  await shot(page, '4-repay-loan', page.locator('.loan-card'));
  await card.locator('[data-repay-me]').click();
  await expect(page.getByText('Founder loan repaid.')).toBeVisible();
  const v = await state(page);
  const owed = v.companies[0].founderFinance.founderLoans.find(
    (x: { founderId: string }) => x.founderId === v.me.id,
  )?.owed;
  expect(owed ?? 0).toBeLessThan(lent);
  expect(v.accounts.local.balance).toBeGreaterThan(savings - lent);
});
