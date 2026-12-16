/**
 * Founder → investor: the sectors you back and a typical cheque
 * (`player.becomeInvestor`). On Me's career moves and on the Capital
 * Allocator's angel and fund paths (player feedback: "when I click to raise
 * a fund it brings me to my cap table instead of letting me set up").
 */
import { useState } from 'react';
import type { Industry, Stage } from '@runway/engine';
import { amountInput, parseAmount } from '../format';
import { t, tx } from '../i18n';
import { useView } from '../store';
import { Button, Field } from '../ui';

export function BecomeInvestor({ label }: { label?: string }) {
  const { view, send, meta } = useView();
  const [sectors, setSectors] = useState<Industry[]>(['fintech']);
  const [check, setCheck] = useState(amountInput(Math.round(view.market.costOfLiving * 2)));
  return (
    <div className="stack" data-become-investor>
      <p className="small muted">
        {t('Founder → investor: needs a year of living costs in savings.')}
      </p>
      <div className="chips">
        {meta?.industries.map((i) => (
          <button
            key={i.id}
            className="chip"
            aria-pressed={sectors.includes(i.id as Industry)}
            onClick={() =>
              setSectors((s) =>
                s.includes(i.id as Industry)
                  ? s.filter((x) => x !== i.id)
                  : [...s, i.id as Industry],
              )
            }
          >
            {tx(i.label)}
          </button>
        ))}
      </div>
      <Field label={t('Typical cheque')}>
        {(id) => <input id={id} value={check} onChange={(e) => setCheck(e.target.value)} />}
      </Field>
      <Button
        variant="subtle"
        disabled={!sectors.length}
        onClick={() =>
          void send(
            {
              type: 'player.becomeInvestor',
              investor: {
                sectors,
                stages: ['pre-seed', 'seed'] as Stage[],
                checkSize: parseAmount(check) ?? 0,
              },
            },
            (r: { message: string }) => tx(r.message),
          )
        }
      >
        {label ?? t('Become an angel')}
      </Button>
    </div>
  );
}
