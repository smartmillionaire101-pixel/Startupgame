/**
 * Market liquidity (player feedback: "the stock market must have liquidity.
 * AI people should be able to buy shares"): the quote and order book of a
 * listed company, and what a sale or a buy will fill at before you confirm.
 * The preview runs the engine's own book walk (fillPlan), so it is the fill.
 */
import type { Book, FillPlan, LiquidityLabel, StockAnalysis } from '@runway/engine';
import { CURRENCY_SYMBOL, fillPlan, sharesForAmount, type Currency } from '@runway/engine';
import { useState } from 'react';
import { money, pct } from '../format';
import { locale, t, tx } from '../i18n';
import { lockupLabel } from './lockup';
import { useView } from '../store';
import { Button, Card, Pill, Segmented } from '../ui';
import { sharePrice as wholePrice, type StockListing } from './Stocks';

/**
 * A quote's price: under ten units of money, enough decimals that the bid,
 * the ask and each level differ (£0.0874, £4.982), else as everywhere.
 */
const sharePrice = (minor: number, cur: string) => {
  if (minor >= 1000) return wholePrice(minor, cur);
  const sym = CURRENCY_SYMBOL[cur as Currency] ?? `${cur} `;
  const digits = minor < 100 ? 4 : 3;
  return `${sym}${(minor / 100).toLocaleString(locale(), { minimumFractionDigits: digits, maximumFractionDigits: digits })}`;
};

export type Liquidity = NonNullable<StockAnalysis['liquidity']>;

export const liquidityLabel = (l: LiquidityLabel) =>
  ({
    deep: t('Deep market'),
    good: t('Good liquidity'),
    thin: t('Thin market'),
  })[l];

const labelTone = (l: LiquidityLabel) => (l === 'deep' ? 'good' : l === 'good' ? 'info' : 'warn');

/** A price move too small to show as a number (under 0.05%). */
const TINY = 0.0005;

/** "Selling £X will move the price about Y%." (or barely, for a small order). */
const impactText = (side: 'buy' | 'sell', amount: string, move: number) =>
  Math.abs(move) < TINY
    ? side === 'sell'
      ? t('Selling {amount} barely moves the price (under 0.1%).', { amount })
      : t('Buying {amount} barely moves the price (under 0.1%).', { amount })
    : side === 'sell'
      ? t('Selling {amount} will move the price about {pct}.', { amount, pct: pct1(move) })
      : t('Buying {amount} will move the price about {pct}.', { amount, pct: pct1(move) });

/** A fraction as a percentage with one decimal under 10% (0.4%, 2.6%, 12%). */
const pct1 = (x: number) => pct(Math.abs(x), Math.abs(x) < 0.1 ? 1 : 0);

