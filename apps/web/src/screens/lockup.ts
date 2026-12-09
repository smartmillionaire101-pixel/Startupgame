import { t } from '../i18n';

/**
 * What a lock-up says: how long is left (round 8: "442 months" was the
 * month number, read as a wait), or the month for worlds before it.
 */
export function lockupLabel(
  x: { lockedUntil: number | null; lockedMonths?: number | null },
  stop = '',
): string {
  if (x.lockedMonths !== undefined && x.lockedMonths !== null)
    return x.lockedMonths === 1
      ? t('You can sell next month') + stop
      : t('You can sell in {n} months', { n: x.lockedMonths }) + stop;
  return t('Locked until month {n}', { n: x.lockedUntil ?? 0 }) + stop;
}
