/**
 * Wave 9 §C: the 3D room kit's basics. Procedural canvas textures (floors,
 * rugs, grass), a material cache and `Kit`, a builder that collects
 * primitives by material and merges them into one mesh per material, so a
 * whole sofa or kitchen is a handful of draw calls. No external assets.
 *
 * Units are metres; a home tile is one metre. Models are built around their
 * footprint's centre with the front facing +z and the floor at y = 0.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

// ---------------------------------------------------------------------------
// Materials

export interface MatOpts {
  rough?: number;
  metal?: number;
  emissive?: string;
  emissiveIntensity?: number;
  opacity?: number;
  map?: THREE.Texture;
  /** Not cached: the caller animates it (a TV screen, a lamp shade). */
  own?: boolean;
  side?: THREE.Side;
}

const MATS = new Map<string, THREE.MeshStandardMaterial>();

export function mat(color: string, o: MatOpts = {}): THREE.MeshStandardMaterial {
  const key = `${color}|${o.rough ?? 0.75}|${o.metal ?? 0}|${o.emissive ?? ''}|${o.emissiveIntensity ?? 1}|${o.opacity ?? 1}|${o.map?.uuid ?? ''}|${o.side ?? 0}`;
  if (!o.own) {
    const hit = MATS.get(key);
    if (hit) return hit;
  }
  const m = new THREE.MeshStandardMaterial({
    color: new THREE.Color(color),
    roughness: o.rough ?? 0.75,
    metalness: o.metal ?? 0,
    ...(o.emissive
      ? { emissive: new THREE.Color(o.emissive), emissiveIntensity: o.emissiveIntensity ?? 1 }
      : {}),
    ...(o.opacity !== undefined && o.opacity < 1
      ? { transparent: true, opacity: o.opacity, depthWrite: false }
      : {}),
    ...(o.map ? { map: o.map } : {}),
    side: o.side ?? THREE.FrontSide,
  });
  if (!o.own) MATS.set(key, m);
  return m;
}

// ---------------------------------------------------------------------------
// Textures (canvas, generated once)

const TEX = new Map<string, THREE.CanvasTexture>();

function canvasTex(
  key: string,
  size: number,
  draw: (g: CanvasRenderingContext2D, s: number) => void,
  repeat = true,
): THREE.Texture {
  const hit = TEX.get(key);
  if (hit) return hit;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d')!;
  draw(g, size);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  TEX.set(key, t);
  return t;
}

/** Small deterministic noise for textures. */
function rnd(seed: number) {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return ((s >>> 0) % 10000) / 10000;
  };
}

export type FloorKind =
  | 'parquet'
  | 'parquet-dark'
  | 'tile'
  | 'bath'
  | 'marble'
  | 'carpet'
  | 'concrete'
  | 'checker'
  | 'dance'
  | 'grass'
  | 'turf'
  | 'sand'
  | 'stone'
  // Wave 12: light honey oak and big cream tiles (the home's warm floors).
  | 'oak'
  | 'cream'
  // Designer luxury: herringbone parquet and a black marble veined in gold.
  | 'herringbone'
  | 'marble-dark'
  // …and the cities' looks: Cairo's geometric zellige.
  | 'zellige';

/** One texture covers this many metres. */
export const FLOOR_SCALE: Record<FloorKind, number> = {
  parquet: 2,
  'parquet-dark': 2,
  tile: 2,
  bath: 1,
  marble: 3,
  carpet: 2,
  concrete: 4,
  checker: 2,
  dance: 2,
  grass: 6,
  turf: 4,
  sand: 4,
  stone: 3,
  oak: 2.4,
  cream: 2.4,
  herringbone: 1.6,
  'marble-dark': 3,
  zellige: 1.2,
};

