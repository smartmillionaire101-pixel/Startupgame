/**
 * Designer luxury: the catalogue's fourth tier ("Designer", engine
 * DESIGNER_LUXURY_NOTE), drawn procedurally like ./furniture.ts's low-poly
 * builders (no external assets): a deep-buttoned velvet Chesterfield, a
 * four-poster bed with an upholstered headboard, a marble dining table with
 * velvet chairs and a candelabra, a crystal chandelier, a gallery wall in
 * gilt frames, an antique medallion rug, palms in stone urns (and now and
 * then a sculpture on a plinth), a lacquered dressing room, a cinema in a
 * lacquered cabinet, a partners desk, a panelled library with its ladder and
 * a valve hi-fi with brass horns.
 *
 * Each takes the item's bought finish (`o.tint`, the wood finish's swatch) as
 * its velvet and its wood: forest velvet reads emerald, walnut an oxblood
 * velvet on dark walnut, white an ivory velvet on white lacquer, black ash an
 * ebony, light oak a cognac. Brass and marble are part of the range.
 */
import * as THREE from 'three';
import { Kit, RUG_Y, floorTexture, mat, paintingTexture, screenTexture, tone } from './kit';
import type { Builder, Model } from './furniture';

const GOLD = '#d9b44a';
const gold = { metal: 0.55, rough: 0.28, emissive: '#5a420f', emissiveIntensity: 0.45 };
const MARBLE = '#f2eee8';
const CRYSTAL = '#eef6ff';
const LINEN = '#f6f1e6';

interface LuxeLook {
  velvet: string;
  wood: string;
  /** Piping, cushions and bolsters. */
  trim: string;
  /** The rug's field and its medallion. */
  rug: string;
  accent: string;
}

/**
 * The Designer tier's finishes (engine OPTION_GROUPS.luxeFinish, by swatch)
 * as a velvet, a wood, a trim and a rug: each city's look in the range.
 */
const LOOK: Record<string, Omit<LuxeLook, 'trim'> & { trim?: string }> = {
  // The wood finishes.
  '#c99a66': { velvet: '#a5612c', wood: '#8a5a32', rug: '#6b8f71', accent: '#e2c48a' }, // cognac on oak
  '#eeeae2': { velvet: '#ece2cf', wood: '#f4f0e8', rug: '#e9dfca', accent: '#c9a24a' }, // ivory on white
  '#2b2a28': { velvet: '#2a2930', wood: '#1f1d1c', rug: '#3a3a40', accent: '#c9a24a' }, // ebony
  '#6b4428': { velvet: '#6e1f2d', wood: '#4a2a17', rug: '#6e1f2d', accent: '#b8862c' }, // oxblood on walnut
  '#1f6e52': { velvet: '#1f6e52', wood: '#3e2414', rug: '#1f6e52', accent: '#b8862c' }, // forest
  // The cities' velvets.
  '#17634a': { velvet: '#17634a', wood: '#3e2414', rug: '#17634a', accent: '#c9a24a' }, // Lagos emerald
  '#2f6f9a': {
    velvet: '#2f6f9a',
    wood: '#d8c09a',
    trim: '#f1e7d2',
    rug: '#e8dcc2',
    accent: '#2f6f9a',
  }, // Nairobi: ocean blue on carved pale wood, kikoi stripes
  '#d1a01f': {
    velvet: '#d1a01f',
    wood: '#4a2a17',
    trim: '#1f6e52',
    rug: '#1f6e52',
    accent: '#c43a2a',
  }, // Accra: kente gold, green and red
  '#869e7a': {
    velvet: '#869e7a',
    wood: '#c09060',
    trim: '#c08a2c',
    rug: '#c08a2c',
    accent: '#f1e7d2',
  }, // Freetown: sage and ochre on light oak
  '#8f3b1f': {
    velvet: '#8f3b1f',
    wood: '#1c1b1a',
    trim: '#efe6d6',
    rug: '#efe6d6',
    accent: '#1c1a18',
  }, // Kigali: russet on black ash, black and white
  '#3a3d42': {
    velvet: '#3a3d42',
    wood: '#18191b',
    trim: '#d1a020',
    rug: '#d1a020',
    accent: '#18191b',
  }, // Johannesburg: charcoal and mustard on black steel
  '#17837f': {
    velvet: '#17837f',
    wood: '#4a2a17',
    trim: '#1f3f86',
    rug: '#1f3f86',
    accent: '#d9b44a',
  }, // Cairo: turquoise and lapis, brass, walnut
  '#1f2c52': {
    velvet: '#1f2c52',
    wood: '#4a2a17',
    trim: '#6e2230',
    rug: '#6e2230',
    accent: '#c9a24a',
  }, // London: navy with oxblood, walnut
};

/** The velvet, wood, trim and rug for a finish (or a colour), emerald on dark walnut by default. */
export function luxeLook(tint?: string): LuxeLook {
  const t = tint?.toLowerCase();
  const hit = t ? LOOK[t] : undefined;
  const velvet = hit?.velvet ?? t ?? '#17634a';
  const wood = hit?.wood ?? '#3e2414';
  // Piping and cushions in a contrast: gold on dark velvets, deep green on pale ones.
  const l = new THREE.Color(velvet).getHSL({ h: 0, s: 0, l: 0 }).l;
  return {
    velvet,
    wood,
    trim: hit?.trim ?? (l > 0.6 ? '#1f4d3c' : GOLD),
    rug: hit?.rug ?? velvet,
    accent: hit?.accent ?? '#b8862c',
  };
}

const velvetOpts = { rough: 0.95 };
const lacquer = { rough: 0.22 };

/** Deep buttons over a tufted panel (a grid of small dimples), facing +z at z. */
function buttons(
  k: Kit,
  colour: string,
  x0: number,
  x1: number,
  y0: number,
  y1: number,
  z: number,
  cols: number,
  rows: number,
) {
  const dark = tone(colour, -0.35);
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols + (r % 2 ? -1 : 0); c++) {
      const off = r % 2 ? 0.5 : 0;
      const x = x0 + ((c + 0.5 + off) / cols) * (x1 - x0);
      const y = y0 + ((r + 0.5) / rows) * (y1 - y0);
      k.sphere(0.03, dark, x, y, z, { seg: 6, sz: 0.5 });
    }
}

/** A row of gilt nailheads from (x0, z0) to (x1, z1) at height y: the trim that reads from above. */
function nailheads(k: Kit, x0: number, z0: number, x1: number, z1: number, y: number, step = 0.07) {
  const n = Math.max(2, Math.round(Math.hypot(x1 - x0, z1 - z0) / step));
  for (let i = 0; i <= n; i++)
    k.sphere(0.016, GOLD, x0 + ((x1 - x0) * i) / n, y, z0 + ((z1 - z0) * i) / n, {
      ...gold,
      seg: 6,
      noShadow: true,
    });
}

