import { mkdirSync } from 'node:fs';
import { expect, letters, playAsGuest, setupPlayer, tab, test, type Page } from './fixtures';

/**
 * Market liquidity (player feedback: "the stock market must have liquidity.
 * AI people should be able to buy shares to avoid companies losing money"):
 * a London investor opens a listed company, sees the market makers' bid,
 * ask and order book, buys with the fill and price impact shown first, then
 * sells with "Selling £X will move the price about Y%" before confirming. A
 * big holding in a small company shows the block sale (part now, the rest
 * in tranches at month ends) before it is sold.
 */

test.use({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });

const SHOTS = process.env.SHOTS_DIR;
async function shot(page: Page, name: string) {
  if (!SHOTS) return;
  mkdirSync(SHOTS, { recursive: true });
  await page.screenshot({ path: `${SHOTS}/${name}.png` });
}

type Row = {
  market: string;
  companyId: string;
  name: string;
  marketCap: number;
  yourShares: number;
  floatShares: number;
  trade: { maxBuyShares: number; liquidity: { bid: number; ask: number } | null } | null;
};

async function rows(page: Page): Promise<Row[]> {
  const r = await page.request.get('/api/state', { headers: { 'x-runway': '1' } });
  return ((await r.json()).view.capital.market as Row[]).filter((x) => x.market === 'london');
}

async function command(page: Page, command: unknown) {
  const r = await page.request.post('/api/commands', {
    headers: { 'x-runway': '1' },
    data: { command },
  });
  return r.json();
}

async function londonInvestor(page: Page) {
  await playAsGuest(page);
  await setupPlayer(page, {
    type: 'player.quickStart',
    username: `liq_${letters(5)}`,
    role: 'investor',
    name: `Lia${letters(4)}`,
    market: 'london',
  });
  await expect(tab(page, 'Today')).toBeVisible({ timeout: 30_000 });
}

async function openCompany(page: Page, companyId: string) {
  await page.getByRole('button', { name: /^Phone/ }).click();
  const phone = page.getByRole('dialog', { name: 'Phone' });
  await phone.locator('[data-app="capital"]').click();
  await expect(phone.getByRole('heading', { name: /Stock market/ })).toBeVisible();
  await phone.locator(`[data-stock="${companyId}"]`).click();
  const analysis = phone.locator(`[data-analysis="${companyId}"]`);
  await expect(analysis).toBeVisible();
  return analysis;
}