export function floorTexture(kind: FloorKind, tint?: string): THREE.Texture {
  return canvasTex(`floor:${kind}:${tint ?? ''}`, 256, (g, s) => {
    const r = rnd(kind.length * 977 + (tint ? tint.charCodeAt(1) : 0));
    switch (kind) {
      case 'cream': {
        // Four big polished tiles, faint veins, thin grout.
        const q = s / 2;
        for (let i = 0; i < 2; i++)
          for (let j = 0; j < 2; j++) {
            const v = (r() - 0.5) * 8;
            g.fillStyle = `rgb(${240 + v},${233 + v},${222 + v})`;
            g.fillRect(i * q, j * q, q, q);
            for (let k = 0; k < 3; k++) {
              g.strokeStyle = `rgba(150,135,115,${0.05 + r() * 0.06})`;
              g.lineWidth = 0.8 + r();
              g.beginPath();
              g.moveTo(i * q + r() * q, j * q);
              g.bezierCurveTo(
                i * q + r() * q,
                j * q + q * 0.3,
                i * q + r() * q,
                j * q + q * 0.7,
                i * q + r() * q,
                j * q + q,
              );
              g.stroke();
            }
          }
        g.strokeStyle = 'rgba(120,105,90,0.28)';
        g.lineWidth = 2;
        g.strokeRect(0, 0, q, q);
        g.strokeRect(q, q, q, q);
        g.strokeRect(q, 0, q, q);
        g.strokeRect(0, q, q, q);
        break;
      }
      case 'parquet':
      case 'parquet-dark':
      case 'oak': {
        const base =
          kind === 'parquet' ? [176, 122, 74] : kind === 'oak' ? [226, 190, 142] : [104, 66, 40];
        const plankW = s / 4;
        const plankL = s / 2;
        for (let col = 0; col < 4; col++)
          for (let row = -1; row < 3; row++) {
            const off = col % 2 ? plankL / 2 : 0;
            const v = (r() - 0.5) * 34;
            g.fillStyle = `rgb(${base[0]! + v},${base[1]! + v * 0.7},${base[2]! + v * 0.5})`;
            g.fillRect(col * plankW, row * plankL + off, plankW, plankL);
            // grain
            g.strokeStyle = 'rgba(60,30,10,0.12)';
            g.lineWidth = 1;
            for (let k = 0; k < 4; k++) {
              const x = col * plankW + 6 + r() * (plankW - 12);
              g.beginPath();
              g.moveTo(x, row * plankL + off + 4);
              g.bezierCurveTo(
                x + 4,
                row * plankL + off + plankL * 0.3,
                x - 4,
                row * plankL + off + plankL * 0.7,
                x + 1,
                row * plankL + off + plankL - 4,
              );
              g.stroke();
            }
            g.strokeStyle = 'rgba(40,20,8,0.55)';
            g.lineWidth = 2;
            g.strokeRect(col * plankW, row * plankL + off, plankW, plankL);
          }
        break;
      }
      case 'herringbone': {
        // Short planks laid in a zigzag (columns slanting one way, then the other), honey to walnut.
        const cw = s / 4;
        const ph = s / 8;
        const slope = ph;
        for (let col = 0; col < 4; col++) {
          const dir = col % 2 ? -1 : 1;
          const x0 = col * cw;
          for (let row = -2; row < 10; row++) {
            const y = row * ph;
            const v = (r() - 0.5) * 34;
            g.fillStyle = `rgb(${150 + v},${98 + v * 0.7},${56 + v * 0.5})`;
            g.beginPath();
            g.moveTo(x0, y);
            g.lineTo(x0 + cw, y + slope * dir);
            g.lineTo(x0 + cw, y + ph + slope * dir);
            g.lineTo(x0, y + ph);
            g.closePath();
            g.fill();
            g.strokeStyle = 'rgba(40,20,8,0.5)';
            g.lineWidth = 1.5;
            g.stroke();
            g.strokeStyle = 'rgba(60,30,10,0.12)';
            g.lineWidth = 1;
            g.beginPath();
            g.moveTo(x0 + 4, y + ph * 0.45);
            g.lineTo(x0 + cw - 4, y + ph * 0.55 + slope * dir);
            g.stroke();
          }
        }
        break;
      }
      case 'zellige': {
        // Glazed tiles: an eight-point star in each, turquoise, cobalt and white.
        const n = 4;
        const c = s / n;
        g.fillStyle = '#f2ece0';
        g.fillRect(0, 0, s, s);
        for (let i = 0; i < n; i++)
          for (let j = 0; j < n; j++) {
            const cx = i * c + c / 2;
            const cy = j * c + c / 2;
            const star = (rad: number, fill: string) => {
              g.fillStyle = fill;
              g.beginPath();
              for (let q = 0; q < 16; q++) {
                const a = (q / 16) * Math.PI * 2 + Math.PI / 16;
                const rr = q % 2 ? rad * 0.62 : rad;
                g.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr);
              }
              g.closePath();
              g.fill();
            };
            star(c * 0.5, (i + j) % 2 ? '#1d6f8a' : '#1f3f86');
            star(c * 0.3, '#2aa3a0');
            star(c * 0.12, '#f2ece0');
            // The corners between the stars.
            g.fillStyle = '#c69a3a';
            for (const [dx, dy] of [
              [0, 0],
              [c, 0],
              [0, c],
              [c, c],
            ] as const) {
              g.beginPath();
              g.arc(i * c + dx, j * c + dy, c * 0.09, 0, Math.PI * 2);
              g.fill();
            }
          }
        g.strokeStyle = 'rgba(80,70,60,0.35)';
        g.lineWidth = 1;
        for (let i = 0; i <= n; i++) {
          g.beginPath();
          g.moveTo(i * c, 0);
          g.lineTo(i * c, s);
          g.moveTo(0, i * c);
          g.lineTo(s, i * c);
          g.stroke();
        }
        break;
      }
      case 'marble-dark': {
        g.fillStyle = '#1d1c1f';
        g.fillRect(0, 0, s, s);
        for (let k = 0; k < 10; k++) {
          const goldVein = k % 3 === 0;
          g.strokeStyle = goldVein
            ? `rgba(214,175,80,${0.35 + r() * 0.3})`
            : `rgba(235,235,240,${0.08 + r() * 0.14})`;
          g.lineWidth = goldVein ? 1 + r() * 1.5 : 0.6 + r() * 1.6;
          g.beginPath();
          let x = r() * s;
          let y = 0;
          g.moveTo(x, y);
          while (y < s) {
            x += (r() - 0.5) * 46;
            y += 8 + r() * 26;
            g.lineTo(x, y);
          }
          g.stroke();
        }
        g.strokeStyle = 'rgba(214,175,80,0.35)';
        g.lineWidth = 2;
        g.strokeRect(0, 0, s / 2, s / 2);
        g.strokeRect(s / 2, s / 2, s / 2, s / 2);
        break;
      }
      case 'tile':
      case 'checker': {
        const a = kind === 'tile' ? '#e9e4da' : (tint ?? '#efe9df');
        const b = kind === 'tile' ? '#c9c2b5' : '#2f2a26';
        const n = 4;
        const q = s / n;
        for (let i = 0; i < n; i++)
          for (let j = 0; j < n; j++) {
            g.fillStyle = (i + j) % 2 ? b : a;
            g.fillRect(i * q, j * q, q, q);
          }
        g.strokeStyle = 'rgba(0,0,0,0.12)';
        g.lineWidth = 2;
        for (let i = 0; i <= n; i++) {
          g.beginPath();
          g.moveTo(i * q, 0);
          g.lineTo(i * q, s);
          g.moveTo(0, i * q);
          g.lineTo(s, i * q);
          g.stroke();
        }
        break;
      }
      case 'bath': {
        g.fillStyle = '#dfeef2';
        g.fillRect(0, 0, s, s);
        const n = 4;
        const q = s / n;
        for (let i = 0; i < n; i++)
          for (let j = 0; j < n; j++) {
            const v = r() * 14;
            g.fillStyle = `rgb(${205 + v},${226 + v * 0.5},${232})`;
            g.fillRect(i * q + 2, j * q + 2, q - 4, q - 4);
          }
        break;
      }
      case 'marble': {
        g.fillStyle = '#ece9e4';
        g.fillRect(0, 0, s, s);
        for (let k = 0; k < 14; k++) {
          g.strokeStyle = `rgba(120,115,110,${0.08 + r() * 0.15})`;
          g.lineWidth = 0.6 + r() * 2;
          g.beginPath();
          let x = r() * s;
          let y = 0;
          g.moveTo(x, y);
          while (y < s) {
            x += (r() - 0.5) * 40;
            y += 10 + r() * 30;
            g.lineTo(x, y);
          }
          g.stroke();
        }
        g.strokeStyle = 'rgba(0,0,0,0.12)';
        g.lineWidth = 2;
        g.strokeRect(0, 0, s / 2, s / 2);
        g.strokeRect(s / 2, s / 2, s / 2, s / 2);
        break;
      }
      case 'carpet': {
        g.fillStyle = tint ?? '#7c6f9c';
        g.fillRect(0, 0, s, s);
        for (let k = 0; k < 4000; k++) {
          g.fillStyle = `rgba(${r() > 0.5 ? '255,255,255' : '0,0,0'},0.06)`;
          g.fillRect(r() * s, r() * s, 2, 2);
        }
        break;
      }
      case 'concrete':
      case 'stone': {
        g.fillStyle = kind === 'concrete' ? '#9a9a96' : '#b9b2a6';
        g.fillRect(0, 0, s, s);
        for (let k = 0; k < 3000; k++) {
          const v = r();
          g.fillStyle = `rgba(${v > 0.5 ? '255,255,255' : '0,0,0'},${0.04 + r() * 0.05})`;
          g.fillRect(r() * s, r() * s, 1 + r() * 3, 1 + r() * 3);
        }
        g.strokeStyle = 'rgba(0,0,0,0.18)';
        g.lineWidth = 2;
        if (kind === 'stone') {
          g.strokeRect(0, 0, s / 2, s / 2);
          g.strokeRect(s / 2, s / 2, s / 2, s / 2);
        } else g.strokeRect(0, 0, s, s);
        break;
      }
      case 'dance': {
        const n = 4;
        const q = s / n;
        const cols = ['#7c3aed', '#db2777', '#0ea5e9', '#f59e0b', '#10b981'];
        for (let i = 0; i < n; i++)
          for (let j = 0; j < n; j++) {
            g.fillStyle = cols[Math.floor(r() * cols.length)]!;
            g.fillRect(i * q + 3, j * q + 3, q - 6, q - 6);
          }
        break;
      }
      case 'grass':
      case 'turf': {
        g.fillStyle = kind === 'grass' ? '#5f7a46' : '#2f8f46';
        g.fillRect(0, 0, s, s);
        for (let k = 0; k < 5000; k++) {
          const v = r();
          g.fillStyle =
            kind === 'grass'
              ? `rgba(${v > 0.5 ? '120,150,80' : '60,80,40'},0.35)`
              : `rgba(${v > 0.5 ? '70,170,90' : '20,100,40'},0.3)`;
          g.fillRect(r() * s, r() * s, 1, 2 + r() * 3);
        }
        if (kind === 'turf') {
          g.fillStyle = 'rgba(255,255,255,0.06)';
          g.fillRect(0, 0, s / 2, s);
        }
        break;
      }
      case 'sand': {
        g.fillStyle = '#e8d3a2';
        g.fillRect(0, 0, s, s);
        for (let k = 0; k < 4000; k++) {
          g.fillStyle = `rgba(${r() > 0.5 ? '255,255,255' : '150,110,60'},0.18)`;
          g.fillRect(r() * s, r() * s, 1, 1);
        }
        break;
      }
    }
  });
}