/** Bid, ask, spread, volume and the order book: who is buying and selling, and where. */
export function QuoteCard({ name, cur, liq }: { name: string; cur: string; liq: Liquidity }) {
  const b = liq.book;
  return (
    <Card
      title={t('Quote and order book')}
      sub={t('AI market makers, funds, index buyers and retail traders')}
      action={<Pill tone={labelTone(liq.label)}>{liquidityLabel(liq.label)}</Pill>}
      className="stock-quote"
    >
      <div className="stock-quote-top" data-quote>
        <div>
          <span className="small muted">{t('Bid (they buy)')}</span>
          <strong data-bid>{sharePrice(b.bid, cur)}</strong>
        </div>
        <div>
          <span className="small muted">{t('Ask (they sell)')}</span>
          <strong data-ask>{sharePrice(b.ask, cur)}</strong>
        </div>
        <div>
          <span className="small muted">{t('Bid–ask spread')}</span>
          <strong data-spread>{pct(liq.spreadPct / 100, liq.spreadPct < 10 ? 2 : 1)}</strong>
        </div>
      </div>
      <dl className="stock-kv">
        <dt>{t('A typical day’s trading')}</dt>
        <dd data-adv>{money(liq.advMoney, cur)}</dd>
        <dt>{t('Traded by players this month')}</dt>
        <dd data-volume>{money(liq.volumeMonth, cur)}</dd>
        <dt>{t('What it’s worth on its numbers')}</dt>
        <dd>{sharePrice(b.fair, cur)}</dd>
      </dl>
      <table className="stock-book" data-book>
        <thead>
          <tr>
            <th>{t('Buyers: shares')}</th>
            <th>{t('Bid price')}</th>
            <th>{t('Ask price')}</th>
            <th>{t('Sellers: shares')}</th>
          </tr>
        </thead>
        <tbody>
          {liq.bids.map((bid, i) => {
            const ask = liq.asks[i]!;
            return (
              <tr key={i}>
                <td>{bid.shares.toLocaleString()}</td>
                <td className="good">{sharePrice(bid.price, cur)}</td>
                <td className="bad">{sharePrice(ask.price, cur)}</td>
                <td>{ask.shares.toLocaleString()}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <p className="small muted">
        {t(
          'Up to that many shares in total, at that price or better. Big orders reach further down the book, so the price you get is a little worse; small ones fill at the quote.',
        )}
      </p>
      {liq.inventoryDays >= 1 && (
        <p className="small muted" data-inventory>
          {t(
            'Market makers are holding {n} days of volume bought from sellers, so they bid a little lower until AI funds take it at the month end.',
            { n: liq.inventoryDays.toLocaleString() },
          )}
        </p>
      )}
      {liq.buybackLastMonth > 0 && (
        <p className="small" data-buyback>
          {t('{name} bought back {amount} of its own shares last month.', {
            name,
            amount: money(liq.buybackLastMonth, cur),
          })}
        </p>
      )}
    </Card>
  );
}

/** The plan's lines: shares, average price, money, the price move, what waits. */
function PlanLines({
  plan,
  b,
  cur,
  brokerBps,
}: {
  plan: FillPlan;
  b: Book;
  cur: string;
  brokerBps: number;
}) {
  const fee = Math.round((plan.gross * brokerBps) / 10_000);
  const sell = plan.side === 'sell';
  const vsQuote = sell ? 1 - plan.avgPrice / b.bid : plan.avgPrice / b.ask - 1;
  return (
    <>
      <dl className="stock-kv" data-preview={plan.side}>
        <dt>{sell ? t('Shares that sell now') : t('Shares you get')}</dt>
        <dd data-fill-shares>{plan.shares.toLocaleString()}</dd>
        <dt>{t('Average price')}</dt>
        <dd data-fill-price>
          {sharePrice(plan.avgPrice, cur)}{' '}
          <span className="small muted">
            {vsQuote > 0.0005
              ? sell
                ? t('{pct} under the bid', { pct: pct1(vsQuote) })
                : t('{pct} over the ask', { pct: pct1(vsQuote) })
              : t('at the quote')}
          </span>
        </dd>
        <dt>{sell ? t('You receive (before tax)') : t('You pay')}</dt>
        <dd data-fill-money>{money(sell ? plan.gross - fee : plan.gross + fee, cur)}</dd>
        <dt>{t('Broker’s fee ({pct})', { pct: pct(brokerBps / 10_000) })}</dt>
        <dd>{money(fee, cur)}</dd>
        <dt>{t('Price after your order')}</dt>
        <dd data-fill-after>
          {sharePrice(plan.priceAfter, cur)}{' '}
          {Math.abs(plan.move) >= TINY && (
            <span className={`small ${plan.move < 0 ? 'bad' : 'good'}`}>
              {plan.move < 0 ? '−' : '+'}
              {pct1(plan.move)}
            </span>
          )}
        </dd>
      </dl>
      {plan.tranches.length > 1 && (
        <p className="small muted" data-tranches={plan.tranches.length}>
          {t('Fills in {n} tranches, from {first} to {last} a share.', {
            n: plan.tranches.length,
            first: sharePrice(plan.tranches[0]!.price, cur),
            last: sharePrice(plan.tranches[plan.tranches.length - 1]!.price, cur),
          })}
        </p>
      )}
    </>
  );
}

/** What a buy of `spend` gets: shares, average price, and how far it moves the price. */
export function BuyPreview({
  liq,
  spend,
  cur,
  brokerBps,
}: {
  liq: Liquidity;
  spend: number;
  cur: string;
  brokerBps: number;
}) {
  const shares = spend > 0 ? sharesForAmount(liq.book, spend, brokerBps) : 0;
  if (shares <= 0) return null;
  const plan = fillPlan(liq.book, 'buy', shares);
  return (
    <div className="stock-preview" data-buy-preview>
      <p className="small">
        <strong>{impactText('buy', money(plan.gross, cur), plan.move)}</strong>
      </p>
      <PlanLines plan={plan} b={liq.book} cur={cur} brokerBps={brokerBps} />
    </div>
  );
}

/** What selling `shares` fills at: the impact first, then the lines, and any block. */
export function SellPreview({
  liq,
  shares,
  cur,
  brokerBps,
}: {
  liq: Liquidity;
  shares: number;
  cur: string;
  brokerBps: number;
}) {
  const plan = fillPlan(liq.book, 'sell', shares);
  // Player feedback: "my share value was £74m, it fell to £67m when I sold".
  // What the shares are worth at today's price, and why you get less, in one line.
  const worth = Math.round(plan.shares * liq.book.price);
  const fee = Math.round((plan.gross * brokerBps) / 10_000);
  const net = plan.gross - fee;
  const moved = Math.max(0, worth - plan.gross);
  return (
    <div className="stock-preview" data-sell-preview>
      <p className="small">
        <strong data-impact>{impactText('sell', money(plan.gross, cur), plan.move)}</strong>
      </p>
      {plan.shares > 0 && (
        <p className="small" data-sell-gap>
          {t(
            'Worth {worth} at today’s price. You get {net}: {moved} less because the price falls as buyers take your shares, and {fee} broker’s fee. Tax comes off after. Selling in smaller parts over a few months gets you closer to the full value.',
            {
              worth: money(worth, cur),
              net: money(net, cur),
              moved: money(moved, cur),
              fee: money(fee, cur),
            },
          )}
        </p>
      )}
      <PlanLines plan={plan} b={liq.book} cur={cur} brokerBps={brokerBps} />
      {plan.remainder > 0 && (
        <p className="warn small" data-block-preview>
          {t(
            'The market takes {n} shares now without the price falling more than {max}. The other {m} sell in tranches at the next month ends, as buyers come back: a block order you can cancel.',
            {
              n: plan.shares.toLocaleString(),
              m: plan.remainder.toLocaleString(),
              max: pct(liq.book.maxImpact, 0),
            },
          )}
        </p>
      )}
    </div>
  );
}

/** Your shares: how much to sell, and what it fills at before you confirm. */
export function SellBox({
  x,
  liq,
  held,
  brokerBps,
}: {
  x: StockListing & { trade?: { block?: { left: number } } | null };
  liq: Liquidity;
  held: number;
  brokerBps: number;
}) {
  const { send } = useView();
  const [bps, setBps] = useState(2500);
  const cur = x.currency;
  // The stock market list nests the exchange's facts (`trade`); the exchange flattens them.
  const block = x.block ?? x.trade?.block;
  if (held <= 0) return null;
  if (x.lockedUntil !== null)
    return (
      <Card title={t('Sell {name}', { name: x.name })}>
        <p className="small muted">{lockupLabel(x, '.')}</p>
      </Card>
    );
  const shares = Math.floor((held * bps) / 10_000);
  const plan = fillPlan(liq.book, 'sell', shares);
  return (
    <Card
      title={t('Sell {name}', { name: x.name })}
      action={
        <span className="small muted">
          {t('You hold {n} shares', { n: held.toLocaleString() })}
        </span>
      }
      className="stock-sell"
    >
      {x.blackout && <p className="warn small">{tx(x.blackout)}</p>}
      <Segmented
        label={t('How much to sell')}
        value={String(bps)}
        onChange={(v) => setBps(Number(v))}
        options={[1000, 2500, 5000, 10_000].map((v) => ({
          value: String(v),
          label: pct(v / 10_000, 0),
        }))}
      />
      {shares <= 0 ? (
        <p className="small muted">{t('That is less than one share.')}</p>
      ) : (
        <SellPreview liq={liq} shares={shares} cur={cur} brokerBps={brokerBps} />
      )}
      {block && block.left > 0 && (
        <p className="small" data-block>
          {t('Block sale working: {n} shares left to sell at the next month ends.', {
            n: block.left.toLocaleString(),
          })}
        </p>
      )}
      <Button
        variant="secondary"
        className="stock-sell-go"
        // In the insiders' quiet period the sale would be refused: say so, don't offer it.
        disabled={shares <= 0 || plan.shares <= 0 || !!x.blackout}
        onClick={() =>
          void send(
            { type: 'shares.sell', companyId: x.companyId, pctBps: bps },
            (
              r: {
                shares?: number;
                avgPrice?: number;
                net?: number;
                tax?: number;
                remainder?: number;
              } | null,
            ) =>
              `${t('Sold {n} shares at about {price}: {net} to your account after {tax} tax.', {
                n: (r?.shares ?? 0).toLocaleString(),
                price: sharePrice(r?.avgPrice ?? 0, cur),
                net: money(r?.net ?? 0, cur),
                tax: money(r?.tax ?? 0, cur),
              })}${
                r?.remainder
                  ? ` ${t('{m} more sell at the next month ends.', { m: r.remainder.toLocaleString() })}`
                  : ''
              }`,
          )
        }
      >
        {plan.remainder > 0
          ? t('Sell {n} now, {m} in tranches', {
              n: plan.shares.toLocaleString(),
              m: plan.remainder.toLocaleString(),
            })
          : t('Sell {n} shares at about {price}', {
              n: plan.shares.toLocaleString(),
              price: sharePrice(plan.avgPrice, cur),
            })}
      </Button>
    </Card>
  );
}