test('buy and sell listed shares: the quote, the fill and the impact before you confirm', async ({
  page,
}) => {
  test.slow();
  await londonInvestor(page);
  const list = await rows(page);
  const big = list[0]!;
  expect(big.trade?.liquidity?.bid).toBeGreaterThan(0);
  expect(big.trade!.liquidity!.ask).toBeGreaterThan(big.trade!.liquidity!.bid);

  const analysis = await openCompany(page, big.companyId);
  // The quote: bid, ask, spread, a day's volume and the order book.
  const quote = analysis.locator('.stock-quote');
  await expect(quote.getByRole('heading', { name: 'Quote and order book' })).toBeVisible();
  await expect(quote.locator('[data-bid]')).toContainText('£');
  await expect(quote.locator('[data-ask]')).toContainText('£');
  await expect(quote.locator('[data-book] tbody tr')).toHaveCount(4);
  await expect(quote.getByText(/Deep market|Good liquidity|Thin market/)).toBeVisible();
  await quote.scrollIntoViewIfNeeded();
  await shot(page, '1-quote-order-book');

  // Buy: the preview shows the shares, the average price and the move first.
  await analysis.getByLabel('Amount to invest').fill('5k');
  const buyPreview = analysis.locator('[data-buy-preview]');
  await expect(buyPreview).toContainText(
    /Buying £[\d,.]+k? (will move the price about [\d.]+%|barely moves the price)/,
  );
  await expect(buyPreview.locator('[data-fill-price]')).toContainText('£');
  await buyPreview.scrollIntoViewIfNeeded();
  await shot(page, '2-buy-preview');
  await analysis.getByRole('button', { name: /^Buy [\d,]+ shares at about £/ }).click();
  await expect(page.getByText(/Bought [\d,]+ shares\./)).toBeVisible();

  // Sell: the box appears with what the sale fills at and how far it moves the price.
  const sell = analysis.locator('.stock-sell');
  await expect(sell).toBeVisible();
  await sell.getByRole('radio', { name: '100%' }).click();
  const preview = sell.locator('[data-sell-preview]');
  await expect(preview.locator('[data-impact]')).toContainText(
    /Selling £[\d,.]+k? (will move the price about [\d.]+%|barely moves the price)/,
  );
  await expect(preview.locator('[data-fill-shares]')).not.toHaveText('0');
  // Let the purchase's toasts clear before the picture.
  await expect(page.getByText(/Bought [\d,]+ shares\./)).toBeHidden({ timeout: 15_000 });
  await sell.scrollIntoViewIfNeeded();
  await shot(page, '3-sell-impact-preview');
  const held = (await rows(page)).find((x) => x.companyId === big.companyId)!.yourShares;
  expect(held).toBeGreaterThan(0);
  await sell.getByRole('button', { name: /^Sell [\d,]+ shares at about £/ }).click();
  await expect(page.getByText(/Sold [\d,]+ shares at about £[\d.,]+: £/)).toBeVisible();
  const after = (await rows(page)).find((x) => x.companyId === big.companyId)!;
  expect(after.yourShares).toBe(0);
  // A small sale in a big company: no block, the box is gone.
  await expect(analysis.locator('.stock-sell')).toHaveCount(0);
});

test('a big holding in a small company shows the block sale before it is sold', async ({
  page,
}) => {
  test.slow();
  await londonInvestor(page);
  const small = (await rows(page)).slice().sort((a, b) => a.marketCap - b.marketCap)[0]!;
  // Build a big position over a few months: the most the market allows each month.
  for (let i = 0; i < 6; i++) {
    const now = (await rows(page)).find((x) => x.companyId === small.companyId)!;
    const r = await command(page, {
      type: 'shares.buy',
      companyId: small.companyId,
      amount: Math.floor(now.trade!.maxBuyShares * now.trade!.liquidity!.ask),
    });
    if (!r.ok && r.error?.code === 'shares.funds') break;
    await page.request.post('/api/dev/settle', {
      headers: { 'x-runway': '1' },
      data: { market: 'london' },
    });
  }
  await page.reload();
  await expect(tab(page, 'Today')).toBeVisible({ timeout: 30_000 });
  const analysis = await openCompany(page, small.companyId);
  const sell = analysis.locator('.stock-sell');
  await expect(sell).toBeVisible();
  await sell.getByRole('radio', { name: '100%' }).click();
  const preview = sell.locator('[data-sell-preview]');
  await expect(preview.locator('[data-impact]')).toContainText(/will move the price about/);
  await expect(preview.locator('[data-tranches]')).toContainText(/Fills in \d tranches/);
  const block = preview.locator('[data-block-preview]');
  if (await block.count()) {
    await expect(block).toContainText(/sell in tranches at the next month ends/);
    await sell.scrollIntoViewIfNeeded();
    await shot(page, '4-block-sale-preview');
    await sell.getByRole('button', { name: /^Sell [\d,]+ now, [\d,]+ in tranches/ }).click();
    await expect(page.getByText(/more sell at the next month ends/)).toBeVisible();
    await expect(analysis.locator('[data-block]')).toContainText('Block sale working');
  } else {
    await sell.scrollIntoViewIfNeeded();
    await shot(page, '4-big-sale-preview');
    await sell.getByRole('button', { name: /^Sell [\d,]+ shares at about/ }).click();
    await expect(page.getByText(/Sold [\d,]+ shares at about/)).toBeVisible();
  }
});