// ---------------------------------------------------------------------------
// The living room

const sofa: Builder = (k, o, m) => {
  const L = luxeLook(o.tint);
  const w = Math.min(o.w - 0.1, 2.7);
  const d = Math.min(o.d - 0.05, 0.98);
  const v = L.velvet;
  // Bun feet in brass, a dark plinth.
  for (const sx of [-1, 1])
    for (const sz of [-1, 1])
      k.sphere(0.05, GOLD, (sx * (w - 0.2)) / 2, 0.05, (sz * (d - 0.2)) / 2, { ...gold, seg: 8 });
  k.box(w, 0.1, d, L.wood, 0, 0.08, 0, { round: 0.02, ...lacquer });
  // The base, the seat cushions (one long bench seat, buttoned), the back.
  k.box(w - 0.1, 0.22, d - 0.06, tone(v, -0.06), 0, 0.18, 0.02, { round: 0.05, ...velvetOpts });
  const seats = Math.max(2, Math.min(3, Math.round(w / 0.8)));
  const sw = (w - 0.5) / seats;
  for (let i = 0; i < seats; i++) {
    const x = -w / 2 + 0.25 + sw * (i + 0.5);
    k.box(sw - 0.02, 0.13, d - 0.32, v, x, 0.4, 0.09, { round: 0.06, ...velvetOpts });
    // Buttoned on top too (what you see of it from above).
    for (let bx = 0; bx < 3; bx++)
      for (let bz = 0; bz < 2; bz++)
        k.sphere(
          0.028,
          tone(v, -0.35),
          x - sw / 3 + (bx * sw) / 3,
          0.53,
          0.09 - (d - 0.32) / 4 + (bz * (d - 0.32)) / 2,
          { seg: 6, sy: 0.5 },
        );
    m.seats.push(new THREE.Vector3(x, 0.52, 0.1));
  }
  // The deep-buttoned back, the same height as the arms (a Chesterfield).
  const backZ = -d / 2 + 0.13;
  k.box(w - 0.06, 0.62, 0.24, v, 0, 0.18, backZ, { round: 0.07, ...velvetOpts });
  buttons(k, v, -w / 2 + 0.3, w / 2 - 0.3, 0.42, 0.76, backZ + 0.125, Math.round(w * 4), 4);
  // Deep-buttoned along the top of the back too, and a gilt nailhead line.
  buttons(k, v, -w / 2 + 0.3, w / 2 - 0.3, 0.8, 0.8, backZ, Math.round(w * 4), 1);
  nailheads(k, -w / 2 + 0.15, backZ + 0.125, w / 2 - 0.15, backZ + 0.125, 0.78);
  // Rolled arms (scrolls along the depth) on solid sides.
  for (const sx of [-1, 1]) {
    const x = (sx * (w - 0.2)) / 2;
    k.box(0.2, 0.52, d - 0.04, tone(v, -0.03), x, 0.18, 0, { round: 0.05, ...velvetOpts });
    k.cyl(0.16, 0.16, d - 0.02, v, x + sx * 0.04, 0.66, -(d - 0.02) / 2, {
      rx: Math.PI / 2,
      seg: 16,
      ...velvetOpts,
    });
    // The scroll's face, pleated, and nailheads down the arm.
    k.cyl(0.17, 0.17, 0.02, tone(v, 0.1), x + sx * 0.04, 0.66, d / 2 - 0.01, {
      rx: Math.PI / 2,
      seg: 16,
    });
    k.sphere(0.035, tone(v, -0.4), x + sx * 0.04, 0.66, d / 2 + 0.005, { seg: 6, sz: 0.5 });
    nailheads(k, x + sx * 0.04, -d / 2 + 0.05, x + sx * 0.04, d / 2 - 0.05, 0.83);
  }
  // Piping in brass along the plinth, a long bolster and cushions.
  k.box(w - 0.02, 0.018, 0.02, GOLD, 0, 0.18, d / 2 - 0.01, gold);
  k.cyl(0.09, 0.09, 0.5, L.trim, -w / 2 + 0.55, 0.58, backZ + 0.2, { rz: Math.PI / 2, seg: 12 });
  k.box(0.36, 0.34, 0.12, L.trim, w / 2 - 0.5, 0.52, backZ + 0.2, { round: 0.07, rx: -0.2 });
  k.box(0.3, 0.3, 0.1, tone(v, 0.25), w / 2 - 0.85, 0.52, backZ + 0.22, { round: 0.06, rx: -0.2 });
};

const tv: Builder = (k, o, m) => {
  const L = luxeLook(o.tint);
  const z = -o.d / 2 + 0.28;
  const cw = Math.min(o.w - 0.05, 2.1);
  // A lacquered console on brass legs, its front fluted, brass trim.
  for (const sx of [-1, 1])
    for (const sz of [-1, 1])
      k.cyl(0.025, 0.018, 0.16, GOLD, (sx * (cw - 0.12)) / 2, 0, z + sz * 0.15, gold);
  k.box(cw, 0.4, 0.42, L.wood, 0, 0.16, z, { round: 0.015, ...lacquer });
  const ribs = Math.round(cw / 0.07);
  for (let i = 0; i < ribs; i++)
    k.cyl(
      0.018,
      0.018,
      0.32,
      tone(L.wood, 0.08),
      -cw / 2 + 0.06 + (i * (cw - 0.12)) / (ribs - 1),
      0.2,
      z + 0.21,
      { seg: 6, ...lacquer },
    );
  k.box(cw + 0.02, 0.02, 0.44, GOLD, 0, 0.56, z, gold);
  k.box(cw + 0.02, 0.015, 0.44, GOLD, 0, 0.16, z, gold);
  // The screen in a gilt frame, like a picture over the console.
  const sw = Math.min(cw - 0.25, 1.75);
  const sh = sw * 0.56;
  const y0 = 0.78;
  k.box(sw + 0.16, sh + 0.16, 0.06, GOLD, 0, y0 - 0.08, z - 0.12, gold);
  k.box(sw + 0.06, sh + 0.06, 0.07, '#111114', 0, y0 - 0.03, z - 0.11, { rough: 0.3 });
  screenOn(k, m, sw, sh, 0, y0 + sh / 2, z - 0.07);
  // Two tall vases and a stack of books on the console.
  for (const sx of [-1, 1]) {
    k.cyl(0.06, 0.09, 0.34, sx < 0 ? '#1e3a5f' : '#f4f1ea', sx * (cw / 2 - 0.14), 0.58, z, {
      rough: 0.15,
    });
    k.cyl(0.035, 0.06, 0.08, GOLD, sx * (cw / 2 - 0.14), 0.92, z, gold);
  }
  k.box(0.26, 0.05, 0.18, '#7f1d1d', -cw / 2 + 0.5, 0.58, z, { round: 0.005 });
  k.box(0.22, 0.04, 0.16, '#1f2937', -cw / 2 + 0.5, 0.63, z, { round: 0.005 });
};

