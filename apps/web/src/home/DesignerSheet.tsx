/**
 * The interior designer (player feedback: "Please let me have an AI
 * assistant in my house that can decorate for me if I want and pay them").
 *
 * Pick a style and a budget (and whether to keep what you have), and the
 * designer from your city comes over with a plan (`home.designer.propose`):
 * every thing they'd buy or replace, the floors and paint, what your old
 * things sell back for, their fee and the total. See it in your home first,
 * ask for another take, accept it (`home.designer.accept`: bought and
 * placed) or send them home (`home.designer.decline`). The engine's
 * designer.ts draws up the plan and keeps it within the budget.
 *
 * Designer luxury (player feedback: "so a founder can never afford it?",
 * "I need that option"): each budget shows what you have, and a budget over
 * it is fitted to it; or pay in instalments (a deposit and the fee today,
 * the rest monthly) for the whole budget. A plan that outgrows the home
 * says so, with a way to the homes on the market.
 */
import { useState } from 'react';
import type { PlayerView } from '@runway/engine';
import { PersonPortraitOf } from '../avatar/PersonPortrait';
import type { AvatarLook } from '../city/art';
import { money } from '../format';
import { t, tx } from '../i18n';
import { Button } from '../ui';
import './designer.css';

export type DesignerView = NonNullable<PlayerView['me']['designer']>;
export type DesignerJobView = NonNullable<DesignerView['job']>;
export type StyleId = DesignerView['styles'][number]['id'];
export type BudgetId = DesignerView['budgets'][number]['id'];

/** The deposit as a share of what's financed and paid down (a whole percent). */
const depositPct = (f: { deposit: number; financed: number }) =>
  Math.round((100 * f.deposit) / Math.max(1, f.deposit + f.financed));

const ACTION: Record<string, string> = {
  buy: 'New',
  replace: 'Replaces yours',
  extra: 'Another one',
};

