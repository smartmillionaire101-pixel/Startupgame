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
 *
 * Round 11 (player feedback: "I'd like to just click on it, let it do
 * designs and give me options, I select the design I want for all floors
 * and pay"): one tap draws up three designs for the whole home
 * (`home.designer.options`), each with its look and price; tapping one is
 * its plan (`home.designer.propose` with that style and take), then pay.
 * The style and budget form is still there, behind "Choose it myself".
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

/** One of the three designs (`home.designer.options`). */
export interface DesignOption {
  style: StyleId;
  take: number;
  label: string;
  blurb: string;
  swatch: string;
  wall: string | null;
  floor: string | null;
  things: number;
  rooms: string[];
  total: number;
  fee: number;
  monthly?: number;
  months?: number;
  fittedTo?: number;
  empty: boolean;
}
export interface DesignOptions {
  budget: BudgetId;
  set: number;
  options: DesignOption[];
}

/** A floor's colour for the little room picture (by what the floor is). */
function floorColour(id: string | null): string {
  const f = id ?? '';
  if (/marble|terrazzo|stone|limestone/.test(f)) return '#d9d4cb';
  if (/concrete|slate|cement/.test(f)) return '#8f8b84';
  if (/walnut|ebony|dark|wenge/.test(f)) return '#5b3b26';
  if (/tile|ceramic|zellige/.test(f)) return '#c9b9a2';
  if (/carpet|rug|wool/.test(f)) return '#b7ad9c';
  return '#a9774c';
}

/** Rooms on the plan ('0:living') as "{n} rooms on {f} floors". */
const roomsText = (rooms: readonly string[]) => {
  const floors = new Set(rooms.map((r) => r.split(':')[0])).size;
  return floors > 1
    ? t('{n} rooms on {f} floors', { n: rooms.length, f: floors })
    : t('{n} rooms', { n: rooms.length });
};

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
  onOptions,
  planFirst,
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
    take?: number;
  }) => void;
  onAccept: () => void;
  onDecline: () => void;
  /** See the plan in your home (the sheet closes; a bar brings it back). */
  onPreview: () => void;
  /** Designer luxury: the homes on the market (a bigger home for a budget that outgrows this one). */
  onHomes?: () => void;
  /** Open on the plan waiting for you (back from seeing it in your home). */
  planFirst?: boolean;
  /** Round 11: three designs for the whole home (nothing bought). */
  onOptions?: (o: {
    budget?: BudgetId;
    keep: boolean;
    instalments?: boolean;
    set: number;
  }) => Promise<DesignOptions | null>;
}) {
  const job = designer.job;
  const [style, setStyle] = useState<StyleId>((job?.style as StyleId) ?? 'local');
  const [budget, setBudget] = useState<BudgetId>((job?.budget as BudgetId) ?? 'comfort');
  const [keep, setKeep] = useState(job?.keep ?? true);
  const money0 = designer.money;
  const [instalments, setInstalments] = useState(!!job?.finance);
  const [again, setAgain] = useState(false);
  // Round 11: the three designs, whether they're on screen, and the old form ("Choose it myself").
  const [opts, setOpts] = useState<DesignOptions | null>(null);
  const [showOpts, setShowOpts] = useState(false);
  const [custom, setCustom] = useState(!onOptions);
  const [budgetSet, setBudgetSet] = useState(false);
  // Player feedback (round 12): a plan proposed before the three designs
  // existed opened straight onto that one plan. The sheet opens on the start
  // step; the plan waiting shows once asked for, or once proposed here.
  const [planOpen, setPlanOpen] = useState(!!planFirst || !onOptions);
  const propose: typeof onPropose = (o) => {
    setPlanOpen(true);
    onPropose(o);
  };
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

  const askOptions = async (set: number) => {
    if (!onOptions) return;
    const r = await onOptions({
      ...(budgetSet ? { budget } : {}),
      keep,
      ...(money0 && instalments ? { instalments: true } : {}),
      set,
    });
    if (r) {
      setOpts(r);
      setShowOpts(true);
      setAgain(false);
    }
  };
  const pickOption = (o: DesignOption) => {
    if (!opts) return;
    setShowOpts(false);
    propose({
      style: o.style,
      budget: opts.budget,
      keep,
      take: o.take,
      ...(money0 && instalments ? { instalments: true } : {}),
    });
  };

  if (opts && showOpts)
    return (
      <div className="home-sheet-body designer" data-designer-step="options">
        {who}
        <p className="small muted">
          {t('Three designs for your whole home. Tap one to see what’s in it and the price.')}
        </p>
        <ul className="designer-options" aria-label={t('Designs')}>
          {opts.options.map((o) => (
            <li key={`${o.style}-${o.take}`}>
              <button
                type="button"
                className="designer-option"
                data-designer-option={o.style}
                disabled={busy || o.empty}
                onClick={() => pickOption(o)}
              >
                <span className="designer-room" aria-hidden="true">
                  <span className="designer-room-wall" style={{ background: o.wall ?? o.swatch }} />
                  <span
                    className="designer-room-floor"
                    style={{ background: floorColour(o.floor) }}
                  />
                  <span className="designer-room-art" style={{ background: o.swatch }} />
                  <span className="designer-room-sofa" style={{ background: o.swatch }} />
                </span>
                <span className="designer-option-text">
                  <b>{tx(o.label)}</b>
                  <small>
                    {o.empty
                      ? t('Your home already looks like that.')
                      : o.monthly
                        ? t('{amount} · then {monthly} a month · {n} things', {
                            amount: fmt(o.total),
                            monthly: fmt(o.monthly),
                            n: o.things,
                          })
                        : t('{amount} · {n} things', { amount: fmt(o.total), n: o.things })}
                  </small>
                  {o.rooms.length > 0 && <small>{roomsText(o.rooms)}</small>}
                </span>
              </button>
            </li>
          ))}
        </ul>
        {opts.options.some((o) => o.fittedTo !== undefined) && (
          <p className="small muted">
            {t('Fitted to the {amount} you have.', {
              amount: fmt(opts.options.find((o) => o.fittedTo !== undefined)!.fittedTo!),
            })}
          </p>
        )}
        <div className="designer-row">
          <Button
            variant="secondary"
            disabled={busy}
            data-designer-more=""
            onClick={() => void askOptions(opts.set + 1)}
          >
            {t('Three more designs')}
          </Button>
          {job && job.status === 'proposed' && (
            <Button variant="secondary" disabled={busy} onClick={() => setShowOpts(false)}>
              {t('Back to my pick')}
            </Button>
          )}
        </div>
        <Button
          variant="ghost"
          disabled={busy}
          onClick={() => {
            setOpts(null);
            setShowOpts(false);
            setCustom(true);
          }}
        >
          {t('Choose it myself')}
        </Button>
      </div>
    );

  if (job && job.status === 'proposed' && planOpen)
    return (
      <div className="home-sheet-body designer" data-designer-step="preview">
        {who}
        <p className="small">
          {t('{name}’s plan: {style}', { name: first, style: tx(job.styleLabel) })}
        </p>
        {Object.keys(job.floors).length > 0 && (
          <p className="small muted" data-designer-rooms="">
            {t('For your whole home: {rooms}.', { rooms: roomsText(Object.keys(job.floors)) })}
          </p>
        )}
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
              propose({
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
        {opts && (
          <Button
            variant="secondary"
            disabled={busy}
            data-designer-back=""
            onClick={() => setShowOpts(true)}
          >
            {t('Back to the three designs')}
          </Button>
        )}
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
        <Button
          variant="secondary"
          block
          onClick={() => {
            setAgain(true);
            setOpts(null);
          }}
        >
          {t('Start another design')}
        </Button>
      </div>
    );

  if (!custom)
    return (
      <div className="home-sheet-body designer" data-designer-step="start">
        {who}
        <p className="designer-bubble">
          {t(
            'Hi! I’ll design your whole home: every room, on every floor. I’ll come back with three looks to choose from. You see the price before anything is bought.',
          )}
        </p>
        {money0 && (
          <p className="small muted" data-designer-cash={money0.cash}>
            {budgetSet
              ? t('Budget: {label}', {
                  label: tx(designer.budgets.find((b) => b.id === budget)?.label ?? ''),
                })
              : t('Budget: what you have now, {amount}', { amount: fmt(money0.cash) })}
          </p>
        )}
        <Button block disabled={busy} data-designer-three="" onClick={() => void askOptions(0)}>
          {t('Show me three designs')}
        </Button>
        <Button
          variant="ghost"
          disabled={busy}
          data-designer-custom=""
          onClick={() => setCustom(true)}
        >
          {t('Choose the style and budget myself')}
        </Button>
        {job && job.status === 'proposed' && (
          <Button
            variant="ghost"
            disabled={busy}
            data-designer-last=""
            onClick={() => setPlanOpen(true)}
          >
            {t('See my last plan')}
          </Button>
        )}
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
              onChange={() => {
                setBudget(b.id);
                setBudgetSet(true);
              }}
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
          propose({
            style,
            budget,
            keep,
            ...(money0 && instalments ? { instalments: true } : {}),
          });
        }}
      >
        {t('Ask {name} for a plan', { name: first })}
      </Button>
      {onOptions && (
        <Button
          variant="secondary"
          block
          disabled={busy}
          data-designer-three=""
          onClick={() => {
            setBudgetSet(true);
            void askOptions(0);
          }}
        >
          {t('Show me three designs at this budget')}
        </Button>
      )}
    </div>
  );
}
