import { expect, letters, playAsGuest, setupFounder, tab, test, type Page } from './fixtures';

/**
 * Feedback 7 screenshots: the team list (Raise beside the card) and the
 * "Add a feature" sheet, in Simple mode on a 390×844 phone at dpr 2.
 * FB7_SHOTS=<dir> saves them; without it the spec is skipped.
 */
const dir = process.env.FB7_SHOTS;
test.skip(!dir, 'FB7_SHOTS not set');
test.use({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });

async function hire(page: Page, role: string, equity: number) {
  const hireCard = page.locator('section.card').filter({
    has: page.getByRole('heading', { name: /^Hire Ready to hire/ }),
  });
  const offers = hireCard.getByRole('button', { name: 'Offer' });
  for (const r of [role, 'Operations', 'Marketing', 'Engineer', 'Sales', 'Support', 'Product']) {
    await hireCard.locator('.chips').getByRole('button', { name: r, exact: true }).click();
    await page.waitForTimeout(150);
    if (await offers.count()) break;
  }
  await offers.first().click();
  const sheet = page.getByRole('dialog', { name: /Offer to/ });
  const salary = sheet.getByLabel(/Salary per month/);
  const ask = Number((await salary.inputValue()).replace(/[^\d.]/g, ''));
  const unit = (await salary.inputValue()).replace(/[\d.,\s]/g, '');
  await salary.fill(`${Math.round(ask * 2)}${unit}`);
  if (equity) await sheet.getByLabel(/Equity:/).fill(String(equity));
  await sheet.getByRole('button', { name: /Make offer|Raise the offer/ }).click();
  await sheet.getByRole('button', { name: /Done|Walk away/ }).click();
}

test('feedback 7 shots', async ({ page }) => {
  test.setTimeout(180_000);
  await page.addInitScript((simple) => {
    if (sessionStorage.getItem('fb7-seeded')) return;
    sessionStorage.setItem('fb7-seeded', '1');
    localStorage.setItem('runway.simple', simple);
    localStorage.setItem('runway.hudSeen', '0');
  }, process.env.FB7_SIMPLE ?? '1');
  await playAsGuest(page);
  await setupFounder(page, {
    name: 'Fern Shots',
    handle: `fern_${letters(6)}`,
    company: `Fern Pay ${letters(5)}`,
    idea: 'Payments for market traders',
    market: /Accra/,
  });
  await tab(page, 'Company').click();
  await page.getByRole('tab', { name: 'Team' }).click();
  await hire(page, 'Operations', 2);
  await hire(page, 'Marketing', 0);
  await hire(page, 'Engineer', 1);
  const list = page.locator('section.card').filter({
    has: page.getByRole('heading', { name: /Team · / }),
  });
  await list.locator('ul.list > li').first().scrollIntoViewIfNeeded();
  await page.screenshot({ path: `${dir}/team-list-top.png` });
  await list
    .locator('ul.list > li')
    .nth(1)
    .evaluate((el) => el.scrollIntoView({ block: 'center' }));
  await page.screenshot({ path: `${dir}/team-list-mid.png` });
  await list
    .locator('ul.list > li')
    .last()
    .evaluate((el) => el.scrollIntoView({ block: 'end' }));
  await page.screenshot({ path: `${dir}/team-list-end.png` });
  await list.getByRole('button', { name: 'Raise', exact: true }).last().click();
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${dir}/raise-sheet.png` });
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Choose an AI co-founder' }).click();
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${dir}/ai-cofounder-sheet.png` });
  await page.keyboard.press('Escape');

  await page.getByRole('tab', { name: 'Roadmap' }).click();
  await page.getByRole('button', { name: 'Add a feature' }).click();
  const sheet = page.getByRole('dialog', { name: 'Add a feature' });
  await sheet.getByRole('button', { name: 'Add Bug bash to roadmap' }).click();
  await page.getByRole('button', { name: 'Add a feature' }).click();
  await sheet.getByRole('button', { name: 'Add Onboarding flow to roadmap' }).click();
  await page.mouse.wheel(0, 900);
  await page.getByRole('button', { name: 'Add a feature' }).click();
  await expect(sheet).toBeVisible();
  await page.waitForTimeout(600);
  await page.screenshot({ path: `${dir}/add-feature-sheet.png` });
  console.log(
    await page.evaluate(() => {
      const q = (s: string) => document.querySelector(s)!.getBoundingClientRect();
      const st = getComputedStyle(document.querySelector('.sheet')!);
      return JSON.stringify({
        vh: innerHeight,
        sheet: q('.sheet'),
        head: q('.sheet-head'),
        p: q('.sheet-body > p'),
        ul: q('.sheet-body > ul'),
        bd: q('.sheet-backdrop'),
        maxH: st.maxHeight,
        navh: getComputedStyle(document.documentElement).getPropertyValue('--nav-h'),
        anc: (() => {
          const out: string[] = [];
          for (
            let e = document.querySelector('.sheet-backdrop')!.parentElement;
            e;
            e = e.parentElement
          ) {
            const c = getComputedStyle(e);
            out.push(
              `${e.tagName}.${e.className} t=${c.transform} f=${c.filter} bf=${c.backdropFilter} wc=${c.willChange} ct=${c.contain} ctype=${c.containerType} z=${c.zIndex} pos=${c.position} ov=${c.overflow}`,
            );
          }
          return out;
        })(),
      });
    }),
  );
});