/**
 * Designer luxury: a wall finish that's more than paint, as a texture one
 * metre wide and a wall high (repeat it along the wall): walnut panelling
 * with raised panels and a dado rail, or a veined marble wainscot under the
 * painted wall with a brass rail. Null for a plain paint.
 */
/** The wall finishes drawn as a texture (the rest are plain paint). */
export const TEXTURED_WALLS = new Set([
  'panelled',
  'wainscot',
  'limewash',
  'imigongo',
  'raw-concrete',
  'timber',
]);

export function wallTexture(kind: string, paint: string): THREE.Texture | null {
  if (!TEXTURED_WALLS.has(kind)) return null;
  return canvasTex(`wall:${kind}:${paint}`, 256, (g, s) => {
    const r = rnd(kind.length * 131);
    if (kind === 'limewash') {
      // Lime-washed plaster: soft mottling, a carved timber dado (Lamu).
      g.fillStyle = '#efe8da';
      g.fillRect(0, 0, s, s);
      for (let k = 0; k < 140; k++) {
        g.fillStyle = `rgba(${r() < 0.5 ? '255,255,250' : '200,188,165'},${0.08 + r() * 0.12})`;
        g.beginPath();
        g.arc(r() * s, r() * s, 6 + r() * 22, 0, Math.PI * 2);
        g.fill();
      }
      const top = s * 0.66;
      g.fillStyle = '#b08a5a';
      g.fillRect(0, top, s, s - top);
      g.fillStyle = '#8a6438';
      for (let x = 8; x < s; x += 32) {
        g.beginPath();
        g.arc(x + 8, top + (s - top) / 2, 9, 0, Math.PI * 2);
        g.fill();
      }
      g.fillStyle = '#6e4a26';
      g.fillRect(0, top - 5, s, 5);
      return;
    }
    if (kind === 'imigongo') {
      // Imigongo: bold black, white and russet zigzags and diamonds in relief.
      const band = s / 4;
      for (let b = 0; b < 4; b++) {
        const y0 = b * band;
        g.fillStyle = b % 2 ? '#1c1a18' : '#efe6d6';
        g.fillRect(0, y0, s, band);
        g.fillStyle = b % 2 ? '#efe6d6' : '#8f3b1f';
        const w = s / 4;
        for (let x = 0; x < s; x += w) {
          g.beginPath();
          g.moveTo(x, y0 + band);
          g.lineTo(x + w / 2, y0 + band * 0.18);
          g.lineTo(x + w, y0 + band);
          g.closePath();
          g.fill();
        }
        g.fillStyle = b % 2 ? '#8f3b1f' : '#1c1a18';
        for (let x = 0; x < s; x += w) {
          g.beginPath();
          g.moveTo(x + w / 2, y0 + band * 0.45);
          g.lineTo(x + w * 0.66, y0 + band * 0.72);
          g.lineTo(x + w / 2, y0 + band * 0.98);
          g.lineTo(x + w * 0.34, y0 + band * 0.72);
          g.closePath();
          g.fill();
        }
      }
      return;
    }
    if (kind === 'raw-concrete') {
      // Board-formed concrete (a Johannesburg loft), drawn bold enough to read
      // from the camera: warm grey planks each a shade off the next, dark
      // seams with a lit lip under them, staggered board ends, wood grain,
      // and a grid of form-tie holes, each a dark plug in a pale ring.
      g.fillStyle = '#6c665e';
      g.fillRect(0, 0, s, s);
      const plank = s / 8;
      for (let y = 0, i = 0; y < s; y += plank, i++) {
        const light = i % 2 === 0;
        g.fillStyle = light
          ? `rgba(236,226,208,${0.12 + r() * 0.1})`
          : `rgba(28,24,20,${0.1 + r() * 0.1})`;
        g.fillRect(0, y, s, plank);
        // The grain of the boards it was cast against.
        for (let q = 0; q < 6; q++) {
          g.strokeStyle = `rgba(${r() < 0.5 ? '30,26,22' : '240,232,215'},${0.12 + r() * 0.1})`;
          g.lineWidth = 1 + r();
          const yy = y + 3 + r() * (plank - 6);
          g.beginPath();
          g.moveTo(0, yy);
          g.bezierCurveTo(s * 0.3, yy + (r() - 0.5) * 5, s * 0.7, yy + (r() - 0.5) * 5, s, yy);
          g.stroke();
        }
        // A board's end (staggered row to row).
        const jx = (((i * 0.37 + 0.15) % 1) * s) | 0;
        g.fillStyle = 'rgba(25,22,18,0.5)';
        g.fillRect(jx, y, 3, plank);
        // The seam: a dark line, a lit lip under it.
        g.fillStyle = 'rgba(22,19,16,0.7)';
        g.fillRect(0, y, s, 4);
        g.fillStyle = 'rgba(245,238,224,0.35)';
        g.fillRect(0, y + 4, s, 2);
      }
      // Form-tie holes: two across, one every other plank.
      for (const x of [s * 0.25, s * 0.75])
        for (let y = plank; y < s; y += plank * 2) {
          g.fillStyle = 'rgba(232,224,210,0.55)';
          g.beginPath();
          g.arc(x, y + plank / 2, 9, 0, Math.PI * 2);
          g.fill();
          g.fillStyle = 'rgba(28,24,20,0.85)';
          g.beginPath();
          g.arc(x, y + plank / 2, 5.5, 0, Math.PI * 2);
          g.fill();
        }
      return;
    }
    if (kind === 'timber') {
      // Timber-clad (a Krio board house): wide horizontal boards, painted.
      const board = s / 7;
      for (let y = 0, i = 0; y < s; y += board, i++) {
        g.fillStyle = i % 2 ? '#b98552' : '#b07a48';
        g.fillRect(0, y, s, board);
        g.fillStyle = 'rgba(60,30,10,0.35)';
        g.fillRect(0, y + board - 3, s, 3);
        g.fillStyle = 'rgba(255,230,190,0.18)';
        g.fillRect(0, y, s, 2);
      }
      return;
    }
    if (kind === 'panelled') {
      g.fillStyle = '#5e3b22';
      g.fillRect(0, 0, s, s);
      // Two raised panels a metre: a tall one above the dado, a short one below.
      const panel = (y0: number, h: number) => {
        g.fillStyle = '#6e4529';
        g.fillRect(s * 0.12, y0, s * 0.76, h);
        g.strokeStyle = 'rgba(25,12,4,0.6)';
        g.lineWidth = 3;
        g.strokeRect(s * 0.12, y0, s * 0.76, h);
        g.strokeStyle = 'rgba(255,220,170,0.18)';
        g.lineWidth = 2;
        g.strokeRect(s * 0.16, y0 + 6, s * 0.68, h - 12);
      };
      panel(s * 0.08, s * 0.5);
      panel(s * 0.7, s * 0.24);
      // Grain.
      g.strokeStyle = 'rgba(30,15,5,0.12)';
      for (let k = 0; k < 30; k++) {
        const x = r() * s;
        g.beginPath();
        g.moveTo(x, 0);
        g.lineTo(x + (r() - 0.5) * 10, s);
        g.stroke();
      }
      // The dado rail (in brass) and a cornice line.
      g.fillStyle = '#c9a24a';
      g.fillRect(0, s * 0.62, s, 5);
      g.fillStyle = '#3e2414';
      g.fillRect(0, 0, s, 6);
      g.fillRect(0, s - 10, s, 10);
      return;
    }
    // A marble wainscot: the paint above, veined marble below a brass rail.
    g.fillStyle = paint;
    g.fillRect(0, 0, s, s);
    const top = s * 0.58;
    g.fillStyle = '#eeeae4';
    g.fillRect(0, top, s, s - top);
    for (let k = 0; k < 9; k++) {
      g.strokeStyle = `rgba(110,105,100,${0.12 + r() * 0.2})`;
      g.lineWidth = 0.6 + r() * 1.8;
      g.beginPath();
      let x = r() * s;
      let y = top;
      g.moveTo(x, y);
      while (y < s) {
        x += (r() - 0.5) * 30;
        y += 6 + r() * 14;
        g.lineTo(x, y);
      }
      g.stroke();
    }
    g.strokeStyle = 'rgba(0,0,0,0.15)';
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(s / 2, top);
    g.lineTo(s / 2, s);
    g.stroke();
    g.fillStyle = '#c9a24a';
    g.fillRect(0, top - 6, s, 6);
    g.fillStyle = 'rgba(255,255,255,0.35)';
    g.fillRect(0, top - 6, s, 1.5);
  });
}