/** A screen that flickers while watched (./furniture.ts's screens). */
function screenOn(k: Kit, m: Model, w: number, h: number, x: number, y: number, z: number) {
  const sm = mat('#ffffff', {
    own: true,
    map: screenTexture('film'),
    emissive: '#ffffff',
    emissiveIntensity: 0.0,
    rough: 0.25,
  });
  sm.emissiveMap = sm.map;
  sm.color.set('#20242c');
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), sm);
  mesh.position.set(x, y, z);
  k.keep(mesh);
  m.screens.push(sm);
  m.parts.screen = mesh;
}

const sound: Builder = (k, o) => {
  const L = luxeLook(o.tint);
  // A low lacquered cabinet, the valve amplifier glowing on top, horn speakers either side.
  k.box(0.5, 0.42, 0.4, L.wood, 0, 0, -0.1, { round: 0.015, ...lacquer });
  k.box(0.52, 0.015, 0.42, GOLD, 0, 0.42, -0.1, gold);
  k.box(0.34, 0.08, 0.24, '#202024', 0, 0.435, -0.12, { metal: 0.5, rough: 0.35 });
  for (let i = 0; i < 4; i++)
    k.cyl(0.032, 0.032, 0.12, '#ffb35c', -0.12 + i * 0.08, 0.515, -0.14, {
      emissive: '#ff8a1f',
      emissiveIntensity: 1.6,
      opacity: 0.85,
      seg: 8,
    });
  for (const sx of [-1, 1]) {
    const x = sx * 0.36;
    k.box(0.26, 1.0, 0.3, L.wood, x, 0, 0.05, { round: 0.02, ...lacquer });
    k.box(0.27, 0.02, 0.31, GOLD, x, 1.0, 0.05, gold);
    // The big brass horn, its mouth to the room (and up, so it shows from above).
    k.cyl(0.2, 0.035, 0.34, GOLD, x, 1.22, 0.1, { ...gold, rx: Math.PI / 2.6, seg: 20 });
    k.cyl(0.17, 0.17, 0.012, '#3a2a10', x, 1.3, 0.26, { rx: Math.PI / 2.6, seg: 20 });
    k.cyl(0.07, 0.07, 0.015, '#151515', x, 0.45, 0.185, { rx: Math.PI / 2, seg: 14 });
  }
};

const rugTex = new Map<string, THREE.Texture>();
/** An antique medallion rug: a field, a medallion, corner pieces, a deep border. */
function medallionTexture(field: string, accent: string): THREE.Texture {
  const key = `${field}|${accent}`;
  const hit = rugTex.get(key);
  if (hit) return hit;
  const W = 512;
  const H = 340;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d');
  if (g) {
    const ivory = '#efe4cc';
    const navy = '#1d2b4a';
    g.fillStyle = navy;
    g.fillRect(0, 0, W, H);
    // The border bands.
    g.fillStyle = ivory;
    g.fillRect(10, 10, W - 20, H - 20);
    g.fillStyle = accent;
    g.fillRect(18, 18, W - 36, H - 36);
    g.fillStyle = navy;
    g.fillRect(40, 40, W - 80, H - 80);
    g.fillStyle = ivory;
    g.fillRect(46, 46, W - 92, H - 92);
    g.fillStyle = field;
    g.fillRect(52, 52, W - 104, H - 104);
    // A running motif in the border.
    g.fillStyle = ivory;
    for (let x = 30; x < W - 20; x += 22) {
      g.beginPath();
      g.arc(x, 29, 5, 0, Math.PI * 2);
      g.arc(x, H - 29, 5, 0, Math.PI * 2);
      g.fill();
    }
    for (let y = 30; y < H - 20; y += 22) {
      g.beginPath();
      g.arc(29, y, 5, 0, Math.PI * 2);
      g.arc(W - 29, y, 5, 0, Math.PI * 2);
      g.fill();
    }
    // A fine trellis over the field.
    g.strokeStyle = 'rgba(255,240,210,0.16)';
    g.lineWidth = 2;
    for (let i = -H; i < W; i += 26) {
      g.beginPath();
      g.moveTo(52 + i, 52);
      g.lineTo(52 + i + H, 52 + H);
      g.moveTo(52 + i + H, 52);
      g.lineTo(52 + i, 52 + H);
      g.stroke();
    }
    // The medallion: nested diamonds and rings.
    const cx = W / 2;
    const cy = H / 2;
    const diamond = (rx: number, ry: number, fill: string) => {
      g.fillStyle = fill;
      g.beginPath();
      g.moveTo(cx - rx, cy);
      g.lineTo(cx, cy - ry);
      g.lineTo(cx + rx, cy);
      g.lineTo(cx, cy + ry);
      g.closePath();
      g.fill();
    };
    diamond(150, 105, navy);
    diamond(140, 96, ivory);
    diamond(128, 86, accent);
    g.fillStyle = navy;
    g.beginPath();
    g.ellipse(cx, cy, 70, 52, 0, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = ivory;
    g.beginPath();
    g.ellipse(cx, cy, 58, 42, 0, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = field;
    g.beginPath();
    g.ellipse(cx, cy, 46, 32, 0, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = accent;
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      g.beginPath();
      g.arc(cx + Math.cos(a) * 26, cy + Math.sin(a) * 18, 7, 0, Math.PI * 2);
      g.fill();
    }
    // Corner pieces.
    for (const [x, y, sx, sy] of [
      [52, 52, 1, 1],
      [W - 52, 52, -1, 1],
      [52, H - 52, 1, -1],
      [W - 52, H - 52, -1, -1],
    ] as const) {
      g.fillStyle = navy;
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x + sx * 80, y);
      g.lineTo(x, y + sy * 60);
      g.closePath();
      g.fill();
      g.fillStyle = accent;
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x + sx * 60, y);
      g.lineTo(x, y + sy * 44);
      g.closePath();
      g.fill();
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  rugTex.set(key, t);
  return t;
}

const rug: Builder = (k, o) => {
  const L = luxeLook(o.tint);
  const w = o.w - 0.06;
  const d = o.d - 0.06;
  const long = w >= d;
  // The field and the medallion in the look's rug colours (a city's own).
  const field = L.rug;
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(long ? w : d, long ? d : w),
    mat('#ffffff', { map: medallionTexture(field, L.accent), rough: 0.95 }),
  );
  mesh.rotation.x = -Math.PI / 2;
  if (!long) mesh.rotation.z = Math.PI / 2;
  mesh.position.y = RUG_Y;
  mesh.receiveShadow = true;
  k.keep(mesh);
  // Fringes at the short ends.
  const fr = new THREE.Group();
  const n = Math.round((long ? d : w) / 0.05);
  const fm = mat('#efe4cc', { rough: 0.9 });
  for (let i = 0; i < n; i++)
    for (const s of [-1, 1]) {
      const f = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.004, 0.07), fm);
      const a = -((long ? d : w) / 2) + 0.03 + (i * ((long ? d : w) - 0.06)) / (n - 1);
      const b = s * ((long ? w : d) / 2 + 0.03);
      f.position.set(long ? b : a, RUG_Y + 0.001, long ? a : b);
      if (long) f.rotation.y = Math.PI / 2;
      fr.add(f);
    }
  k.keep(fr);
};

