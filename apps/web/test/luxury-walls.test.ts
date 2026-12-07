import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { CITY_STYLES, OPTION_GROUPS } from '@runway/engine';
import { buildEstateModel } from '../src/interiors3d/estate-models';
import { luxeLook } from '../src/interiors3d/luxeModels';
import { INNER_TOP, fitOnInnerWall } from '../src/interiors3d/wallFit';

/**
 * Designer luxury round 3. On the inner walls (drawn low so you see into the
 * rooms) a picture, a mirror, a towel rail or a bathroom cabinet hangs within
 * the wall as drawn, at every tier; a Designer gallery that can't stands on a
 * sideboard and an easel. And each city's Designer rug has a pattern from its
 * own tradition.
 */
// (No canvas here: a 2D context that draws nothing, for the painted textures.)
const noop2d = new Proxy(
  {},
  {
    get: (_t, p) =>
      p === 'createLinearGradient' || p === 'createRadialGradient' || p === 'createPattern'
        ? () => ({ addColorStop: () => {} })
        : p === 'getImageData'
          ? () => ({ data: new Uint8ClampedArray(4) })
          : p === 'measureText'
            ? () => ({ width: 0 })
            : () => {},
    set: () => true,
  },
);
HTMLCanvasElement.prototype.getContext = (() => noop2d) as never;

const boxOf = (g: THREE.Object3D) => {
  const b = new THREE.Box3();
  g.updateMatrixWorld(true);
  for (const c of g.children) if (!c.userData.contactShadow) b.expandByObject(c);
  return b;
};

describe('things on an inner wall hang within it', () => {
  const things: [string, number][] = [];
  for (const id of ['art', 'towels', 'cabinet', 'hallmirror'])
    for (const tier of [1, 2, 3]) things.push([id, tier]);
  things.push(['art', 4]);
  for (const [id, tier] of things)
    for (const lift of [0, 0.3])
      it(`${id} tier ${tier}${lift ? ', hung a step higher' : ''}`, () => {
        const d = 1;
        const g = buildEstateModel(id, { w: 1, d, tier, seed: 3 }).group;
        const before = boxOf(g);
        const fit = fitOnInnerWall(g, d, lift);
        g.scale.setScalar(fit.scale);
        g.position.copy(fit.offset);
        g.position.y += lift;
        const after = boxOf(g);
        expect(after.max.y, 'under the wall top').toBeLessThanOrEqual(INNER_TOP + 1e-6);
        expect(after.min.y, 'off the floor').toBeGreaterThanOrEqual(-0.01);
        // Still flat on the wall behind it (z = -d/2).
        expect(Math.abs(after.min.z - before.min.z * fit.scale - fit.offset.z)).toBeLessThan(1e-6);
        expect(after.min.z).toBeLessThan(-d / 2 + 0.1);
      });

  it('a Designer gallery on a low wall stands on the floor (an easel, a sideboard)', () => {
    const g = buildEstateModel('art', { w: 1, d: 1, tier: 4, seed: 3, standing: true }).group;
    const b = boxOf(g);
    expect(b.min.y).toBeLessThan(0.02);
    expect(b.max.y).toBeGreaterThan(1.4);
  });
});

describe('the Designer rugs, a pattern per city', () => {
  const want: Record<string, string> = {
    lagos: 'adire',
    nairobi: 'stripes',
    accra: 'kente',
    freetown: 'border',
    kigali: 'kilim',
    johannesburg: 'abstract',
    cairo: 'kilim',
    dubai: 'medallion',
    london: 'medallion',
    'san-francisco': 'midcentury',
  };
  for (const [city, pattern] of Object.entries(want))
    it(`${city}: ${pattern}`, () => {
      const velvet = CITY_STYLES[city as keyof typeof CITY_STYLES]!.luxe!.velvets[0]!;
      const swatch = OPTION_GROUPS.luxeFinish.options.find((o) => o.id === velvet)!.swatch!;
      expect(luxeLook(swatch).pattern).toBe(pattern);
    });

  it('builds every pattern', () => {
    for (const o of OPTION_GROUPS.luxeFinish.options) {
      const m = buildEstateModel('rug', { w: 3, d: 2, tier: 4, tint: o.swatch });
      expect(m.group.children.length).toBeGreaterThan(0);
    }
  });
});