/** A rug's pattern, by tier (woven stripes, wool, hand-knotted). */
export function rugTexture(tier: number, color: string): THREE.Texture {
  return canvasTex(
    `rug:${tier}:${color}`,
    256,
    (g, s) => {
      const r = rnd(tier * 31 + 7);
      g.fillStyle = color;
      g.fillRect(0, 0, s, s);
      if (tier === 1) {
        for (let y = 0; y < s; y += 16) {
          g.fillStyle = y % 32 ? 'rgba(255,240,200,0.35)' : 'rgba(80,40,10,0.25)';
          g.fillRect(0, y, s, 8);
        }
      } else if (tier === 2) {
        g.strokeStyle = 'rgba(255,255,255,0.5)';
        g.lineWidth = 10;
        g.strokeRect(18, 18, s - 36, s - 36);
        for (let k = 0; k < 3000; k++) {
          g.fillStyle = `rgba(${r() > 0.5 ? '255,255,255' : '0,0,0'},0.05)`;
          g.fillRect(r() * s, r() * s, 2, 2);
        }
      } else {
        g.strokeStyle = '#f5deb3';
        g.lineWidth = 8;
        g.strokeRect(10, 10, s - 20, s - 20);
        g.strokeStyle = '#7f1d1d';
        g.lineWidth = 6;
        g.strokeRect(26, 26, s - 52, s - 52);
        g.fillStyle = '#f5deb3';
        g.beginPath();
        g.moveTo(s / 2, 50);
        g.lineTo(s - 50, s / 2);
        g.lineTo(s / 2, s - 50);
        g.lineTo(50, s / 2);
        g.closePath();
        g.fill();
        g.fillStyle = '#1e3a8a';
        g.beginPath();
        g.arc(s / 2, s / 2, 34, 0, Math.PI * 2);
        g.fill();
      }
    },
    false,
  );
}

