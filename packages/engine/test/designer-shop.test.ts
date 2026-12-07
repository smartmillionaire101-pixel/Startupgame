import { describe, expect, it } from 'vitest';
import { produce } from 'immer';
import {
  FURNITURE,
  LUXE_SLOTS,
  SELL_BACK,
  furnitureItem,
  topTierOf,
} from '../src/data/lifestyle-shop.js';
import { FLOOR_FINISHES, WALL_FINISHES } from '../src/data/home-style.js';
import { boostsOf } from '../src/homestyle.js';
import { shopCatalogView } from '../src/catalog.js';
import { furnitureIn, shopView } from '../src/shop.js';
import { getMarket } from '../src/helpers.js';
import { DESIGNER_LUXURY_NOTE, LIQUIDITY_NOTE } from '../src/releases.js';
import { playerView } from '../src/views.js';
import type { World } from '../src/types.js';
import { addFounder, careerWorld, run, tryRun } from './helpers.js';

/**
 * Designer luxury in the shop: a fourth, Designer tier for the luxe slots
 * (the Chesterfield, the four-poster, the chandelier…), priced well above
 * Luxury, sold in every shop view and the catalogue, with its comfort and
 * sell-back; and the richer finishes (herringbone, marble, panelling, jewel
 * paints). Older worlds sell none of it.
 */
const F = 'u_founder';
const me = (w: World) => w.players[F]!;
const cash = (w: World) => w.accounts[me(w).accounts.local]!.balance;

function world(note: string): World {
  const w0 = run(careerWorld(42, ['lagos']), null, {
    type: 'system.announce',
    id: note,
    text: 'Notes.',
  }).world;
  return produce(addFounder(w0), (d) => {
    d.accounts[d.players[F]!.accounts.local]!.balance += 50_000_000_00;
  });
}

const designer = FURNITURE.filter((f) => f.tier === 4);

describe('the Designer tier: the data', () => {
  it('one Designer piece for each luxe slot, and only those', () => {
    expect(designer.map((f) => f.slot).sort()).toEqual([...LUXE_SLOTS].sort());
    for (const s of LUXE_SLOTS) expect(topTierOf(s)).toBe(4);
    expect(topTierOf('kitchen')).toBe(3);
  });

  it('priced clearly above Luxury, with more comfort and bigger need boosts', () => {
    for (const f of designer) {
      const lux = furnitureItem(`${f.slot}-3`)!;
      expect(f.priceCol, f.id).toBeGreaterThanOrEqual(lux.priceCol * 1.5);
      expect(f.comfort, f.id).toBeGreaterThan(lux.comfort);
      for (const v of Object.values(boostsOf(f.id))) expect(v).toBe(4);
      // A name of its own (no real brands), not the local power name.
      expect(f.label.length, f.id).toBeGreaterThan(5);
    }
  });

  it('the luxury finishes are marked and priced', () => {
    for (const id of ['herringbone', 'marble-dark'])
      expect(FLOOR_FINISHES.find((f) => f.id === id)?.luxe, id).toBe(true);
    for (const id of ['emerald', 'oxblood', 'sapphire', 'panelled', 'wainscot'])
      expect(WALL_FINISHES.find((f) => f.id === id)?.luxe, id).toBe(true);
  });
});

describe('the Designer tier in the shop', () => {
  it('sold with the note: in the shop view, the catalogue and the till', () => {
    let w = world(DESIGNER_LUXURY_NOTE);
    const m = getMarket(w, 'lagos');
    const shop = shopView(w, m).furniture;
    for (const f of designer) {
      expect(furnitureIn(w, f.id), f.id).toBeDefined();
      const row = shop.find((x) => x.id === f.id)!;
      expect(row.tier).toBe(4);
      expect(row.price).toBeGreaterThan(shop.find((x) => x.id === `${f.slot}-3`)!.price);
      expect(shopCatalogView(w, me(w)).prices[f.id], f.id).toBe(row.price);
    }
    // Buy the Chesterfield over a Luxury sofa: the old one sells back.
    w = run(w, F, { type: 'home.buy', itemId: 'sofa-3' }).world;
    const paid3 = me(w).home!.items.find((x) => x.slot === 'sofa')!.paid;
    const before = cash(w);
    const r = run(w, F, { type: 'home.buy', itemId: 'sofa-4' });
    w = r.world;
    const sofa = me(w).home!.items.find((x) => x.slot === 'sofa')!;
    expect(sofa.itemId).toBe('sofa-4');
    const price = shop.find((x) => x.id === 'sofa-4')!.price;
    expect(cash(w)).toBe(before - price + Math.round(paid3 * SELL_BACK.furniture));
    // More comfort than with the Luxury one.
    const comfort3 = (r.result as { comfort: number }).comfort;
    const w3 = run(world(DESIGNER_LUXURY_NOTE), F, { type: 'home.buy', itemId: 'sofa-3' }).world;
    const view = (x: World) =>
      (playerView(x, F)!.me as unknown as { home: { comfort: number } }).home.comfort;
    expect(comfort3).toBeGreaterThan(view(w3));
    // Selling it on (buying back down) returns 40% of what it cost.
    const b2 = cash(w);
    w = run(w, F, { type: 'home.buy', itemId: 'sofa-1' }).world;
    const p1 = me(w).home!.items.find((x) => x.slot === 'sofa')!.paid;
    expect(cash(w)).toBe(b2 - p1 + Math.round(price * SELL_BACK.furniture));
  });

  it('the luxury finishes: on sale with the note', () => {
    const w = world(DESIGNER_LUXURY_NOTE);
    const hs = (
      playerView(w, F)!.me as unknown as {
        homeStyle: { floors: { id: string }[]; walls: { id: string }[] };
      }
    ).homeStyle;
    expect(hs.floors.map((f) => f.id)).toContain('herringbone');
    expect(hs.walls.map((f) => f.id)).toContain('panelled');
    const before = cash(w);
    const r = run(w, F, { type: 'home.finish', surface: 'wall', finish: 'emerald', floor: 0 });
    expect(cash(r.world)).toBeLessThan(before);
    expect(me(r.world).homeStyle?.wall).toBe('emerald');
  });

  it('an older world sells none of it, anywhere', () => {
    const w = world(LIQUIDITY_NOTE);
    const m = getMarket(w, 'lagos');
    expect(shopView(w, m).furniture.some((f) => f.tier === 4)).toBe(false);
    const prices = shopCatalogView(w, me(w)).prices;
    for (const f of designer) {
      expect(furnitureIn(w, f.id)).toBeUndefined();
      expect(prices[f.id]).toBeUndefined();
      const r = tryRun(w, F, { type: 'home.buy', itemId: f.id });
      expect(r.ok).toBe(false);
      if (!r.ok) expect(r.error.code).toBe('home.item');
    }
    // Tier 3 is still on sale.
    expect(prices['sofa-3']).toBeGreaterThan(0);
    const hs = (
      playerView(w, F)!.me as unknown as {
        homeStyle: { floors: { id: string }[]; walls: { id: string }[] };
      }
    ).homeStyle;
    expect(hs.floors.map((f) => f.id)).not.toContain('herringbone');
    expect(hs.walls.map((f) => f.id)).not.toContain('emerald');
    const f = tryRun(w, F, {
      type: 'home.finish',
      surface: 'floor',
      finish: 'herringbone',
      floor: 0,
    });
    expect(f.ok).toBe(false);
  });
});
