// Two-level pathfinding: 8 m A* across the island, 1 m A* around walls and doorways.
import { clamp } from '../core/util.js';
import { HALF, WORLD } from './config.js';

const N = WORLD, CC = 8, CN = WORLD / CC;
class Heap { // binary heap of (key, value)
  constructor() { this.k = []; this.v = []; }
  clear() { this.k.length = this.v.length = 0; }
  push(k, v) { const K = this.k, V = this.v; let i = K.length; K.push(k); V.push(v); while (i) { const p = (i - 1) >> 1; if (K[p] <= k) break; K[i] = K[p]; V[i] = V[p]; i = p; } K[i] = k; V[i] = v; }
  pop() { const K = this.k, V = this.v, r = V[0], k = K.pop(), v = V.pop(), n = K.length; if (n) { let i = 0; for (;;) { let c = 2 * i + 1; if (c >= n) break; if (c + 1 < n && K[c + 1] < K[c]) c++; if (K[c] >= k) break; K[i] = K[c]; V[i] = V[c]; i = c; } K[i] = k; V[i] = v; } return r; }
  get size() { return this.k.length; }
}
const NB = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, 1.414], [1, -1, 1.414], [-1, 1, 1.414], [-1, -1, 1.414]];

export class Nav {
  constructor(world) {
    this.w = world; this.t = world.t; this.g = new Float32Array(N * N); this.par = new Int32Array(N * N); this.st = new Uint32Array(N * N); this.stamp = 0; this.heap = new Heap();
    this.block = new Uint8Array(N * N); // static terrain blockers (water, cliffs)
    for (let z = 0; z < N; z += 2) for (let x = 0; x < N; x += 2) {
      const wx = x + 1 - HALF, wz = z + 1 - HALF, b = this.t.height(wx, wz) < -0.5 ? 1 : this.t.slope(wx, wz) > 1.15 ? 1 : 0;
      if (b) this.block[z * N + x] = this.block[z * N + x + 1] = this.block[(z + 1) * N + x] = this.block[(z + 1) * N + x + 1] = 1;
    }
    this.coarse();
  }
  coarse() {
    const c = (this.cc = new Float32Array(CN * CN));
    for (let j = 0; j < CN; j++) for (let i = 0; i < CN; i++) {
      let b = 0, o = 0; for (let z = 0; z < CC; z += 2) for (let x = 0; x < CC; x += 2) { const k = (j * CC + z) * N + i * CC + x; b += this.block[k]; o += this.w.occ[k] ? 1 : 0; }
      const x = i * CC + 4 - HALF, z = j * CC + 4 - HALF, s = this.t.slope(x, z);
      c[j * CN + i] = b > 9 ? 0 : (1 + b * 0.5 + o * 0.35 + s * s * 5) * (this.t.roadDist(x, z) < 2 ? 0.75 : 1);
    }
    this.cg = new Float32Array(CN * CN); this.cp = new Int32Array(CN * CN); this.cs = new Uint32Array(CN * CN);
  }
  blocked(x, z) { const i = (x + HALF) | 0, j = (z + HALF) | 0; if (i < 0 || j < 0 || i >= N || j >= N) return true; const k = j * N + i; return this.w.occ[k] > 0 || this.block[k] > 0; }
  /** Nearest unblocked cell centre. */
  open(x, z, r = 4) {
    if (!this.blocked(x, z)) return { x, z };
    for (let q = 1; q <= r; q++) for (let a = 0; a < 8 * q; a++) { const t = (a / (8 * q)) * Math.PI * 2, px = x + Math.cos(t) * q, pz = z + Math.sin(t) * q; if (!this.blocked(px, pz)) return { x: px, z: pz }; }
    return null;
  }
  clear(ax, az, bx, bz) {
    const d = Math.hypot(bx - ax, bz - az), n = Math.ceil(d / 0.5), ux = -(bz - az) / (d || 1) * 0.36, uz = (bx - ax) / (d || 1) * 0.36;
    for (let i = 1; i <= n; i++) { const t = i / n, x = ax + (bx - ax) * t, z = az + (bz - az) * t; if (this.blocked(x + ux, z + uz) || this.blocked(x - ux, z - uz)) return false; }
    return true;
  }
  /** Fine path; returns smoothed waypoints or null. Partial paths go to the closest reached cell. */
  fine(ax, az, bx, bz, max = 3500) {
    const s = this.open(ax, az, 3), e = this.open(bx, bz, 3); if (!s || !e) return null;
    if (this.clear(s.x, s.z, e.x, e.z)) return [e];
    const st = ++this.stamp, H = this.heap; H.clear(); const si = (s.x + HALF) | 0, sj = (s.z + HALF) | 0, ei = (e.x + HALF) | 0, ej = (e.z + HALF) | 0, S = sj * N + si, E = ej * N + ei;
    const hf = (i, j) => { const a = Math.abs(i - ei), b = Math.abs(j - ej); return (a + b - 0.586 * Math.min(a, b)) * 1.15; };
    this.g[S] = 0; this.par[S] = -1; this.st[S] = st; H.push(hf(si, sj), S); let n = 0, best = S, bh = hf(si, sj), found = false; const occ = this.w.occ, blk = this.block;
    while (H.size && n++ < max) {
      const k = H.pop(), i = k % N, j = (k / N) | 0; if (k === E) { best = k; found = true; break; } const h = hf(i, j); if (h < bh) { bh = h; best = k; }
      for (const [di, dj, c] of NB) {
        const x = i + di, y = j + dj; if (x < 1 || y < 1 || x >= N - 1 || y >= N - 1) continue; const q = y * N + x; if (occ[q] || blk[q]) continue;
        if (di && dj && (occ[j * N + x] || occ[y * N + i])) continue;
        const near = occ[q + 1] || occ[q - 1] || occ[q + N] || occ[q - N] ? 0.6 : 0, g = this.g[k] + c + near;
        if (this.st[q] !== st || g < this.g[q]) { this.st[q] = st; this.g[q] = g; this.par[q] = k; H.push(g + hf(x, y), q); }
      }
    }
    if (best === S) return null; const raw = []; for (let k = best; k !== -1; k = this.par[k]) raw.push({ x: (k % N) + 0.5 - HALF, z: ((k / N) | 0) + 0.5 - HALF }); raw.reverse(); if (found) raw[raw.length - 1] = e;
    const out = []; let a = 0; while (a < raw.length - 1) { let b = Math.min(raw.length - 1, a + 24); while (b > a + 1 && !this.clear(raw[a].x, raw[a].z, raw[b].x, raw[b].z)) b--; out.push(raw[b]); a = b; }
    out.partial = !found; return out;
  }
  /** Coarse waypoints between far apart points. */
  far(ax, az, bx, bz) {
    const ci = (v) => clamp(((v + HALF) / CC) | 0, 1, CN - 2), S = ci(az) * CN + ci(ax), E = ci(bz) * CN + ci(bx), ei = E % CN, ej = (E / CN) | 0, st = ++this.stamp, H = this.heap; H.clear();
    const hf = (k) => Math.hypot((k % CN) - ei, ((k / CN) | 0) - ej) * 0.8; this.cg[S] = 0; this.cp[S] = -1; this.cs[S] = st; H.push(hf(S), S); let best = S, bh = 1e9;
    while (H.size) {
      const k = H.pop(); if (k === E) { best = k; break; } const h = hf(k); if (h < bh) { bh = h; best = k; } const i = k % CN, j = (k / CN) | 0;
      for (const [di, dj, c] of NB) { const x = i + di, y = j + dj; if (x < 0 || y < 0 || x >= CN || y >= CN) continue; const q = y * CN + x, cc = this.cc[q]; if (!cc) continue; const g = this.cg[k] + c * cc; if (this.cs[q] !== st || g < this.cg[q]) { this.cs[q] = st; this.cg[q] = g; this.cp[q] = k; H.push(g + hf(q), q); } }
    }
    const out = []; for (let k = best; k !== -1; k = this.cp[k]) out.push({ x: (k % CN) * CC + 4 - HALF, z: ((k / CN) | 0) * CC + 4 - HALF }); out.reverse();
    const thin = out.filter((_, i) => i % 3 === 2); thin.push({ x: bx, z: bz }); return thin;
  }
}