/** A painting: a few soft blocks of colour, seeded. */
export function paintingTexture(seed: number): THREE.Texture {
  return canvasTex(
    `paint:${seed}`,
    128,
    (g, s) => {
      const r = rnd(seed * 131 + 3);
      const pal = ['#f59e0b', '#ef4444', '#0ea5e9', '#10b981', '#8b5cf6', '#f472b6', '#1e293b'];
      g.fillStyle = '#f8f3e7';
      g.fillRect(0, 0, s, s);
      for (let k = 0; k < 6; k++) {
        g.fillStyle = pal[Math.floor(r() * pal.length)]!;
        g.globalAlpha = 0.75;
        if (r() > 0.5) {
          g.beginPath();
          g.arc(r() * s, r() * s, 10 + r() * 34, 0, Math.PI * 2);
          g.fill();
        } else g.fillRect(r() * s, r() * s, 20 + r() * 60, 20 + r() * 60);
      }
      g.globalAlpha = 1;
    },
    false,
  );
}

/** A soft round shadow (contact shadows under furniture and people). */
function blobTexture(): THREE.Texture {
  return canvasTex(
    'blob',
    128,
    (g, s) => {
      const grd = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
      grd.addColorStop(0, 'rgba(0,0,0,0.55)');
      grd.addColorStop(0.55, 'rgba(0,0,0,0.25)');
      grd.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = grd;
      g.fillRect(0, 0, s, s);
    },
    false,
  );
}