const art: Builder = (k, o) => {
  // A gallery wall: a big original in a carved gilt frame, smaller ones around it.
  const z = -o.d / 2 + 0.03;
  const y = 1.5;
  const seed = (o.seed ?? 1) * 11;
  const frame = (
    x: number,
    cy: number,
    w: number,
    h: number,
    t: number,
    colour: string,
    i: number,
  ) => {
    k.box(w + t * 2, h + t * 2, 0.05, colour, x, cy - h / 2 - t, z, colour === GOLD ? gold : {});
    k.box(
      w + t * 0.8,
      h + t * 0.8,
      0.055,
      tone(colour, -0.2),
      x,
      cy - h / 2 - t * 0.4,
      z,
      colour === GOLD ? gold : {},
    );
    k.box(w + 0.03, h + 0.03, 0.058, '#f6f1e6', x, cy - h / 2 - 0.015, z);
    k.plane(w, h, '#ffffff', x, cy, z + 0.032, { map: paintingTexture(seed + i * 5 + 12) });
  };
  frame(0, y, 1.15, 0.86, 0.11, GOLD, 0);
  // A picture light over it.
  k.box(0.62, 0.035, 0.07, GOLD, 0, y + 0.58, z + 0.07, gold);
  k.box(0.58, 0.014, 0.035, '#fff7d6', 0, y + 0.572, z + 0.09, {
    emissive: '#ffe6a8',
    emissiveIntensity: 1.4,
  });
  for (const sx of [-1, 1]) {
    frame(sx * 1.0, y + 0.26, 0.38, 0.46, 0.05, GOLD, sx + 3);
    frame(sx * 1.0, y - 0.38, 0.42, 0.32, 0.045, sx < 0 ? '#1d1d22' : GOLD, sx + 6);
  }
};

// ---------------------------------------------------------------------------
// Light

const lights: Builder = (k, _o, m) => {
  // A crystal chandelier, hung from the ceiling over its spot: a gilt ceiling
  // rose and a heavy chain (so it reads as hanging with the ceiling cut
  // away), a bowl at about 1.85 m and two tiers of candle arms.
  const top = 2.56;
  const y = 1.82;
  k.cyl(0.2, 0.14, 0.05, GOLD, 0, top - 0.05, 0, { ...gold, seg: 20 });
  k.cyl(0.06, 0.09, 0.08, GOLD, 0, top - 0.13, 0, gold);
  const links = Math.floor((top - 0.15 - (y + 0.42)) / 0.07);
  for (let i = 0; i < links; i++)
    k.torus(0.034, 0.011, GOLD, 0, top - 0.17 - i * 0.07, 0, {
      ...gold,
      seg: 10,
      ry: (i % 2) * (Math.PI / 2),
    });
  k.cyl(0.024, 0.024, 0.42, GOLD, 0, y + 0.02, 0, gold);
  k.sphere(0.1, GOLD, 0, y + 0.02, 0, { ...gold, seg: 12 });
  k.cyl(0.05, 0.02, 0.1, GOLD, 0, y + 0.44, 0, gold);
  // Two tiers of arms with candle bulbs, crystal drops hanging from the rings.
  const tiers: [number, number, number][] = [
    [0.46, y + 0.08, 10],
    [0.28, y + 0.36, 7],
  ];
  for (const [r, ty, n] of tiers) {
    k.torus(r, 0.018, GOLD, 0, ty, 0, { ...gold, rx: Math.PI / 2, seg: 32 });
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      const x = Math.cos(a) * r;
      const zz = Math.sin(a) * r;
      k.box(r, 0.012, 0.012, GOLD, x / 2, ty - 0.006, zz / 2, { ...gold, ry: -a });
      k.cyl(0.03, 0.022, 0.03, GOLD, x, ty, zz, gold);
      k.cyl(0.012, 0.012, 0.09, '#fffaf0', x, ty + 0.03, zz, { seg: 6 });
      k.sphere(0.025, '#fff1c4', x, ty + 0.14, zz, {
        emissive: '#ffd27a',
        emissiveIntensity: 2.2,
        seg: 8,
        sy: 1.4,
        noShadow: true,
      });
      // Drops between the arms.
      const b = a + Math.PI / n;
      k.sphere(0.026, CRYSTAL, Math.cos(b) * r, ty - 0.09, Math.sin(b) * r, {
        emissive: '#dceaff',
        emissiveIntensity: 0.6,
        rough: 0.05,
        seg: 6,
        sy: 1.8,
        noShadow: true,
      });
      k.cyl(0.003, 0.003, 0.07, CRYSTAL, Math.cos(b) * r, ty - 0.07, Math.sin(b) * r, { seg: 4 });
    }
  }
  // A crystal cascade under the bowl.
  for (let i = 0; i < 5; i++)
    k.sphere(0.03 - i * 0.004, CRYSTAL, 0, y - 0.06 - i * 0.07, 0, {
      emissive: '#dceaff',
      emissiveIntensity: 0.6,
      rough: 0.05,
      seg: 6,
      sy: 1.5,
      noShadow: true,
    });
  m.lamps.push({
    pos: new THREE.Vector3(0, y + 0.1, 0),
    color: '#ffd9a0',
    intensity: 3.4,
    distance: 6.5,
  });
};

// ---------------------------------------------------------------------------
// Plants and sculpture