export function DesignerSheet({
  designer,
  look,
  cur,
  busy,
  onPropose,
  onAccept,
  onDecline,
  onPreview,
  onHomes,
}: {
  designer: DesignerView;
  look: AvatarLook;
  cur: string;
  busy: boolean;
  onPropose: (o: {
    style: StyleId;
    budget: BudgetId;
    keep: boolean;
    reroll?: boolean;
    instalments?: boolean;
  }) => void;
  onAccept: () => void;
  onDecline: () => void;
  /** See the plan in your home (the sheet closes; a bar brings it back). */
  onPreview: () => void;
  /** Designer luxury: the homes on the market (a bigger home for a budget that outgrows this one). */
  onHomes?: () => void;
}) {
  const job = designer.job;
  const [style, setStyle] = useState<StyleId>((job?.style as StyleId) ?? 'local');
  const [budget, setBudget] = useState<BudgetId>((job?.budget as BudgetId) ?? 'comfort');
  const [keep, setKeep] = useState(job?.keep ?? true);
  const money0 = designer.money;
  const [instalments, setInstalments] = useState(!!job?.finance);
  const [again, setAgain] = useState(false);
  const first = designer.designer.name.split(' ')[0]!;
  const fmt = (v: number) => money(v, cur);
  const who = (
    <div className="designer-who">
      <PersonPortraitOf look={look} size={52} label={designer.designer.name} />
      <span>
        <b>{designer.designer.name}</b>
        <small>{t('Interior designer')}</small>
      </span>
    </div>
  );

  if (job && job.status === 'proposed')
    return (
      <div className="home-sheet-body designer" data-designer-step="preview">
        {who}
        <p className="small">
          {t('{name}’s plan: {style}', { name: first, style: tx(job.styleLabel) })}
        </p>
        <ul className="designer-lines" aria-label={t('What they’ll do')}>
          {job.lines.map((l, i) => (
            <li key={`${l.slot}-${i}`} data-designer-line={l.slot} data-action={l.action}>
              <span>
                <b>{tx(l.label)}</b>
                <small>
                  {l.action === 'replace' && 'replaces' in l && l.replaces
                    ? t('Replaces your {thing}', { thing: tx(String(l.replaces)).toLowerCase() })
                    : t(ACTION[l.action] ?? 'New')}
                </small>
              </span>
              <span className="designer-price">{fmt(l.price)}</span>
            </li>
          ))}
          {job.finishes.map((f) => (
            <li key={`${f.surface}-${f.id}`} data-designer-finish={f.surface}>
              <span>
                <b>{tx(f.label)}</b>
                <small>
                  {f.surface === 'wall'
                    ? t('Paint for the walls')
                    : t('Floor for {n} rooms', { n: f.rooms.length })}
                </small>
              </span>
            </li>
          ))}
        </ul>
        {job.fittedTo !== undefined && (
          <p className="small muted" data-designer-fitted="">
            {t('Fitted to the {amount} you have.', { amount: fmt(job.fittedTo) })}
          </p>
        )}
        {job.outgrown && (
          <div className="designer-outgrown" data-designer-outgrown="">
            <p className="small">
              {t(
                'Your budget could do more than this home holds: every room is done at its best, with all the decor it has space for. A bigger home would take the rest.',
              )}
            </p>
            {onHomes && (
              <Button variant="secondary" size="sm" data-designer-homes="" onClick={onHomes}>
                {t('See bigger homes')}
              </Button>
            )}
          </div>
        )}
        <dl className="designer-sums">
          <div>
            <dt>{t('Things and finishes')}</dt>
            <dd>{fmt(job.total - job.fee + job.credit)}</dd>
          </div>
          {job.credit > 0 && (
            <div>
              <dt>{t('Your old things sell back for')}</dt>
              <dd>−{fmt(job.credit)}</dd>
            </div>
          )}
          <div>
            <dt>{t('Designer’s fee')}</dt>
            <dd>{fmt(job.fee)}</dd>
          </div>
          <div className="designer-total">
            <dt>{t('Total')}</dt>
            <dd data-designer-total={job.total}>{fmt(job.total)}</dd>
          </div>
        </dl>
        {job.finance && (
          <dl className="designer-sums designer-finance" data-designer-finance="">
            <div>
              <dt>{t('Deposit today ({pct}%)', { pct: depositPct(job.finance) })}</dt>
              <dd>{fmt(job.finance.deposit)}</dd>
            </div>
            <div>
              <dt>{t('Designer’s fee, today')}</dt>
              <dd>{fmt(job.fee)}</dd>
            </div>
            <div className="designer-total">
              <dt>{t('Then a month, for {n} months', { n: job.finance.months })}</dt>
              <dd data-designer-monthly={job.finance.monthly}>{fmt(job.finance.monthly)}</dd>
            </div>
            <div>
              <dt>
                {t('Total with interest ({rate}% a year)', {
                  rate: (job.finance.rateBps / 100).toFixed(1),
                })}
              </dt>
              <dd>{fmt(job.finance.totalCost + job.fee)}</dd>
            </div>
            <small className="muted">
              {t(
                'Taken at each month end, like a loan (see it in the Bank app; pay it off early any time). Miss two in a row and it’s a default on your credit record.',
              )}
            </small>
          </dl>
        )}
        <Button block disabled={busy} data-designer-accept="" onClick={onAccept}>
          {job.finance
            ? t('Accept · {amount} today', { amount: fmt(job.finance.deposit + job.fee) })
            : t('Accept · {amount}', { amount: fmt(job.total) })}
        </Button>
        <div className="designer-row">
          <Button variant="secondary" disabled={busy} data-designer-preview="" onClick={onPreview}>
            {t('See it in my home')}
          </Button>
          <Button
            variant="secondary"
            disabled={busy}
            data-designer-reroll=""
            onClick={() =>
              onPropose({
                style: job.style as StyleId,
                budget: job.budget as BudgetId,
                keep: job.keep,
                reroll: true,
                ...(job.finance ? { instalments: true } : {}),
              })
            }
          >
            {t('Another take')}
          </Button>
        </div>
        <Button variant="ghost" disabled={busy} data-designer-decline="" onClick={onDecline}>
          {t('No thanks')}
        </Button>
      </div>
    );

  if (job && job.status === 'done' && !again)
    return (
      <div className="home-sheet-body designer" data-designer-step="done">
        {who}
        <p>
          {t('{name} did your home in {style}: {amount}, fee included.', {
            name: first,
            style: tx(job.styleLabel),
            amount: fmt(job.total),
          })}
        </p>
        <Button variant="secondary" block onClick={() => setAgain(true)}>
          {t('Start another design')}
        </Button>
      </div>
    );

  return (
    <div className="home-sheet-body designer" data-designer-step="pick">
      {who}
      <p className="small muted">
        {t(
          'Pick a style and a budget: {name} plans every room, buys it and puts it in place. You see the plan and the price first.',
          { name: first },
        )}
      </p>
      <fieldset className="designer-styles">
        <legend>{t('Style')}</legend>
        {designer.styles.map((s) => (
          <label key={s.id} className="designer-style" data-designer-style={s.id}>
            <input
              type="radio"
              name="designer-style"
              checked={style === s.id}
              onChange={() => setStyle(s.id)}
            />
            <span className="designer-swatch" style={{ background: s.swatch }} aria-hidden="true" />
            <span>
              <b>
                {tx(s.label)}
                {'city' in s && s.city ? <span className="designer-city"> · {s.city}</span> : null}
              </b>
              <small>{tx(s.blurb)}</small>
            </span>
          </label>
        ))}
      </fieldset>
      <fieldset className="designer-budgets">
        <legend>{t('Budget')}</legend>
        {designer.budgets.map((b) => (
          <label key={b.id} className="designer-budget" data-designer-budget={b.id}>
            <input
              type="radio"
              name="designer-budget"
              checked={budget === b.id}
              onChange={() => setBudget(b.id)}
            />
            <span>
              <b>{tx(b.label)}</b>
              <small>
                {t('Up to {amount} · fee {pct}%', {
                  amount: fmt(b.max),
                  pct: Math.round(b.feePct * 100),
                })}
              </small>
              {money0 && (
                <small className="designer-cash" data-designer-cash={money0.cash}>
                  {t('You have {amount}', { amount: fmt(money0.cash) })}
                </small>
              )}
              {money0 && b.max > money0.cash && (
                <small className="designer-fit" data-designer-fit="">
                  {instalments && 'monthly' in b && b.monthly
                    ? t('In full: about {amount} a month', { amount: fmt(b.monthly) })
                    : t('{name} will fit it to {amount}', {
                        name: first,
                        amount: fmt(money0.cash),
                      })}
                </small>
              )}
            </span>
          </label>
        ))}
      </fieldset>
      {money0 && (
        <fieldset className="designer-pay">
          <legend>{t('How you pay')}</legend>
          <label className="designer-budget" data-designer-pay="now">
            <input
              type="radio"
              name="designer-pay"
              checked={!instalments}
              onChange={() => setInstalments(false)}
            />
            <span>
              <b>{t('Pay now')}</b>
              <small>{t('The plan fits the cash you have, fee included.')}</small>
            </span>
          </label>
          <label className="designer-budget" data-designer-pay="instalments">
            <input
              type="radio"
              name="designer-pay"
              checked={instalments}
              onChange={() => setInstalments(true)}
            />
            <span>
              <b>{t('Pay in instalments')}</b>
              <small>
                {t(
                  'The whole budget: {pct}% deposit and the fee today, the rest over {n} months.',
                  {
                    pct: Math.round(money0.instalments.depositPct * 100),
                    n: money0.instalments.months,
                  },
                )}
              </small>
            </span>
          </label>
        </fieldset>
      )}
      <label className="designer-keep">
        <input type="checkbox" checked={keep} onChange={(e) => setKeep(e.target.checked)} />
        <span>{t('Keep what I have when it’s as good (else it’s sold back)')}</span>
      </label>
      <Button
        block
        disabled={busy}
        data-designer-propose=""
        onClick={() => {
          setAgain(false);
          onPropose({
            style,
            budget,
            keep,
            ...(money0 && instalments ? { instalments: true } : {}),
          });
        }}
      >
        {t('Ask {name} for a plan', { name: first })}
      </Button>
    </div>
  );
}