/** A soft edge: darkens the floor along walls (baked ambient occlusion). */
export function edgeTexture(): THREE.Texture {
  return canvasTex(
    'edge',
    64,
    (g, s) => {
      const grd = g.createLinearGradient(0, 0, 0, s);
      grd.addColorStop(0, 'rgba(0,0,0,0.42)');
      grd.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = grd;
      g.fillRect(0, 0, s, s);
    },
    false,
  );
}

/** A soft glow sprite (lamps, stage lights). */
export function glowTexture(): THREE.Texture {
  return canvasTex(
    'glow',
    64,
    (g, s) => {
      const grd = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
      grd.addColorStop(0, 'rgba(255,255,255,1)');
      grd.addColorStop(0.3, 'rgba(255,255,255,0.45)');
      grd.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = grd;
      g.fillRect(0, 0, s, s);
    },
    false,
  );
}

/** A screen's picture: a few bright shapes (a film, a game, a slide). */
export function screenTexture(kind: 'film' | 'game' | 'slide' | 'lyrics' | 'menu'): THREE.Texture {
  return canvasTex(
    `screen:${kind}`,
    128,
    (g, s) => {
      const grd = g.createLinearGradient(0, 0, s, s);
      if (kind === 'film') {
        grd.addColorStop(0, '#1e3a8a');
        grd.addColorStop(1, '#f97316');
        g.fillStyle = grd;
        g.fillRect(0, 0, s, s);
        g.fillStyle = '#0f172a';
        g.beginPath();
        g.moveTo(0, s);
        g.lineTo(s * 0.35, s * 0.55);
        g.lineTo(s * 0.6, s * 0.75);
        g.lineTo(s, s * 0.45);
        g.lineTo(s, s);
        g.fill();
        g.fillStyle = '#fde68a';
        g.beginPath();
        g.arc(s * 0.7, s * 0.3, 12, 0, Math.PI * 2);
        g.fill();
      } else if (kind === 'game') {
        g.fillStyle = '#0b1020';
        g.fillRect(0, 0, s, s);
        const cols = ['#22d3ee', '#f472b6', '#facc15', '#4ade80'];
        for (let k = 0; k < 10; k++) {
          g.fillStyle = cols[k % 4]!;
          g.fillRect((k * 37) % s, (k * 53) % s, 14, 14);
        }
      } else if (kind === 'slide') {
        g.fillStyle = '#f8fafc';
        g.fillRect(0, 0, s, s);
        g.fillStyle = '#2563eb';
        g.fillRect(10, 12, s - 20, 16);
        g.fillStyle = '#94a3b8';
        for (let k = 0; k < 4; k++) g.fillRect(14, 40 + k * 14, s * 0.5 - k * 8, 6);
        g.fillStyle = '#10b981';
        for (let k = 0; k < 4; k++) g.fillRect(s * 0.62 + k * 10, s - 20 - k * 16, 7, k * 16 + 8);
      } else if (kind === 'lyrics') {
        g.fillStyle = '#312e81';
        g.fillRect(0, 0, s, s);
        g.fillStyle = '#f9a8d4';
        for (let k = 0; k < 3; k++) g.fillRect(16, 34 + k * 24, s - 32 - k * 18, 9);
      } else {
        g.fillStyle = '#1c1917';
        g.fillRect(0, 0, s, s);
        g.fillStyle = '#fbbf24';
        for (let k = 0; k < 5; k++) g.fillRect(14, 14 + k * 20, s * 0.6, 6);
      }
    },
    false,
  );
}