/** A palm frond: a drooping run of leaflets out from the crown. */
function frond(k: Kit, x: number, y: number, z: number, a: number, len: number, colour: string) {
  const n = 6;
  for (let i = 0; i < n; i++) {
    const t = (i + 1) / n;
    const r = len * t;
    const px = x + Math.cos(a) * r;
    const pz = z + Math.sin(a) * r;
    const py = y + Math.sin(t * Math.PI * 0.7) * 0.32 - t * t * 0.42;
    k.sphere(0.13 * (1.1 - t * 0.5), colour, px, py, pz, {
      sx: 1.6,
      sy: 0.18,
      sz: 0.55,
      ry: -a,
      rz: -0.4 + t * 0.8,
      seg: 6,
    });
  }
}

const plants: Builder = (k, o) => {
  const seed = Math.abs(Math.round(o.seed ?? 1));
  if (seed % 3 === 2) {
    // A sculpture on a marble plinth: a bronze abstract on a black and gold base.
    const plinth = floorTexture('marble');
    k.box(0.42, 0.95, 0.42, MARBLE, 0, 0, 0, { map: plinth, rough: 0.2 });
    k.box(0.46, 0.04, 0.46, GOLD, 0, 0.95, 0, gold);
    k.box(0.46, 0.06, 0.46, tone(MARBLE, -0.1), 0, 0, 0, { rough: 0.2 });
    k.cyl(0.07, 0.09, 0.08, '#1d1d22', 0, 0.99, 0, { rough: 0.3 });
    k.torus(0.16, 0.045, '#8a5a2a', 0, 1.27, 0, { metal: 0.6, rough: 0.35, seg: 24, ry: 0.5 });
    k.sphere(0.08, GOLD, 0.02, 1.27, 0, { ...gold, seg: 12 });
    k.torus(0.1, 0.03, '#8a5a2a', 0, 1.27, 0, {
      metal: 0.6,
      rough: 0.35,
      seg: 20,
      rx: Math.PI / 2,
      ry: 0.5,
    });
    return;
  }
  // A big palm in a carved stone urn on a square base.
  const stone = '#d9d2c4';
  k.box(0.5, 0.12, 0.5, tone(stone, -0.08), 0, 0, 0, { round: 0.02, rough: 0.8 });
  k.cyl(0.12, 0.17, 0.12, stone, 0, 0.12, 0, { rough: 0.8 });
  k.cyl(0.26, 0.13, 0.4, stone, 0, 0.24, 0, { rough: 0.8, seg: 18 });
  k.torus(0.26, 0.03, tone(stone, -0.06), 0, 0.64, 0, { rough: 0.8, rx: Math.PI / 2, seg: 24 });
  k.torus(0.2, 0.02, GOLD, 0, 0.42, 0, { ...gold, rx: Math.PI / 2, seg: 24 });
  k.cyl(0.24, 0.24, 0.02, '#3b2a1a', 0, 0.63, 0);
  // The trunk, ringed, and a full crown of fronds.
  const trunkH = 0.95;
  for (let i = 0; i < 6; i++)
    k.cyl(
      0.05 - i * 0.003,
      0.055 - i * 0.003,
      trunkH / 6,
      i % 2 ? '#7a5a3a' : '#6a4a2e',
      0,
      0.64 + (i * trunkH) / 6,
      0,
      { seg: 8 },
    );
  const crown = 0.64 + trunkH;
  const leaf = ['#2f7a3a', '#3f8f45', '#24663a'];
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2 + seed;
    frond(k, 0, crown, 0, a, 0.62 + (i % 3) * 0.08, leaf[i % 3]!);
  }
  for (let i = 0; i < 4; i++)
    k.sphere(
      0.12,
      leaf[i % 3]!,
      Math.cos(i * 1.6) * 0.05,
      crown + 0.12 + i * 0.05,
      Math.sin(i * 1.6) * 0.05,
      {
        sx: 0.4,
        sy: 1.8,
        sz: 0.4,
        rz: (i - 1.5) * 0.3,
        seg: 6,
      },
    );
};

// ---------------------------------------------------------------------------
// Dining

/** An upholstered dining chair facing +z at (x, z) turned ry, in velvet on brass legs. */
function velvetChair(k: Kit, x: number, z: number, ry: number, velvet: string, wood: string) {
  const g = new Kit();
  for (const sx of [-1, 1])
    for (const sz of [-1, 1]) g.cyl(0.016, 0.012, 0.45, GOLD, sx * 0.19, 0, sz * 0.19, gold);
  g.box(0.48, 0.1, 0.48, velvet, 0, 0.44, 0, { round: 0.04, ...velvetOpts });
  g.box(0.48, 0.03, 0.48, wood, 0, 0.42, 0, lacquer);
  // A tall rounded back, buttoned.
  g.box(0.46, 0.62, 0.09, velvet, 0, 0.5, -0.22, { round: 0.04, ...velvetOpts });
  g.cyl(0.23, 0.23, 0.09, velvet, 0, 1.12, -0.265, { rx: Math.PI / 2, seg: 16, ...velvetOpts });
  buttons(g, velvet, -0.15, 0.15, 0.75, 1.15, -0.17, 3, 2);
  g.box(0.47, 0.012, 0.1, GOLD, 0, 0.5, -0.22, gold);
  const grp = g.build();
  grp.position.set(x, 0, z);
  grp.rotation.y = ry;
  k.keep(grp);
}

