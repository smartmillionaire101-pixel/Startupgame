/**
 * Founder exits: why a round's valuation is what it is, and what would raise
 * it (round 7 feedback: "when I try to sell to investors valuation sucks").
 */
import { money, pct } from '../format';
import { t } from '../i18n';
import { type Company } from '../store';
import { Fold } from '../ui';
import { stageLabel } from './common';
import './exits.css';

const x2 = (v: number) => `×${(Math.round(v * 100) / 100).toString()}`;
/** A multiple as a plain number (the template has the ×). */
const n1 = (v: number) => (Math.round(v * 10) / 10).toString();

/** Money → Raise: why your next round's valuation is what it is, and what would raise it. */
export function ValuationDrivers({ c }: { c: Company }) {
  const d = c.valuation.drivers;
  if (!d) return null;
  const v = c.valuation;
  const cur = c.currency;
  const tips: string[] = [];
  if (d.growth < 0.05)
    tips.push(
      t('Grow faster: at 8% a month growth is worth {to}; yours is {now}.', {
        to: x2(1 + 0.08 * 12),
        now: x2(d.growthFactor),
      }),
    );
  if (d.modelFactor < 1)
    tips.push(
      t('Subscription revenue is valued highest: yours counts {now}.', { now: x2(d.modelFactor) }),
    );
  if (d.starFactor < 1.3)
    tips.push(t('More stars: {now} now, up to ×1.5 at five stars.', { now: x2(d.starFactor) }));
  if (d.fitFactor < 1.3)
    tips.push(
      t('Better product fit lifts the comparables: {now} now, up to ×1.4.', {
        now: x2(d.fitFactor),
      }),
    );
  if (v.multiple > 0)
    tips.push(
      t('Every {step} more monthly revenue adds about {add} to the valuation.', {
        step: money(1_000_000, cur),
        add: money(Math.round(1_000_000 * 12 * v.multiple * d.weight), cur),
      }),
    );
  const basis =
    d.basis === 'last-round'
      ? t(
          'Your last round and your growth set the price: investors won’t price a growing company below it.',
        )
      : d.basis === 'revenue'
        ? t('Your revenue sets the price.')
        : d.basis === 'comparables'
          ? t('Comparable companies set the price: revenue is still small for this stage.')
          : t('A blend of your revenue and comparable companies sets the price.');
  return (
    // Folded: the day-one Money screen stays short (the drivers are one tap away).
    <Fold
      id="valuation"
      title={t('Why your valuation is what it is')}
      sub={t('{stage}: about {value} pre-money', {
        stage: stageLabel(d.stage),
        value: money(v.value, cur),
      })}
    >
      <div data-valuation-drivers="">
        <p className="small">{basis}</p>
        <table className="table">
          <tbody>
            <tr>
              <td>
                {t('Revenue: {arr} a year × {m}', { arr: money(v.arr, cur), m: n1(v.multiple) })}
              </td>
              <td className="num">{money(v.revenueBased, cur)}</td>
            </tr>
            <tr>
              <td>
                {t('Comparable {stage} companies here, for your fit and stars', {
                  stage: stageLabel(d.stage),
                })}
              </td>
              <td className="num">{money(v.floor, cur)}</td>
            </tr>
            <tr>
              <td>
                {t('Investors weigh revenue {r} and comparables {c}', {
                  r: pct(d.weight),
                  c: pct(1 - d.weight),
                })}
              </td>
              <td className="num" />
            </tr>
            {d.lastPostMoney > 0 && (
              <tr>
                <td>
                  {t('Your last round {post} × {up} for momentum', {
                    post: money(d.lastPostMoney, cur),
                    up: n1(d.stepUp),
                  })}
                </td>
                <td className="num">{money(d.anchor, cur)}</td>
              </tr>
            )}
          </tbody>
        </table>
        <p className="small muted">
          {t(
            'The multiple: sector {s}, city {city}, revenue model {model}, growth {g} ({gp} a month), stars {st}, stage premium {sp}, climate {cl}.',
            {
              s: x2(d.sectorMultiple),
              city: x2(d.marketDepth * 0.9),
              model: x2(d.modelFactor),
              g: x2(d.growthFactor),
              gp: pct(d.growth, 1),
              st: x2(d.starFactor),
              sp: x2(d.stagePremium),
              cl: x2(d.climate),
            },
          )}
        </p>
        {tips.length > 0 && (
          <>
            <h3 className="cap-h">{t('What would raise it')}</h3>
            <ul className="small">
              {tips.map((x) => (
                <li key={x}>{x}</li>
              ))}
            </ul>
          </>
        )}
        <p className="small muted">
          {t('Investors offer around this, moved by their mood and how your pitch went.')}
        </p>
      </div>
    </Fold>
  );
}
