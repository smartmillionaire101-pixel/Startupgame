/**
 * Founder exits: Company → Sell (round 7 feedback: "I want to sell my
 * business, there's no way to do so"). Put the company up for sale, the
 * offers from fictional buyers with what you get after preferences,
 * accept, counter or walk away, a partial sale (a secondary), and your exits.
 */
import { useState } from 'react';
import { gameMonth, money, parseAmount, pct } from '../format';
import { t, tx } from '../i18n';
import { useView, type Company } from '../store';
import { Bar, Button, Card, Confirm, Empty, ListRow, Pill, Stat } from '../ui';
import { SecondarySale } from './Capital';
import './exits.css';

type Sale = NonNullable<Company['sale']>;
type Offer = Sale['offers'][number];
type Line = Offer['waterfall'][number];

const kindLabel = (k: string) =>
  ({
    conglomerate: t('Conglomerate'),
    strategic: t('Strategic buyer'),
    pe: t('Private equity'),
    player: t('Player company'),
  })[k] ?? k;

function Payout({ lines, cur }: { lines: Line[]; cur: string }) {
  return (
    <table className="table payout">
      <tbody>
        {lines.map((l) => (
          <tr key={l.holderId} className={l.you ? 'is-you' : undefined}>
            <td>
              {l.you ? t('You') : l.name}
              {l.preference > 0 && !l.converted ? (
                <span className="small muted"> {t('(preference)')}</span>
              ) : null}
            </td>
            <td className="num">{money(l.total, cur)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function OfferCard({ o, c }: { o: Offer; c: Company }) {
  const { send } = useView();
  const cur = c.currency;
  const [counter, setCounter] = useState('');
  const [open, setOpen] = useState(false);
  const v = parseAmount(counter) ?? 0;
  const act = (cmd: Parameters<typeof send>[0], ok: string) => void send(cmd, ok);
  return (
    <article className="offer-card" data-offer={o.dealId}>
      <header className="row between">
        <div>
          <h3>{o.buyer}</h3>
          <span className="small muted">{tx(o.about)}</span>
        </div>
        <Pill tone={o.kind === 'conglomerate' ? 'good' : o.kind === 'pe' ? 'info' : undefined}>
          {kindLabel(o.kind)}
        </Pill>
      </header>
      <div className="kpis">
        <Stat
          label={t('Offer')}
          value={money(o.price, cur)}
          hint={
            o.premiumPct >= 0
              ? t('{n}% over fair value', { n: o.premiumPct })
              : t('{n}% under fair value', { n: -o.premiumPct })
          }
        />
        <Stat
          label={t('You get')}
          tone="money"
          value={<span data-you-get="">{money(o.take.net, cur)}</span>}
          hint={t('After preferences and {tax} tax', { tax: money(o.take.tax, cur) })}
        />
      </div>
      <p className="small">
        {o.take.loanBack > 0 &&
          t('Your founder loan comes back first: {amount}. ', {
            amount: money(o.take.loanBack, cur),
          })}
        {o.retention > 0 &&
          t('Plus a retention package for the founders: {amount} (taxed as income). ', {
            amount: money(o.retention, cur),
          })}
        {o.inSector && t('They are in your sector: that is the strategic premium.')}
      </p>
      <button type="button" className="link small" onClick={() => setOpen(!open)}>
        {open ? t('Hide who gets what') : t('Who gets what')}
      </button>
      {open && <Payout lines={o.waterfall} cur={cur} />}
      {o.status !== 'open' ? (
        <p className="small muted">
          {o.status === 'accepted'
            ? t('Accepted.')
            : o.status === 'declined'
              ? t('Ended: {why}', { why: tx(o.last) })
              : o.status === 'expired'
                ? t('Expired.')
                : t('Withdrawn.')}
        </p>
      ) : o.voting ? (
        <p className="small">{t('Accepted: waiting on the shareholder vote.')}</p>
      ) : o.yourTurn ? (
        <div className="stack">
          {o.final && (
            <p className="small warn">
              {t('This is their best offer: ask for more and they walk.')}
            </p>
          )}
          <Confirm
            label={t('Accept and sell')}
            confirmLabel={t('Sell {name} for {price}', {
              name: c.name,
              price: money(o.price, cur),
            })}
            variant="primary"
            onConfirm={() =>
              act({ type: 'deal.act', dealId: o.dealId, action: 'accept' }, t('Accepted.'))
            }
          />
          <div className="row">
            <input
              aria-label={t('Your counter-offer')}
              value={counter}
              placeholder={t('e.g. {amount}', { amount: money(Math.round(o.price * 1.1), cur) })}
              onChange={(e) => setCounter(e.target.value)}
              style={{ flex: 1, minWidth: 0 }}
            />
            <Button
              variant="secondary"
              disabled={v <= 0}
              onClick={() =>
                act(
                  { type: 'deal.act', dealId: o.dealId, action: 'counter', terms: { price: v } },
                  t('Counter-offer sent.'),
                )
              }
            >
              {t('Counter')}
            </Button>
          </div>
          <Button
            variant="ghost"
            onClick={() =>
              act({ type: 'deal.act', dealId: o.dealId, action: 'decline' }, t('You walked away.'))
            }
          >
            {t('Walk away')}
          </Button>
        </div>
      ) : (
        <p className="small muted">{t('Waiting on {buyer}.', { buyer: o.buyer })}</p>
      )}
      {o.status === 'open' && (
        <p className="small muted">{t('Open until month {n}.', { n: o.expiresMonth })}</p>
      )}
    </article>
  );
}

/** Company → Sell: put the company up for sale, the offers, negotiate, and a partial sale. */
export function SellSection({ c }: { c: Company }) {
  const { send, view } = useView();
  const s = c.sale;
  if (!s) return <Empty>{t('Selling your company isn’t available yet.')}</Empty>;
  const cur = c.currency;
  const f = s.fundamentals;
  const open = s.offers.filter((o) => o.status === 'open');
  const past = s.offers.filter((o) => o.status !== 'open');
  const exit = view.capital?.exits.find((e) => e.companyId === c.id);
  return (
    <div className="stack sell-section" data-sell={c.id}>
      <Card
        title={t('Sell {name}', { name: c.name })}
        sub={t('Buyers pay for revenue, growth and a strategic fit')}
      >
        <div className="kpis">
          <Stat
            label={t('Fair value')}
            value={money(s.fairValue, cur)}
            hint={
              c.listed
                ? t('Its stock market value: buyers pay a premium to the share price')
                : t('The valuation model, never below your last round')
            }
          />
          {c.listed ? (
            <Stat
              label={t('Share price')}
              value={money(Math.round(c.listed.price), cur)}
              hint={t('On the stock market')}
            />
          ) : (
            <Stat
              label={t('Last round')}
              value={s.lastPostMoney ? money(s.lastPostMoney, cur) : '—'}
              hint={t('Post-money')}
            />
          )}
        </div>
        <Bar
          label={t('What buyers see: {n}/100', { n: Math.round(f.score * 100) })}
          value={f.score}
        />
        <ul className="small fundamentals">
          <li>{t('Growth: {g} a month', { g: pct(f.growth, 1) })}</li>
          <li>{t('Net margin: {m}', { m: pct(f.margin, 0) })}</li>
          <li>{t('Customers lost last month: {c}', { c: pct(f.churn, 1) })}</li>
          <li>{t('Product fit: {f}', { f: pct(f.fit, 0) })}</li>
        </ul>
        <p className="small muted">
          {f.score >= s.inboundAt
            ? t('Your numbers are strong enough that buyers may call without being asked.')
            : t(
                'Buyers call unprompted from {n}/100. Growth, margins and keeping customers count most.',
                {
                  n: Math.round(s.inboundAt * 100),
                },
              )}
        </p>
        {s.forSale ? (
          <div className="stack">
            <p className="small">
              <Pill tone="good">{t('For sale')}</Pill>{' '}
              {t('Since month {n}. More buyers may bid at month end.', { n: s.since ?? 0 })}
            </p>
            <div className="row wrap">
              {!s.blocked && (
                <Button
                  variant="secondary"
                  onClick={() =>
                    void send(
                      { type: 'company.sale.start', companyId: c.id },
                      (r: { message: string }) => tx(r.message),
                    )
                  }
                >
                  {t('Ask buyers again')}
                </Button>
              )}
              <Confirm
                label={t('Take it off the market')}
                confirmLabel={t('Stop the sale')}
                onConfirm={() =>
                  void send(
                    { type: 'company.sale.stop', companyId: c.id },
                    (r: { message: string }) => tx(r.message),
                  )
                }
              />
            </div>
          </div>
        ) : s.blocked ? (
          <p className="small muted">{tx(s.blocked)}</p>
        ) : (
          <Button
            block
            data-sale-start=""
            onClick={() =>
              void send({ type: 'company.sale.start', companyId: c.id }, (r: { message: string }) =>
                tx(r.message),
              )
            }
          >
            {t('Put {name} up for sale', { name: c.name })}
          </Button>
        )}
      </Card>

      <Card title={t('Offers')} sub={t('Accept, counter or walk away')}>
        {open.length ? (
          open.map((o) => <OfferCard key={o.dealId} o={o} c={c} />)
        ) : (
          <Empty>
            {s.forSale
              ? t('No open offers. Buyers may still bid at month end.')
              : t(
                  'No offers yet. Put the company up for sale, or grow: buyers call companies doing well.',
                )}
          </Empty>
        )}
        {past.length > 0 && (
          <details className="small">
            <summary>{t('Earlier offers ({n})', { n: past.length })}</summary>
            {past.map((o) => (
              <OfferCard key={o.dealId} o={o} c={c} />
            ))}
          </details>
        )}
      </Card>

      <Card title={t('Who might buy')} sub={t('Fictional buyers in the game')}>
        {s.buyers.length ? (
          s.buyers.map((b) => (
            <ListRow
              key={b.id}
              title={b.name}
              sub={tx(b.about)}
              end={<Pill tone={b.inSector ? 'good' : undefined}>{kindLabel(b.kind)}</Pill>}
            />
          ))
        ) : (
          <Empty>{t('No buyer is big enough or interested yet: buyers want revenue.')}</Empty>
        )}
      </Card>

      <Card
        title={t('Sell only part')}
        sub={t('A secondary: some of your own shares, and you keep the company')}
      >
        {exit ? (
          <SecondarySale e={exit} />
        ) : (
          <Empty>{t('Raise a round first: it sets a price for the shares.')}</Empty>
        )}
      </Card>
    </div>
  );
}

/** The companies you have sold (or held when they were sold). */
export function ExitHistory() {
  const { view } = useView();
  if (!view.exits?.length) return null;
  return (
    <Card title={t('Your exits')} sub={t('Companies sold')}>
      {view.exits.map((x) => (
        <ListRow
          key={`${x.companyId}-${x.month}`}
          title={t('{name} → {buyer}', { name: x.name, buyer: x.buyer })}
          sub={t('Sold for {price} in {month}. You got {got} (tax {tax}).', {
            price: money(x.price, x.currency),
            month: gameMonth(x.month),
            got: money(x.received - x.tax + x.loanRepaid, x.currency),
            tax: money(x.tax, x.currency),
          })}
        />
      ))}
    </Card>
  );
}