const dining: Builder = (k, o, m) => {
  const L = luxeLook(o.tint);
  // The long way of the spot: chairs along both long sides and one at each end.
  const along = o.w >= o.d;
  const len = Math.min((along ? o.w : o.d) - 0.6, 1.7);
  const wid = Math.min((along ? o.d : o.w) - 1.0, 0.95);
  const tw = along ? len : wid;
  const td = along ? wid : len;
  // A veined marble top with a brass edge on two lacquered pedestals.
  const top = 0.74;
  const marble = floorTexture('marble');
  k.box(tw, 0.05, td, MARBLE, 0, top - 0.05, 0, { map: marble, rough: 0.12, round: 0.012 });
  k.box(tw + 0.012, 0.015, td + 0.012, GOLD, 0, top - 0.06, 0, gold);
  for (const s of [-1, 1]) {
    const px = along ? s * (tw / 2 - 0.3) : 0;
    const pz = along ? 0 : s * (td / 2 - 0.3);
    k.cyl(0.07, 0.11, top - 0.11, L.wood, px, 0.05, pz, { ...lacquer, seg: 12 });
    k.box(along ? 0.18 : wid * 0.7, 0.05, along ? wid * 0.7 : 0.18, L.wood, px, 0, pz, lacquer);
    k.cyl(0.075, 0.075, 0.02, GOLD, px, top - 0.08, pz, gold);
  }
  // A candelabra and flowers down the middle, places laid.
  k.cyl(0.07, 0.09, 0.03, GOLD, 0, top, 0, gold);
  k.cyl(0.012, 0.012, 0.3, GOLD, 0, top + 0.03, 0, gold);
  for (const s of [-1, 0, 1]) {
    const cx = along ? s * 0.14 : 0;
    const cz = along ? 0 : s * 0.14;
    if (s)
      k.box(
        along ? 0.28 : 0.012,
        0.012,
        along ? 0.012 : 0.28,
        GOLD,
        cx / 2,
        top + 0.24,
        cz / 2,
        gold,
      );
    k.cyl(0.012, 0.012, 0.14, '#fffaf0', cx, top + 0.25, cz, { seg: 6 });
    k.sphere(0.018, '#ffcf6b', cx, top + 0.41, cz, {
      emissive: '#ffb347',
      emissiveIntensity: 2.4,
      sy: 1.6,
      seg: 6,
      noShadow: true,
    });
  }
  for (const s of [-1, 1]) {
    const fx = along ? s * (tw / 4 + 0.1) : 0;
    const fz = along ? 0 : s * (td / 4 + 0.1);
    k.cyl(0.05, 0.04, 0.12, '#f4f1ea', fx, top, fz, { rough: 0.15 });
    for (let i = 0; i < 5; i++)
      k.sphere(
        0.04,
        ['#f9a8d4', '#fde68a', '#ffffff'][i % 3]!,
        fx + Math.cos(i * 1.3) * 0.05,
        top + 0.16 + (i % 2) * 0.03,
        fz + Math.sin(i * 1.3) * 0.05,
        { seg: 6 },
      );
  }
  const per = len >= 1.4 ? 2 : 1;
  const chairs: [number, number, number][] = [];
  for (let i = 0; i < per; i++) {
    const t = per === 1 ? 0 : (i - 0.5) * (len * 0.52);
    if (along) {
      chairs.push([t, td / 2 + 0.32, Math.PI]);
      chairs.push([t, -td / 2 - 0.32, 0]);
    } else {
      chairs.push([tw / 2 + 0.32, t, -Math.PI / 2]);
      chairs.push([-tw / 2 - 0.32, t, Math.PI / 2]);
    }
  }
  for (const [x, z, ry] of chairs) {
    const plates: [number, number] = along
      ? [x, z > 0 ? td / 2 - 0.18 : -td / 2 + 0.18]
      : [x > 0 ? tw / 2 - 0.18 : -tw / 2 + 0.18, z];
    k.cyl(0.11, 0.1, 0.012, '#ffffff', plates[0], top, plates[1], { rough: 0.2 });
    k.torus(0.1, 0.006, GOLD, plates[0], top + 0.013, plates[1], {
      ...gold,
      rx: Math.PI / 2,
      seg: 20,
    });
    velvetChair(k, x, z, ry, L.velvet, L.wood);
  }
  m.top = top;
};

// ---------------------------------------------------------------------------
// The bedroom

const bed: Builder = (k, o, m) => {
  const L = luxeLook(o.tint);
  const bw = Math.min(o.w - 0.15, 1.95);
  const bl = Math.min(o.d - 0.55, 2.15);
  const z0 = -o.d / 2 + 0.1;
  const zc = z0 + bl / 2;
  const post = 2.45;
  // The frame: a deep upholstered base, then the mattress and the bedding.
  k.box(bw + 0.12, 0.34, bl + 0.08, L.velvet, 0, 0.04, zc, { round: 0.05, ...velvetOpts });
  k.box(bw + 0.13, 0.02, bl + 0.09, GOLD, 0, 0.38, zc, gold);
  k.box(bw - 0.02, 0.2, bl - 0.04, LINEN, 0, 0.38, zc, { round: 0.06 });
  k.box(bw + 0.04, 0.1, bl * 0.7, '#fbf8f1', 0, 0.54, zc + bl * 0.15, { round: 0.05 });
  // A velvet throw across the foot, a fringe of gold.
  k.box(bw + 0.08, 0.06, 0.5, tone(L.velvet, 0.08), 0, 0.6, zc + bl * 0.34, {
    round: 0.03,
    ...velvetOpts,
  });
  k.box(bw + 0.09, 0.015, 0.02, GOLD, 0, 0.61, zc + bl * 0.34 + 0.25, gold);
  // Four big pillows, two in velvet, a bolster.
  for (const sx of [-1, 1]) {
    k.box(bw * 0.44, 0.24, 0.16, '#ffffff', sx * bw * 0.23, 0.56, z0 + 0.22, {
      round: 0.07,
      rx: -0.25,
    });
    k.box(bw * 0.38, 0.2, 0.14, L.velvet, sx * bw * 0.22, 0.58, z0 + 0.36, {
      round: 0.06,
      rx: -0.2,
      ...velvetOpts,
    });
  }
  k.cyl(0.08, 0.08, bw * 0.5, L.trim, 0, 0.66, z0 + 0.52, { rz: Math.PI / 2, seg: 12 });
  // The tall upholstered headboard, deep-buttoned, in a gilt frame.
  k.box(bw + 0.3, 1.82, 0.16, L.velvet, 0, 0.04, z0 - 0.04, { round: 0.06, ...velvetOpts });
  // An arched crest over it, gilt-edged.
  k.cyl(bw * 0.32, bw * 0.32, 0.16, L.velvet, 0, 1.86, z0 - 0.04, {
    rx: Math.PI / 2,
    seg: 24,
    ...velvetOpts,
  });
  k.torus(bw * 0.32, 0.025, GOLD, 0, 1.86, z0 + 0.045, { ...gold, seg: 28 });
  k.box(bw + 0.36, 0.06, 0.18, GOLD, 0, 1.86, z0 - 0.04, gold);
  buttons(k, L.velvet, -bw / 2, bw / 2, 0.75, 1.75, z0 + 0.045, Math.round(bw * 4.5), 5);
  // The four posts with brass finials, the canopy rails and sheer drapes at the corners.
  const px = bw / 2 + 0.08;
  const zs = [z0 - 0.02, z0 + bl + 0.03];
  for (const sx of [-1, 1])
    for (const pz of zs) {
      k.cyl(0.06, 0.075, post, L.wood, sx * px, 0, pz, { ...lacquer, seg: 10 });
      for (const ry of [0.4, 1.2, 1.9])
        k.torus(0.05, 0.012, GOLD, sx * px, ry, pz, { ...gold, rx: Math.PI / 2, seg: 14 });
      k.sphere(0.06, GOLD, sx * px, post + 0.05, pz, { ...gold, seg: 10, sy: 1.4 });
      // Sheer drapes gathered at each post.
      k.box(
        0.2,
        post - 0.12,
        0.05,
        '#f7f1e3',
        sx * (px - 0.1),
        0.02,
        pz + (pz === zs[0] ? 0.05 : -0.05),
        {
          opacity: 0.62,
          rough: 1,
          noShadow: true,
        },
      );
      k.box(0.06, 0.04, 0.07, L.trim, sx * (px - 0.1), 1.0, pz, { round: 0.015 });
    }
  for (const pz of zs) k.box(bw + 0.22, 0.07, 0.07, L.wood, 0, post - 0.07, pz, lacquer);
  for (const sx of [-1, 1]) k.box(0.07, 0.07, bl + 0.12, L.wood, sx * px, post - 0.07, zc, lacquer);
  // A swag of velvet along the canopy's head.
  k.box(bw + 0.2, 0.22, 0.04, L.velvet, 0, post - 0.28, zs[0]! + 0.04, {
    round: 0.02,
    ...velvetOpts,
  });
  k.box(bw + 0.22, 0.02, 0.05, GOLD, 0, post - 0.29, zs[0]! + 0.04, gold);
  // Velvet valances round the canopy, gold-fringed (the bed's crown from above).
  for (const pz of zs.slice(1))
    k.box(bw + 0.22, 0.2, 0.035, L.velvet, 0, post - 0.27, pz, { round: 0.015, ...velvetOpts });
  for (const sx of [-1, 1]) {
    k.box(0.035, 0.2, bl + 0.1, L.velvet, sx * (px + 0.02), post - 0.27, zc, {
      round: 0.015,
      ...velvetOpts,
    });
    k.box(0.04, 0.02, bl + 0.12, GOLD, sx * (px + 0.02), post - 0.28, zc, gold);
  }
  k.box(bw + 0.24, 0.02, 0.04, GOLD, 0, post - 0.28, zs[1]!, gold);
  // A velvet bench at the foot, if there's room.
  const footZ = z0 + bl + 0.36;
  if (footZ + 0.2 < o.d / 2) {
    for (const sx of [-1, 1])
      for (const sz of [-1, 1])
        k.cyl(0.015, 0.012, 0.36, GOLD, sx * (bw * 0.36), 0, footZ + sz * 0.13, gold);
    k.box(bw * 0.8, 0.12, 0.34, L.velvet, 0, 0.36, footZ, { round: 0.04, ...velvetOpts });
    buttons(k, L.velvet, -bw * 0.35, bw * 0.35, 0.47, 0.49, footZ, 6, 1);
  }
  m.seats.push(new THREE.Vector3(0, 0.6, zc));
};

