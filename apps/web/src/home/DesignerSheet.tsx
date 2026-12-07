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
}: {
  designer: DesignerView;
  look: AvatarLook;
  cur: string;
  busy: boolean;
  onPropose: (o: { style: StyleId; budget: BudgetId; keep: boolean; reroll?: boolean }) => void;
  onAccept: () => void;
  onDecline: () => void;
  /** See the plan in your home (the sheet closes; a bar brings it back). */
  onPreview: () => void;
}) {
  const job = designer.job;
  const [style, setStyle] = useState<StyleId>((job?.style as StyleId) ?? 'local');
  const [budget, setBudget] = useState<BudgetId>((job?.budget as BudgetId) ?? 'comfort');
  const [keep, setKeep] = useState(job?.keep ?? true);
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
        <Button block disabled={busy} data-designer-accept="" onClick={onAccept}>
          {t('Accept · {amount}', { amount: fmt(job.total) })}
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
            </span>
          </label>
        ))}
      </fieldset>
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
          onPropose({ style, budget, keep });
        }}
      >
        {t('Ask {name} for a plan', { name: first })}
      </Button>
    </div>
  );
}