/** A sign's text on a board. */
export function signTexture(text: string, bg: string, fg = '#fff'): THREE.Texture {
  return canvasTex(
    `sign:${text}:${bg}:${fg}`,
    512,
    (g, s) => {
      g.fillStyle = bg;
      g.fillRect(0, 0, s, s / 4);
      g.fillStyle = fg;
      g.font = `bold ${Math.round(s / 10)}px system-ui, sans-serif`;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(text, s / 2, s / 8, s - 20);
    },
    false,
  );
}

// ---------------------------------------------------------------------------
// The builder

export interface PartOpts extends MatOpts {
  rx?: number;
  ry?: number;
  rz?: number;
  /** Rounded box edge radius. */
  round?: number;
  seg?: number;
  /** Doesn't cast a shadow (glass, glows, rugs). */
  noShadow?: boolean;
}

interface Bucket {
  mat: THREE.Material;
  geos: THREE.BufferGeometry[];
  shadow: boolean;
}

const tmp = new THREE.Matrix4();
const q = new THREE.Quaternion();
const e = new THREE.Euler();

/**
 * Collects primitives (box, cylinder, sphere…) in a local frame and builds
 * one merged mesh per material. `y` is the bottom of a box or cylinder.
 */
export class Kit {
  private buckets = new Map<THREE.Material, Bucket>();
  /** Meshes that stay separate (animated parts). */
  readonly extras: THREE.Object3D[] = [];

  add(geo: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number, o: PartOpts) {
    e.set(o.rx ?? 0, o.ry ?? 0, o.rz ?? 0);
    q.setFromEuler(e);
    tmp.compose(new THREE.Vector3(x, y, z), q, new THREE.Vector3(1, 1, 1));
    const g = geo.index ? geo.toNonIndexed() : geo;
    g.applyMatrix4(tmp);
    for (const k of Object.keys(g.attributes))
      if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
    let b = this.buckets.get(m);
    if (!b) {
      b = { mat: m, geos: [], shadow: !o.noShadow };
      this.buckets.set(m, b);
    }
    if (o.noShadow) b.shadow = false;
    b.geos.push(g);
    return this;
  }

  private m(color: string, o: PartOpts) {
    return mat(color, o);
  }

  /** A box: w (x) × h (y) × d (z), bottom at y. */
  box(
    w: number,
    h: number,
    d: number,
    color: string,
    x: number,
    y: number,
    z: number,
    o: PartOpts = {},
  ) {
    const geo =
      o.round && o.round > 0
        ? new RoundedBoxGeometry(w, h, d, 2, Math.min(o.round, w / 2, h / 2, d / 2) * 0.999)
        : new THREE.BoxGeometry(w, h, d);
    geo.translate(0, h / 2, 0);
    return this.add(geo, this.m(color, o), x, y, z, o);
  }

  /** A cylinder (or cone), bottom at y. */
  cyl(
    rTop: number,
    rBot: number,
    h: number,
    color: string,
    x: number,
    y: number,
    z: number,
    o: PartOpts = {},
  ) {
    const geo = new THREE.CylinderGeometry(rTop, rBot, h, o.seg ?? 16);
    geo.translate(0, h / 2, 0);
    return this.add(geo, this.m(color, o), x, y, z, o);
  }

