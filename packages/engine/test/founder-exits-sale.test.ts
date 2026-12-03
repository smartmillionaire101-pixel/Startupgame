/**
 * Founder exits (FOUNDER_EXITS_NOTE), round 7 feedback: "I want to sell my
 * business, there's no way to do so". Bids from fictional buyers, inbound
 * offers, negotiation, the payout by the cap table and the exit record.
 */
import { describe, expect, it } from 'vitest';
import { produce } from 'immer';
import { ACQUIRERS } from '../src/data/acquirers.js';
import {
  fairValue,
  founderTake,
  namedWaterfall,
  SALE,
  settleSaleOffers,
} from '../src/companysale.js';
import { playerView } from '../src/views.js';
import type { AcquisitionTerms, World } from '../src/types.js';
import { companyOf, moneyByCurrency, run, tryRun } from './helpers.js';
import { F, co, personal, seriesA, world } from './founder-exits-helpers.js';

describe('selling the company', () => {
  it('puts the company up for sale and fictional buyers bid from fair value and fundamentals', () => {
    let w = seriesA(world(true));
    const fair = fairValue(w, co(w));
    w = run(w, F, { type: 'company.sale.start', companyId: co(w).id }).world;
    const sale = playerView(w, F)!.companies[0]!.sale!;
    expect(sale.forSale).toBe(true);
    expect(sale.offers.length).toBeGreaterThanOrEqual(SALE.bids[0]);
    const names = new Set(ACQUIRERS.map((a) => a.name));
    for (const o of sale.offers) {
      expect(names.has(o.buyer)).toBe(true);
      expect(o.price).toBeGreaterThan(fair * 0.7);
      // The payout card: your line first, highlighted, with real names.
      expect(o.waterfall[0]!.you).toBe(true);
      expect(o.waterfall.some((l) => /^sec:|^pool$/.test(l.name))).toBe(false);
      expect(o.take.net).toBeGreaterThan(0);
    }
    // A strategic in the company's sector pays a premium and a retention package.
    expect(sale.offers.some((o) => o.premiumPct > 0)).toBe(true);
    // Asking again straight away is refused (a cooldown on soliciting bids).
    const again = tryRun(w, F, { type: 'company.sale.start', companyId: co(w).id });
    expect(again.ok).toBe(false);
  });

  it('accepting an offer pays the founder by the cap table and the company leaves their control', () => {
    let w = seriesA(world(true), 'offer');
    w = run(w, F, {
      type: 'company.contribute',
      companyId: co(w).id,
      amount: 2_000_000,
      as: 'loan',
    }).world;
    const c = co(w);
    const start = moneyByCurrency(w);

    const offer = playerView(w, F)!.companies[0]!.sale!.offers[0]!;
    const expected = founderTake(w, c, offer.price, w.players[F]!);
    const before = personal(w);
    w = run(w, F, { type: 'deal.act', dealId: offer.dealId, action: 'accept' }).world;
    // The fund on the cap table votes; it is paid at least what it put in, so it says yes.
    const sold = w.companies[c.id]!;
    expect(sold.status).toBe('acquired');
    expect(moneyByCurrency(w)).toEqual(start);
    const got = personal(w) - before;
    // Share after preferences, less capital gains tax, plus the loan back (and any retention).
    expect(got).toBeGreaterThanOrEqual(expected.net);
    const exit = w.players[F]!.exits!.at(-1)!;
    expect(exit).toMatchObject({ companyId: c.id, buyer: offer.buyer, founder: true });
    expect(exit.loanRepaid).toBe(2_000_000);
    expect(playerView(w, F)!.exits[0]!.companyId).toBe(c.id);
    expect(w.players[F]!.realised!.proceeds).toBeGreaterThan(0);
  });

  it('negotiates: a buyer meets a counter up to its walk-away, or walks', () => {
    let w = seriesA(world(true), 'offer');
    const offer = playerView(w, F)!.companies[0]!.sale!.offers[0]!;
    // A modest counter: they meet it or come back with their best.
    const r = run(w, F, {
      type: 'deal.act',
      dealId: offer.dealId,
      action: 'counter',
      terms: { price: Math.round(offer.price * 1.08) },
    }).world;
    const d = r.deals[offer.dealId]!;
    expect(['open', 'accepted']).toContain(d.status);
    if (d.status === 'open')
      expect((d.terms as AcquisitionTerms).price).toBeGreaterThan(offer.price);
    // A greedy counter: they walk away.
    w = run(w, F, {
      type: 'deal.act',
      dealId: offer.dealId,
      action: 'counter',
      terms: { price: offer.price * 3 },
    }).world;
    expect(w.deals[offer.dealId]!.status).toBe('declined');
  });

  it('companies doing well get inbound offers at month end (a phone alert), deterministically', () => {
    const go = () => {
      let w = seriesA(world(true));
      // Month ends with the numbers held strong (the sale step alone).
      for (let i = 0; i < 24; i++)
        w = produce(w, (x) => {
          const m = x.markets.london!;
          m.month += 1;
          settleSaleOffers(x, 'london', m.month);
        });
      return w;
    };
    const a = go();
    const b = go();
    const bids = (w: World) =>
      Object.values(w.deals).filter(
        (d) => d.companyId === co(w).id && d.terms.kind === 'acquisition',
      );
    expect(bids(a).length).toBeGreaterThan(0);
    expect(bids(a).map((d) => d.terms)).toEqual(bids(b).map((d) => d.terms));
    expect((a.inbox[F] ?? []).some((n) => /wants to buy/.test(n.text))).toBe(true);
    // A weak company gets none.
    let weak = world(true);
    for (let i = 0; i < 24; i++)
      weak = produce(weak, (x) => {
        x.markets.london!.month += 1;
        settleSaleOffers(x, 'london', x.markets.london!.month);
      });
    expect(bids(weak)).toEqual([]);
  });

  it('a waterfall never shows raw ids or two people with the same name', () => {
    const w = produce(seriesA(world(true)), (x) => {
      const c = companyOf(x, F);
      c.capTable.holdings['sec:london'] = { shares: 1000, kind: 'investor' };
      c.staff.push(
        { ...(c.staff[0] ?? ({} as never)), id: 's_dup1', name: 'Olivia Hughes', role: 'engineer' },
        { ...(c.staff[0] ?? ({} as never)), id: 's_dup2', name: 'Olivia Hughes', role: 'sales' },
      );
      c.capTable.holdings.s_dup1 = { shares: 500, kind: 'staff' };
      c.capTable.holdings.s_dup2 = { shares: 300, kind: 'staff' };
    });
    const lines = namedWaterfall(w, co(w), 100_000_000_00, F);
    expect(lines[0]!.you).toBe(true);
    expect(lines.map((l) => l.name)).toContain('Secondary buyers (London)');
    const names = lines.map((l) => l.name);
    expect(new Set(names).size).toBe(names.length);
  });
});