const wardrobe: Builder = (k, o) => {
  const L = luxeLook(o.tint);
  const w = Math.min(o.w - 0.08, 2.0);
  const d = 0.62;
  const z = -o.d / 2 + d / 2 + 0.02;
  const h = 2.25;
  k.box(w, 0.08, d, tone(L.wood, -0.15), 0, 0, z, lacquer);
  k.box(w, h - 0.08, d, L.wood, 0, 0.08, z, { round: 0.01, ...lacquer });
  // A crown cornice, gold-lined.
  k.box(w + 0.1, 0.1, d + 0.06, L.wood, 0, h, z, lacquer);
  k.box(w + 0.12, 0.025, d + 0.08, GOLD, 0, h + 0.1, z, gold);
  // (A wood cap over it: from above only the gilt edge shows.)
  k.box(w + 0.07, 0.03, d + 0.03, tone(L.wood, -0.1), 0, h + 0.125, z, lacquer);
  k.box(w + 0.06, 0.02, d + 0.04, GOLD, 0, h - 0.02, z, gold);
  // Three doors: panelled outer ones with brass mouldings, a mirror in the middle.
  const dw = (w - 0.04) / 3;
  const fz = z + d / 2;
  for (let i = 0; i < 3; i++) {
    const x = -w / 2 + 0.02 + dw * (i + 0.5);
    if (i === 1) {
      k.box(dw - 0.08, h - 0.4, 0.01, '#dfe9ee', x, 0.24, fz + 0.006, { metal: 0.5, rough: 0.05 });
      k.box(dw - 0.04, 0.02, 0.02, GOLD, x, h - 0.16, fz + 0.01, gold);
      k.box(dw - 0.04, 0.02, 0.02, GOLD, x, 0.22, fz + 0.01, gold);
      continue;
    }
    for (const [py, ph] of [
      [0.3, 0.9],
      [1.3, 0.75],
    ] as const) {
      k.box(dw - 0.2, ph, 0.015, tone(L.wood, 0.06), x, py, fz + 0.008, lacquer);
      for (const sy of [py, py + ph])
        k.box(dw - 0.18, 0.014, 0.02, GOLD, x, sy - 0.007, fz + 0.012, gold);
      for (const sx of [-1, 1])
        k.box(0.014, ph, 0.02, GOLD, x + sx * ((dw - 0.18) / 2), py, fz + 0.012, gold);
    }
    k.cyl(
      0.012,
      0.012,
      0.22,
      GOLD,
      x + (i === 0 ? dw / 2 - 0.08 : -dw / 2 + 0.08),
      1.05,
      fz + 0.03,
      gold,
    );
  }
  // A velvet pouf in front.
  if (o.d > 1.1)
    k.cyl(0.24, 0.22, 0.4, L.velvet, w / 2 - 0.35, 0, z + d / 2 + 0.35, { seg: 18, ...velvetOpts });
};

// ---------------------------------------------------------------------------
// Study and library