  /** A sphere (scaled to an ellipsoid with sx/sy/sz), centred at (x, y, z). */
  sphere(
    r: number,
    color: string,
    x: number,
    y: number,
    z: number,
    o: PartOpts & { sx?: number; sy?: number; sz?: number } = {},
  ) {
    const geo = new THREE.SphereGeometry(
      r,
      o.seg ?? 14,
      Math.max(6, Math.round((o.seg ?? 14) * 0.7)),
    );
    geo.scale(o.sx ?? 1, o.sy ?? 1, o.sz ?? 1);
    return this.add(geo, this.m(color, o), x, y, z, o);
  }

  /** A torus (a ring, a tyre), centred, lying in the xy plane before rotation. */
  torus(r: number, tube: number, color: string, x: number, y: number, z: number, o: PartOpts = {}) {
    const geo = new THREE.TorusGeometry(r, tube, 8, o.seg ?? 20);
    return this.add(geo, this.m(color, o), x, y, z, o);
  }

  /** A flat panel (a picture, a screen) facing +z, centred at (x, y, z). */
  plane(w: number, h: number, color: string, x: number, y: number, z: number, o: PartOpts = {}) {
    const geo = new THREE.PlaneGeometry(w, h);
    return this.add(geo, this.m(color, { ...o, noShadow: true }), x, y, z, {
      ...o,
      noShadow: true,
    });
  }

  /** Chairs were drawn (./furniture.ts chairAt): they become CC0 chairs when the models arrive. */
  chairs = false;

  /** Forget the merged parts (a CC0 model stands in for them); kept meshes stay. */
  dropParts() {
    this.buckets.clear();
  }

  /** Keep a mesh separate (it moves or changes colour). */
  keep(obj: THREE.Object3D) {
    this.extras.push(obj);
    return obj;
  }

  build(): THREE.Group {
    const g = new THREE.Group();
    for (const b of this.buckets.values()) {
      if (!b.geos.length) continue;
      const geo = b.geos.length === 1 ? b.geos[0]! : mergeGeometries(b.geos, false);
      if (!geo) continue;
      geo.computeBoundingSphere();
      const mesh = new THREE.Mesh(geo, b.mat);
      mesh.castShadow = b.shadow;
      mesh.receiveShadow = true;
      // (The low-poly body: swapped for a CC0 model when one arrives.)
      mesh.userData.kitPart = true;
      g.add(mesh);
    }
    for (const x of this.extras) g.add(x);
    this.buckets.clear();
    return g;
  }
}

/**
 * A rug's height in its room: flush on the floor (a room's floor is at y 0
 * or a hair above it), just over the floor's baked edge shading and under
 * the contact shadows (0.012) of what stands on it.
 */
export const RUG_Y = 0.008;

/** A flat soft shadow under something (w × d metres). */
export function contactShadow(w: number, d: number, opacity = 0.55): THREE.Mesh {
  const m = new THREE.MeshBasicMaterial({
    map: blobTexture(),
    transparent: true,
    depthWrite: false,
    opacity,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, d), m);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0.012;
  mesh.renderOrder = 1;
  mesh.userData.contactShadow = true;
  return mesh;
}

/** Free a scene graph's GPU memory (shared cached materials and textures are kept). */
export function disposeTree(root: THREE.Object3D) {
  // Parts kept for next time (`userData.keep`, ./house.ts's worlds) give up
  // their GPU copies with the rest but are only taken out, not thrown away.
  const keep: THREE.Object3D[] = [];
  root.traverse((o) => {
    if (o !== root && o.userData.keep) keep.push(o);
    const m = o as THREE.Mesh;
    // A furnished room's instanced meshes (./dress/core.ts) let go of their own
    // buffers (matrices and colours). Only theirs: other views keep instanced
    // meshes they draw again after this (a world's kept parts, pooled crowds),
    // and a disposed one drawn again binds buffers that are gone.
    if ((o as THREE.InstancedMesh).isInstancedMesh && o.userData.ownInstances)
      (o as THREE.InstancedMesh).dispose();
    // (The CC0 models' geometry and colours are shared by everyone drawn from them.)
    if (m.geometry && !m.geometry.userData.shared) m.geometry.dispose();
    const mats = Array.isArray(m.material) ? m.material : m.material ? [m.material] : [];
    for (const x of mats) {
      if (x.userData.shared) continue;
      let cached = false;
      for (const v of MATS.values()) if (v === x) cached = true;
      if (!cached) x.dispose();
    }
  });
  for (const k of keep) k.removeFromParent();
}
/** Lighten (amt > 0) or darken a hex colour. */
export function tone(hex: string, amt: number): string {
  const c = new THREE.Color(hex);
  const hsl = { h: 0, s: 0, l: 0 };
  c.getHSL(hsl);
  c.setHSL(hsl.h, hsl.s, Math.max(0, Math.min(1, hsl.l + amt)));
  return `#${c.getHexString()}`;
}
