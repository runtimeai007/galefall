// Island heightfield, road network and biome map. Pure data: no rendering here.
import { clamp, clamp01, lerp, smooth, fbm, vnoise } from '../core/util.js';
import { WORLD, HALF } from './config.js';

export const CELL = 4, N = WORLD / CELL + 1; // 257 x 257 height samples
export const RN = 512, RC = 2;                // 2 m road / biome grid

/** Named locations. h = pad height, r = flat radius. */
export const POIS = [
  { id: 'city', name: 'Meridian', x: 4, z: 8, r: 118, h: 14, blend: 40, big: true },
  { id: 'fishing', name: 'Saltwick', x: 268, z: 196, r: 52, h: 5, blend: 34 },
  { id: 'town', name: 'Millbrook', x: -212, z: 132, r: 54, h: 12, blend: 32 },
  { id: 'suburb', name: 'Juniper Row', x: 92, z: -212, r: 56, h: 17, blend: 34 },
  { id: 'factory', name: 'Copperline Works', x: 246, z: -52, r: 60, h: 11, blend: 34 },
  { id: 'port', name: 'Port Vesper', x: 306, z: -214, r: 50, h: 4, blend: 26 },
  { id: 'farm', name: 'Goldenrod Farm', x: 72, z: 222, r: 66, h: 9, blend: 34 },
  { id: 'forest', name: 'Thornwood', x: -128, z: 278, r: 30, h: 13, blend: 60 },
  { id: 'array', name: 'Echo Array', x: -178, z: -186, r: 30, h: 58, blend: 34 },
  { id: 'bastion', name: 'Old Bastion', x: -338, z: -18, r: 40, h: 31, blend: 30 },
  { id: 'quarry', name: 'The Cut', x: -92, z: -118, r: 34, h: 7, blend: 26 },
  { id: 'beach', name: 'Gull Sands', x: 24, z: 362, r: 34, h: 2.6, blend: 30 },
  { id: 'wreck', name: 'The Marrow', x: 84, z: -372, r: 26, h: 1.6, blend: 30, minor: true },
  { id: 'light', name: 'Lantern Point', x: 368, z: 74, r: 15, h: 15, blend: 26, minor: true },
  { id: 'lookout', name: 'Kestrel Lookout', x: 152, z: 92, r: 13, h: 33, blend: 30, minor: true },
  { id: 'camp', name: 'Pinewatch Camp', x: -300, z: 236, r: 17, h: 12, blend: 30, minor: true },
  { id: 'relay', name: 'Relay Bunker', x: -258, z: -330, r: 15, h: 24, blend: 30, minor: true },
];
export const poi = (id) => POIS.find((p) => p.id === id);

/** Roads as control points; type 0 = paved, 1 = dirt. */
export const ROADS = [
  { t: 0, w: 5, p: [[88, 8], [150, -4], [196, -40], [246, -52]] },
  { t: 0, w: 5, p: [[246, -52], [282, -112], [300, -168], [306, -214]] },
  { t: 0, w: 5, p: [[4, -84], [22, -140], [70, -176], [92, -212]] },
  { t: 0, w: 4.5, p: [[92, -212], [160, -236], [230, -232], [306, -214]] },
  { t: 0, w: 5, p: [[-88, 12], [-138, 44], [-168, 104], [-212, 132]] },
  { t: 0, w: 5, p: [[8, 98], [22, 146], [50, 178], [72, 222]] },
  { t: 0, w: 4.5, p: [[72, 222], [140, 232], [206, 208], [268, 196]] },
  { t: 1, w: 3.5, p: [[72, 222], [58, 290], [34, 330], [24, 362]] },
  { t: 1, w: 3.5, p: [[-212, 132], [-194, 200], [-164, 246], [-128, 278]] },
  { t: 1, w: 3.2, p: [[-128, 278], [-190, 268], [-250, 252], [-300, 236]] },
  { t: 1, w: 3.2, p: [[-128, 278], [-60, 300], [-20, 330], [24, 362]] },
  { t: 1, w: 3.5, p: [[-212, 132], [-272, 92], [-306, 40], [-338, -18]] },
  { t: 1, w: 3.5, p: [[-60, -56], [-78, -84], [-92, -118]] },
  { t: 1, w: 3.2, p: [[-92, -118], [-128, -132], [-140, -160], [-178, -186]] },
  { t: 1, w: 3.2, p: [[92, -212], [104, -270], [92, -326], [84, -372]] },
  { t: 0, w: 4.5, p: [[246, -52], [288, 0], [330, 40], [368, 74]] },
  { t: 1, w: 3.2, p: [[368, 74], [340, 130], [300, 160], [268, 196]] },
  { t: 1, w: 3, p: [[90, 40], [118, 60], [152, 92]] },
];
export const BIOME = { GRASS: 0, FOREST: 1, FIELD: 2, SAND: 3, ROCK: 4, SNOW: 5, MOOR: 6 };