const desk: Builder = (k, o) => {
  const L = luxeLook(o.tint);
  const w = Math.min(o.w - 0.1, 1.7);
  const d = 0.8;
  const z = -o.d / 2 + d / 2 + 0.05;
  const top = 0.76;
  // Two drawer pedestals, a top with a leather inset and a brass edge.
  for (const sx of [-1, 1]) {
    const x = sx * (w / 2 - 0.25);
    k.box(0.46, top - 0.05, d - 0.06, L.wood, x, 0, z, { round: 0.01, ...lacquer });
    for (let i = 0; i < 3; i++) {
      const y = 0.08 + i * 0.22;
      k.box(0.4, 0.18, 0.012, tone(L.wood, 0.07), x, y, z + (d - 0.06) / 2 + 0.006, lacquer);
      k.box(0.1, 0.018, 0.02, GOLD, x, y + 0.08, z + (d - 0.06) / 2 + 0.016, gold);
    }
  }
  k.box(w, 0.05, d, L.wood, 0, top - 0.05, z, { round: 0.01, ...lacquer });
  k.box(w - 0.16, 0.006, d - 0.16, L.velvet, 0, top, z, { rough: 0.6 });
  k.box(w + 0.012, 0.012, d + 0.012, GOLD, 0, top - 0.035, z, gold);
  // A banker's lamp, a globe, a leather blotter, a pen tray.
  const lx = -w / 2 + 0.3;
  k.cyl(0.07, 0.08, 0.03, GOLD, lx, top, z - 0.15, gold);
  k.cyl(0.012, 0.012, 0.3, GOLD, lx, top + 0.03, z - 0.15, gold);
  k.cyl(0.06, 0.1, 0.09, '#0f6b46', lx, top + 0.3, z - 0.1, {
    rx: 0.25,
    emissive: '#1f9d63',
    emissiveIntensity: 0.6,
    rough: 0.2,
  });
  k.cyl(0.05, 0.06, 0.04, GOLD, w / 2 - 0.25, top, z - 0.18, gold);
  k.sphere(0.12, '#4b7aa8', w / 2 - 0.25, top + 0.18, z - 0.18, { seg: 14, rough: 0.4 });
  k.torus(0.13, 0.008, GOLD, w / 2 - 0.25, top + 0.18, z - 0.18, { ...gold, ry: 0.4, seg: 24 });
  k.box(0.5, 0.008, 0.34, '#1f2937', 0, top + 0.006, z + 0.05, { rough: 0.6 });
  // A tufted leather desk chair.
  const cz = z + d / 2 + 0.38;
  k.cyl(0.24, 0.26, 0.04, GOLD, 0, 0, cz, gold);
  k.cyl(0.03, 0.03, 0.36, GOLD, 0, 0.04, cz, gold);
  k.box(0.6, 0.14, 0.56, L.velvet, 0, 0.4, cz, { round: 0.05, rough: 0.55 });
  k.box(0.62, 0.62, 0.16, L.velvet, 0, 0.5, cz + 0.26, { round: 0.06, rough: 0.55 });
  buttons(k, L.velvet, -0.22, 0.22, 0.65, 1.05, cz + 0.18, 4, 3);
  for (const sx of [-1, 1])
    k.box(0.1, 0.24, 0.5, L.velvet, sx * 0.3, 0.5, cz + 0.02, { round: 0.04, rough: 0.55 });
};

const books: Builder = (k, o) => {
  const L = luxeLook(o.tint);
  const w = Math.max(0.9, o.w - 0.05);
  const h = 2.4;
  const d = 0.36;
  const z = -o.d / 2 + d / 2 + 0.03;
  // Panelled back and sides, a cornice, brass rail for the ladder.
  k.box(w, h, 0.03, tone(L.wood, -0.1), 0, 0, z - d / 2 + 0.015, lacquer);
  for (const sx of [-1, 1]) k.box(0.05, h, d, L.wood, (sx * (w - 0.05)) / 2, 0, z, lacquer);
  k.box(w + 0.1, 0.1, d + 0.08, L.wood, 0, h, z, lacquer);
  k.box(w + 0.12, 0.02, d + 0.1, GOLD, 0, h + 0.1, z, gold);
  k.box(w + 0.07, 0.03, d + 0.05, tone(L.wood, -0.1), 0, h + 0.12, z, lacquer);
  k.cyl(0.012, 0.012, w - 0.1, GOLD, 0, h - 0.18, z + d / 2 + 0.06, { ...gold, rz: Math.PI / 2 });
  const shelves = 6;
  const cols = [
    '#6e1f2d',
    '#1d3557',
    '#2f5d3a',
    '#7a4b1e',
    '#3d2b4f',
    '#e9e1cf',
    '#111827',
    '#8a3b12',
  ];
  let n = Math.round((o.seed ?? 1) * 3);
  for (let i = 0; i <= shelves; i++) {
    const y = 0.08 + (i * (h - 0.2)) / shelves;
    k.box(w - 0.08, 0.03, d - 0.02, L.wood, 0, y, z, lacquer);
    k.box(w - 0.08, 0.008, 0.01, GOLD, 0, y + 0.012, z + d / 2 - 0.01, gold);
    if (i === shelves) break;
    let x = -w / 2 + 0.07;
    while (x < w / 2 - 0.1) {
      // Now and then an objet (a vase, a bust's sphere) in a gap.
      if (n % 17 === 5 && x < w / 2 - 0.3) {
        k.cyl(0.05, 0.07, 0.2, n % 2 ? '#f4f1ea' : '#1e3a5f', x + 0.1, y + 0.03, z, {
          rough: 0.15,
        });
        x += 0.22;
        n++;
        continue;
      }
      const bw = 0.03 + ((n * 7) % 5) * 0.007;
      const bh = 0.22 + ((n * 13) % 6) * 0.018;
      const c = cols[n % cols.length]!;
      k.box(bw, bh, d - 0.1, c, x + bw / 2, y + 0.03, z + 0.02, { rough: 0.7 });
      // Gilt lettering on the spines.
      if (n % 2 === 0)
        k.box(
          bw * 0.8,
          0.012,
          0.004,
          GOLD,
          x + bw / 2,
          y + 0.03 + bh * 0.7,
          z + 0.02 + (d - 0.1) / 2,
          gold,
        );
      x += bw + 0.003;
      n++;
    }
  }
  // The library ladder, leaning on the rail.
  const lx = w / 2 - 0.4;
  const lz0 = z + d / 2 + 0.06;
  const tilt = 0.18;
  for (const sx of [-1, 1])
    k.box(0.035, h - 0.1, 0.035, L.wood, lx + sx * 0.18, 0, lz0 + 0.22, { rx: -tilt, ...lacquer });
  for (let i = 1; i < 8; i++) {
    const y = i * 0.28;
    k.box(0.36, 0.025, 0.05, L.wood, lx, y, lz0 + 0.22 - Math.sin(tilt) * y, lacquer);
  }
  k.box(0.4, 0.025, 0.04, GOLD, lx, h - 0.2, lz0, gold);
};

/** The Designer tier's builders, by model id (./catalog.ts SLOT_MODEL). */
export const LUXE_BUILDERS: Record<string, Builder> = {
  sofa,
  bed,
  dining,
  lights,
  art,
  rug,
  plants,
  wardrobe,
  tv,
  desk,
  books,
  sound,
};

/** Whether this model has a Designer-tier build. */
export const hasLuxe = (id: string) => id in LUXE_BUILDERS;
