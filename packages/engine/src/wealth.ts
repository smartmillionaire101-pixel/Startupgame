/**
 * Realised vs unrealised wealth (blueprint §7.4, Founder Journey 5): what
 * you can spend today, what you own but can't spend yet, and what you owe.
 * Shares are never cash: they are marked at the last round (private) or at
 * the market price (listed), and listed shares under lock-up are illiquid.
 */
import { indexHolderId, indexNav } from './exchange.js';
import { syndicateStake } from './syndicates.js';
import { propertiesOf, priceOf } from './property.js';
import { getMarket } from './helpers.js';
import { valueIn } from './ledger.js';
import {
  discountBps,
  referencePrice,
  secondaryBlocker,
  secondaryCap,
  secondaryPrice,
} from './exits.js';
import { lockupEnd } from './exits.js';
import { founderExitsOn, round8On } from './releases.js';
import type { Player, World } from './types.js';

export type ShareKind = 'private' | 'locked' | 'sellable';

export function wealthView(world: World, p: Player) {
  const home = getMarket(world, p.market);
  const cur = home.data.currency;
  const local = world.accounts[p.accounts.local]?.balance ?? 0;
  const usd = p.accounts.usd ? (world.accounts[p.accounts.usd]?.balance ?? 0) : 0;
  const cash = local + valueIn(world, usd, 'USD', cur);

  const items: {
    companyId: string;
    name: string;
    kind: ShareKind;
    shares: number;
    /** In your home currency. */
    value: number;
    /** Price per share used (the company's currency). */
    price: number;
    currency: string;
    lockedUntil: number | null;
    /** Round 8: months of lock-up left, when locked (screens say this, not the month). */
    lockedMonths?: number | null;
    /**
     * Founder exits: your own private company's secondary, so the mark and a
     * sale agree: the price a buyer pays per share (company currency), its
     * discount to the mark, what the cap lets you sell, and why not if not.
     */
    secondary?: {
      price: number;
      discountBps: number;
      capBps: number;
      /** Selling the whole cap at that price, before tax, in your home currency. */
      capValue: number;
      blocked: string | null;
    };
  }[] = [];
  for (const c of Object.values(world.companies)) {
    if (c.status !== 'active') continue;
    const h = c.capTable.holdings[p.id];
    const safes = c.capTable.safes
      .filter((s) => s.holderId === p.id)
      .reduce((a, s) => a + s.amount, 0);
    if (!(h && h.shares > 0) && safes <= 0) continue;
    const m = getMarket(world, c.market);
    const listed = c.ipo?.status === 'listed';
    const price = listed ? (c.ipo!.price ?? 0) : referencePrice(c);
    const shares = h?.shares ?? 0;
    const lockedUntil = listed ? lockupEnd(world, c.ipo!, p.id) : 0;
    const kind: ShareKind = !listed ? 'private' : lockedUntil > m.month ? 'locked' : 'sellable';
    items.push({
      companyId: c.id,
      name: c.name,
      kind,
      shares,
      // A SAFE is marked at cost until it converts.
      value: valueIn(world, Math.round(shares * price) + safes, m.data.currency, cur),
      price: Math.round(price * 100) / 100,
      currency: m.data.currency,
      lockedUntil: kind === 'locked' ? lockedUntil : null,
      ...(round8On(world)
        ? { lockedMonths: kind === 'locked' ? lockedUntil - m.month : null }
        : {}),
      ...(founderExitsOn(world) && !listed && c.founderIds.includes(p.id) && price > 0 && shares > 0
        ? {
            secondary: (() => {
              // The outside secondary fund is always there: the price the card can promise.
              const sp = secondaryPrice(c, 'outside', world);
              const cap = secondaryCap(world, c).bps;
              return {
                price: Math.round(sp * 100) / 100,
                discountBps: discountBps(world, c, 'outside'),
                capBps: cap,
                capValue: valueIn(
                  world,
                  Math.round(((shares * cap) / 10_000) * sp),
                  m.data.currency,
                  cur,
                ),
                blocked: secondaryBlocker(world, c, p, 100),
              };
            })(),
          }
        : {}),
    });
  }
  // Investor career: your share of each syndicate you're in, at its mark (private).
  for (const s of Object.values(world.syndicates ?? {})) {
    if (s.leadId !== p.id && !s.backers.some((b) => b.playerId === p.id)) continue;
    const v = syndicateStake(world, s, p.id);
    if (v <= 0) continue;
    const sm = getMarket(world, s.market);
    items.push({
      companyId: s.id,
      name: s.name,
      kind: 'private',
      shares: 0,
      value: valueIn(world, v, sm.data.currency, cur),
      price: 0,
      currency: sm.data.currency,
      lockedUntil: null,
    });
  }
  // Investor career: city index fund units, sellable any month.
  for (const m of Object.values(world.markets)) {
    const units = m?.exchange?.units[p.id] ?? 0;
    if (!m || units <= 0) continue;
    const unit = indexNav(world, m) / Math.max(1e-9, m.exchange!.totalUnits);
    items.push({
      companyId: indexHolderId(m.id),
      name: `${m.data.name} index fund`,
      kind: 'sellable',
      shares: Math.round(units * 100) / 100,
      value: valueIn(world, Math.round(units * unit), m.data.currency, cur),
      price: Math.round(unit * 100) / 100,
      currency: m.data.currency,
      lockedUntil: null,
    });
  }
  const sum = (k: ShareKind) => items.filter((x) => x.kind === k).reduce((a, x) => a + x.value, 0);

  let propertyValue = 0;
  let mortgages = 0;
  for (const x of Object.values(propertiesOf(world))) {
    if (x.ownerId !== p.id) continue;
    const mc = getMarket(world, x.market).data.currency;
    propertyValue += valueIn(world, priceOf(world, x), mc, cur);
    mortgages += valueIn(world, x.mortgage?.outstanding ?? 0, mc, cur);
  }
  const loans = p.loans.reduce(
    (a, l) => a + valueIn(world, l.outstanding, world.markets[l.market]?.data.currency ?? cur, cur),
    0,
  );
  const r = p.realised;
  const conv = (v: number) => (r ? valueIn(world, v, r.currency, cur) : 0);
  const shares = { private: sum('private'), locked: sum('locked'), sellable: sum('sellable') };
  const shareTotal = shares.private + shares.locked + shares.sellable;
  return {
    currency: cur,
    /** Money in your personal accounts: the only part you can spend today. */
    liquid: cash,
    cash: { local, usd },
    /** Shares at their mark: not cash until you sell. */
    shares: { ...shares, total: shareTotal, items },
    property: { value: propertyValue, mortgages, equity: propertyValue - mortgages },
    liabilities: { loans, mortgages, total: loans + mortgages },
    /** Everything you own but can't spend today. */
    illiquid: shareTotal + propertyValue - mortgages,
    netWorth: cash + shareTotal + propertyValue - mortgages - loans,
    /** Cash actually received from selling shares, the gain over cost, and the tax paid. */
    realised: {
      proceeds: conv(r?.proceeds ?? 0),
      gains: conv(r?.gains ?? 0),
      tax: conv(r?.tax ?? 0),
    },
  };
}
