/**
 * Founder exits: the companies you run. A company you acquire stays a
 * subsidiary (round 7 feedback: "when I acquire a company I don't see them
 * to be able to manage them"): pick it at the top of Company, and merge it
 * in, sell it or shut it down from its card.
 */
import { money } from '../format';
import { t, tx } from '../i18n';
import { chooseCompany, useCompany, useView, type Company } from '../store';
import { Button, Card, Confirm, Stat } from '../ui';
import './exits.css';

const cityOf = (c: Company) => c.marketName;

/** The companies you run, to pick which one the Company and Money screens show. */
export function CompanySwitcher() {
  const { company, companies } = useCompany();
  if (companies.length < 2 || !company) return null;
  return (
    <nav className="company-switch" aria-label={t('Your companies')} data-company-switch="">
      {companies.map((c) => (
        <button
          key={c.id}
          type="button"
          className={c.id === company.id ? 'on' : ''}
          aria-pressed={c.id === company.id}
          onClick={() => chooseCompany(c.id)}
        >
          <strong>{c.name}</strong>
          <span className="small muted">
            {c.parentName
              ? t('Subsidiary of {parent} · {city}', { parent: c.parentName, city: cityOf(c) })
              : c.subsidiaries.length
                ? t('Parent · {n} owned', { n: c.subsidiaries.length })
                : cityOf(c)}
          </span>
        </button>
      ))}
    </nav>
  );
}

/** A company you bought: what it is, and merge, sell or shut it down. */
export function SubsidiaryCard({ c, onSell }: { c: Company; onSell: () => void }) {
  const { send } = useView();
  if (!c.parentId) return null;
  return (
    <Card
      title={t('Owned by {parent}', { parent: c.parentName ?? '' })}
      sub={t('A company you acquired')}
      className="subsidiary-card"
    >
      <div data-subsidiary={c.id} className="stack">
        <p className="small">
          {t(
            'You bought {name}. Run it here like your own company: its team, product, sales and money are in the sections below. When you choose, merge it into {parent}, sell it, or shut it down.',
            { name: c.name, parent: c.parentName ?? '' },
          )}
        </p>
        <div className="kpis">
          <Stat label={t('Cash')} value={money(c.cash, c.currency)} />
          <Stat label={t('Monthly revenue')} value={money(c.monthlyRevenue, c.currency)} />
        </div>
        <div className="row wrap">
          {c.canMerge ? (
            <Confirm
              label={t('Merge into {parent}', { parent: c.parentName ?? '' })}
              confirmLabel={t('Merge it in')}
              variant="primary"
              onConfirm={() =>
                void send({ type: 'company.merge', companyId: c.id }, (r: { message: string }) =>
                  tx(r.message),
                ).then(() => c.parentId && chooseCompany(c.parentId))
              }
            />
          ) : (
            <p className="small muted">
              {t('It trades in {city}: it stays a subsidiary there.', { city: cityOf(c) })}
            </p>
          )}
          <Button variant="secondary" onClick={onSell}>
            {t('Sell it')}
          </Button>
          <Confirm
            label={t('Shut it down')}
            confirmLabel={t('Shut down {name}', { name: c.name })}
            onConfirm={() =>
              void send({ type: 'company.shutdown', companyId: c.id }, (r: { message: string }) =>
                tx(r.message),
              ).then(() => c.parentId && chooseCompany(c.parentId))
            }
          />
        </div>
        <p className="small muted">
          {t(
            'Merging brings its cash, loans, contracts and most customers and staff across (some leave in any merger).',
          )}
        </p>
      </div>
    </Card>
  );
}
