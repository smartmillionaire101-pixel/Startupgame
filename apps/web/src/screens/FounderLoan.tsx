/**
 * Founder exits: what the company owes you (round 7 feedback: "the company
 * owes me money that I loaned it, there's no way to be repaid back").
 */
import { useState } from 'react';
import { money, parseAmount, pct } from '../format';
import { t, tx } from '../i18n';
import { useView, type Company } from '../store';
import { Button, Card, Stat } from '../ui';
import './exits.css';

/** Money → Finance: what the company owes you, and "Repay me". */
export function FounderLoanCard({ c }: { c: Company }) {
  const { send, view } = useView();
  const f = c.founderFinance;
  const [amount, setAmount] = useState('');
  if (!f.loansOn) return null;
  const cur = c.currency;
  const mine = f.founderLoans.find((x) => x.founderId === view.me.id);
  const owed = mine?.owed ?? 0;
  const max = mine?.maxRepay ?? 0;
  const v = Math.min(parseAmount(amount) ?? 0, max);
  const after = f.netBurn > 0 ? (f.available - v) / f.netBurn : null;
  // Only when the company owes you something (a new founder's screens stay short).
  if (owed <= 0) return null;
  return (
    <Card
      title={t('The company owes you')}
      sub={t('Founder loan, interest-free')}
      className="loan-card"
    >
      <div data-founder-loan={owed}>
        <div className="kpis">
          <Stat
            label={t('Outstanding')}
            value={money(owed, cur)}
            tone={owed > 0 ? 'money' : undefined}
          />
          <Stat
            label={t('Can repay now')}
            value={money(max, cur)}
            hint={t('Keeps a month of costs')}
          />
        </div>
        {owed <= 0 ? (
          <p className="small muted">
            {t(
              'The company owes you nothing. Money you put in without shares is a founder loan it repays.',
            )}
          </p>
        ) : f.repayBlocked ? (
          <p className="small bad">{tx(f.repayBlocked)}</p>
        ) : (
          <div className="stack">
            <div className="row">
              <input
                aria-label={t('Amount to repay you')}
                value={amount}
                placeholder={money(max, cur)}
                onChange={(e) => setAmount(e.target.value)}
                style={{ flex: 1, minWidth: 0 }}
              />
              <Button
                variant="ghost"
                disabled={max <= 0}
                onClick={() => setAmount(String(max / 100))}
              >
                {t('All it can')}
              </Button>
            </div>
            {v > 0 && after !== null && (
              <p className={`small${after < 3 ? ' warn' : ''}`}>
                {after < 3
                  ? t(
                      'After this the money lasts about {n} months. Careful: keep enough to pay your people.',
                      {
                        n: Math.max(0, Math.floor(after * 10) / 10),
                      },
                    )
                  : t('After this the money lasts about {n} months.', {
                      n: Math.floor(after * 10) / 10,
                    })}
              </p>
            )}
            <Button
              block
              data-repay-me=""
              disabled={v <= 0}
              onClick={() =>
                void send(
                  { type: 'company.repayFounder', companyId: c.id, amount: v },
                  (r: { message: string }) => tx(r.message),
                ).then(() => setAmount(''))
              }
            >
              {t('Repay me {amount}', { amount: money(v, cur) })}
            </Button>
          </div>
        )}
        <p className="small muted">
          {t(
            'A sale repays your loan before shareholders are paid, and an equity round can repay up to {share} of its money to you.',
            { share: pct(f.roundRepayShare, 0) },
          )}
        </p>
      </div>
    </Card>
  );
}