function spline(pts, step) { // Catmull-Rom resampled
  const out = [], P = (i) => pts[clamp(i, 0, pts.length - 1)];
  for (let i = 0; i < pts.length - 1; i++) {
    const a = P(i - 1), b = P(i), c = P(i + 1), d = P(i + 2);
    const n = Math.max(2, Math.ceil(Math.hypot(c[0] - b[0], c[1] - b[1]) / step));
    for (let k = 0; k < n; k++) {
      const t = k / n, t2 = t * t, t3 = t2 * t, o = [0, 0];
      for (let q = 0; q < 2; q++) o[q] = 0.5 * (2 * b[q] + (c[q] - a[q]) * t + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * t2 + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * t3);
      out.push(o);
    }
  }
  out.push(pts[pts.length - 1].slice()); return out;
}

export class Terrain {
  constructor() {
    this.h = new Float32Array(N * N);
    this.road = new Float32Array(RN * RN).fill(99);   // distance to road edge in metres
    this.roadType = new Uint8Array(RN * RN);
    this.biome = new Uint8Array(RN * RN);
    this.paints = [];                                  // vector shapes drawn on the ground (streets, fields...)
    this.roads = ROADS.map((r) => ({ ...r, pts: spline(r.p, 4) }));
    this.generate();
  }
  base(x, z) {
    const a = Math.atan2(z, x), R = 432 + (vnoise(Math.cos(a) * 2.4 + 9, Math.sin(a) * 2.4 + 9, 5) - 0.5) * 92 + (vnoise(Math.cos(a) * 7, Math.sin(a) * 7, 6) - 0.5) * 34;
    const d = Math.hypot(x, z);
    let e = Math.max(d / R, 0);
    let h = 6 + fbm(x * 0.0085 + 3, z * 0.0085 + 7, 4, 11) * 13;
    const bump = (cx, cz, r, k, p = 1.5) => { const t = clamp01(1 - Math.hypot(x - cx, z - cz) / r); return k * Math.pow(t, p); };
    // Mount Harrow massif with ridged detail
    const m = bump(-226, -240, 208, 1, 1.25);
    if (m > 0) { const rg = 1 - Math.abs(fbm(x * 0.016, z * 0.016, 4, 31) * 2 - 1); h += m * (74 + rg * rg * 44); }
    h += bump(154, 90, 104, 30) + bump(-338, -18, 120, 26) + bump(-60, 208, 90, 9) + bump(-20, -290, 110, 13) + bump(180, -140, 90, 16) + bump(-120, -40, 80, 14) + bump(220, 60, 80, 10) + bump(370, 74, 60, 14);
    const s = smooth(1.06, 0.8, e);
    h = lerp(-16, h, s);
    if (h > 0) h = (h * h) / (h + 2.6);               // flatten beaches
    return h;
  }
  generate() {
    const { h } = this;
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) h[j * N + i] = this.base(i * CELL - HALF, j * CELL - HALF);
    this.pads();
    // Roads: smooth a height profile, then carve it into the terrain.
    const best = new Float32Array(N * N).fill(1e9), bh = new Float32Array(N * N);
    for (const r of this.roads) {
      let hs = r.pts.map((p) => this.height(p[0], p[1]));
      for (let k = 0; k < 14; k++) hs = hs.map((v, i) => (i === 0 || i === hs.length - 1 ? v : (hs[i - 1] + v * 2 + hs[i + 1]) / 4));
      r.hs = hs = hs.map((v) => Math.max(v, 1.4));
      r.pts.forEach((p, k) => {
        const R = r.w + 13, i0 = Math.max(0, Math.floor((p[0] - R + HALF) / CELL)), i1 = Math.min(N - 1, Math.ceil((p[0] + R + HALF) / CELL)), j0 = Math.max(0, Math.floor((p[1] - R + HALF) / CELL)), j1 = Math.min(N - 1, Math.ceil((p[1] + R + HALF) / CELL));
        for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const d = Math.hypot(i * CELL - HALF - p[0], j * CELL - HALF - p[1]) - r.w; if (d < best[j * N + i]) { best[j * N + i] = d; bh[j * N + i] = hs[k]; } }
        const g = r.w + 9, a0 = Math.floor((p[0] - g + HALF) / RC), a1 = Math.ceil((p[0] + g + HALF) / RC), b0 = Math.floor((p[1] - g + HALF) / RC), b1 = Math.ceil((p[1] + g + HALF) / RC);
        for (let j = Math.max(0, b0); j <= Math.min(RN - 1, b1); j++) for (let i = Math.max(0, a0); i <= Math.min(RN - 1, a1); i++) { const d = Math.hypot(i * RC + 1 - HALF - p[0], j * RC + 1 - HALF - p[1]) - r.w; if (d < this.road[j * RN + i]) { this.road[j * RN + i] = d; this.roadType[j * RN + i] = r.t; } }
      });
    }
    for (let k = 0; k < N * N; k++) if (best[k] < 13) h[k] = lerp(h[k], bh[k], smooth(13, 2.5, best[k]));
    this.pads();
    this.maxH = h.reduce((a, b) => Math.max(a, b), 0);
    this.biomes();
  }
  pads() {
    const { h } = this;
    for (const p of POIS) {
      const R = p.r + p.blend;
      for (let j = Math.max(0, Math.floor((p.z - R + HALF) / CELL)); j <= Math.min(N - 1, (p.z + R + HALF) / CELL); j++)
        for (let i = Math.max(0, Math.floor((p.x - R + HALF) / CELL)); i <= Math.min(N - 1, (p.x + R + HALF) / CELL); i++) {
          const d = Math.hypot(i * CELL - HALF - p.x, j * CELL - HALF - p.z), t = smooth(R, p.r, d);
          if (t > 0) h[j * N + i] = lerp(h[j * N + i], p.h, t);
        }
    }
  }
  biomes() {
    for (let j = 0; j < RN; j++) for (let i = 0; i < RN; i++) {
      const x = i * RC + 1 - HALF, z = j * RC + 1 - HALF, h = this.height(x, z), sl = this.slope(x, z), n = fbm(x * 0.012, z * 0.012, 3, 71);
      let b = BIOME.GRASS;
      const forest = Math.max(1 - Math.hypot(x + 140, z - 262) / 150, 1 - Math.hypot(x + 300, z - 210) / 110, 1 - Math.hypot(x + 150, z + 60) / 70, 1 - Math.hypot(x - 190, z + 145) / 62, 1 - Math.hypot(x + 20, z + 300) / 95, 1 - Math.hypot(x + 200, z + 120) / 80);
      if (forest + (n - 0.5) * 0.9 > 0.22) b = BIOME.FOREST;
      if (Math.hypot(x - 72, z - 222) < 118 + (n - 0.5) * 60) b = BIOME.FIELD;
      if (Math.hypot(x + 338, z + 18) < 92 + (n - 0.5) * 50) b = BIOME.MOOR;
      if (h < 2.3 + (n - 0.5) * 1.6) b = BIOME.SAND;
      if (sl > 0.62 + (n - 0.5) * 0.3 || Math.hypot(x + 92, z + 118) < 46) b = BIOME.ROCK;
      if (h > 72 + (n - 0.5) * 26 && sl < 1.15) b = BIOME.SNOW;
      this.biome[j * RN + i] = b;
    }
  }
  /** Exact height on the rendered triangle mesh. */
  height(x, z) {
    const fx = clamp((x + HALF) / CELL, 0, N - 1.001), fz = clamp((z + HALF) / CELL, 0, N - 1.001), i = fx | 0, j = fz | 0, u = fx - i, v = fz - j, h = this.h, k = j * N + i;
    const a = h[k], b = h[k + 1], c = h[k + N], d = h[k + N + 1];
    return u + v < 1 ? a + (b - a) * u + (c - a) * v : d + (c - d) * (1 - u) + (b - d) * (1 - v);
  }
  normal(x, z, o = {}) {
    const e = 1.5, dx = this.height(x - e, z) - this.height(x + e, z), dz = this.height(x, z - e) - this.height(x, z + e), l = Math.hypot(dx, 2 * e, dz);
    o.x = dx / l; o.y = (2 * e) / l; o.z = dz / l; return o;
  }
  slope(x, z) { const e = 2; return Math.hypot(this.height(x + e, z) - this.height(x - e, z), this.height(x, z + e) - this.height(x, z - e)) / (2 * e); }
  gi(x, z) { return clamp(((z + HALF) / RC) | 0, 0, RN - 1) * RN + clamp(((x + HALF) / RC) | 0, 0, RN - 1); }
  roadDist(x, z) { return this.road[this.gi(x, z)]; }
  biomeAt(x, z) { return this.biome[this.gi(x, z)]; }
  /** Footstep / impact surface name. */
  surface(x, z) {
    const g = this.gi(x, z); if (this.road[g] < 0) return this.roadType[g] ? 'dirt' : 'stone';
    if (Math.hypot(x - 4, z - 8) < 104) return 'stone';
    const b = this.biome[g]; return b === BIOME.SAND ? 'sand' : b === BIOME.ROCK ? 'stone' : b === BIOME.SNOW ? 'sand' : 'grass';
  }
  raycast(ox, oy, oz, dx, dy, dz, max) {
    let t = 0, prev = 0; if (oy > this.maxH + 1) { if (dy >= 0) return Infinity; t = prev = (this.maxH + 1 - oy) / dy; }
    if (oy < this.height(ox, oz)) return 0;
    while (t < max) {
      const y = oy + dy * t, g = this.height(ox + dx * t, oz + dz * t), gap = y - g;
      if (gap < 0) { let a = prev, b = t; for (let k = 0; k < 10; k++) { const m = (a + b) / 2; if (oy + dy * m < this.height(ox + dx * m, oz + dz * m)) b = m; else a = m; } return b; }
      if (dy > 0 && y > this.maxH) return Infinity;
      prev = t; t += clamp(gap * 0.5, 0.6, 9);
    }
    return Infinity;
  }
}
