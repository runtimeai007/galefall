// Collision world: destructible objects made of solids in a spatial grid.
import { clamp } from '../core/util.js';
import { HALF, WORLD, PHYS } from './config.js';

export const BOX = 0, RAMP = 1, PYR = 2, CYL = 3;
export const F_GLASS = 1, F_NONAV = 2, F_NOCLIMB = 4;
const GC = 8, GN = WORLD / GC, NAVN = WORLD;
// Ramp directions: which way the surface rises.
export const DIRS = [[1, 0], [0, 1], [-1, 0], [0, -1]];

export class World {
  constructor(terrain) {
    this.t = terrain; this.grid = new Array(GN * GN).fill(null); this.stamp = 1; this.objs = []; this.nid = 1;
    this.occ = new Uint8Array(NAVN * NAVN); // walk blockers per metre
    this.q = [];
  }
  static box(x0, y0, z0, x1, y1, z1, f = 0) { return { t: BOX, x0, y0, z0, x1, y1, z1, f, s: 0, o: null }; }
  /** Sloped slab rising along dir from y0 to y1. */
  static ramp(x0, y0, z0, x1, y1, z1, dir, f = 0) { return { t: RAMP, x0, y0, z0, x1, y1, z1, dir, f, s: 0, o: null }; }
  static pyr(x0, y0, z0, x1, y1, z1, f = 0) { return { t: PYR, x0, y0, z0, x1, y1, z1, f, s: 0, o: null }; }
  static cyl(cx, cz, r, y0, y1, f = 0) { return { t: CYL, cx, cz, r, x0: cx - r, z0: cz - r, x1: cx + r, z1: cz + r, y0, y1, f, s: 0, o: null }; }

  /** Register a destructible object. opts: kind, hp, mat, solids, vis... */
  add(o) {
    o.id = this.nid++; o.alive = true; o.maxHp = o.maxHp ?? o.hp; o.solids = o.solids || [];
    for (const s of o.solids) { s.o = o; this.link(s); }
    this.objs.push(o); return o;
  }
  cells(s, fn) {
    const i0 = clamp(((s.x0 + HALF) / GC) | 0, 0, GN - 1), i1 = clamp(((s.x1 + HALF) / GC) | 0, 0, GN - 1), j0 = clamp(((s.z0 + HALF) / GC) | 0, 0, GN - 1), j1 = clamp(((s.z1 + HALF) / GC) | 0, 0, GN - 1);
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) fn(j * GN + i);
  }
  link(s) { this.cells(s, (k) => { (this.grid[k] || (this.grid[k] = [])).push(s); }); this.navMark(s, 1); s.on = true; }
  unlink(s) { if (!s.on) return; s.on = false; this.cells(s, (k) => { const l = this.grid[k], i = l.indexOf(s); if (i >= 0) { l[i] = l[l.length - 1]; l.pop(); } }); this.navMark(s, -1); }
  navMark(s, d) {
    if (s.f & F_NONAV) return;
    const e = 0.06;
    for (let z = Math.max(0, Math.floor(s.z0 + HALF + e)); z <= Math.min(NAVN - 1, Math.floor(s.z1 + HALF - e)); z++)
      for (let x = Math.max(0, Math.floor(s.x0 + HALF + e)); x <= Math.min(NAVN - 1, Math.floor(s.x1 + HALF - e)); x++) {
        const cx = x + 0.5 - HALF, cz = z + 0.5 - HALF, g = this.t.height(cx, cz);
        let lo = s.y0, hi = s.y1;
        if (s.t === RAMP) { hi = this.surfY(s, cx, cz); lo = hi - 0.3; }
        if (s.t === CYL && s.r > 0.7 && Math.hypot(cx - s.cx, cz - s.cz) > s.r + 0.35) continue;
        if (lo < g + 1.6 && hi > g + 0.65) this.occ[z * NAVN + x] += d;
      }
  }
  /** Remove an object from the world (destroyed or cleaned up). */
  kill(o) { if (!o.alive) return; o.alive = false; for (const s of o.solids) this.unlink(s); }
  revive(o) { if (o.alive) return; o.alive = true; o.hp = o.maxHp; for (const s of o.solids) this.link(s); }
  drop(o) { this.kill(o); const i = this.objs.indexOf(o); if (i >= 0) { this.objs[i] = this.objs[this.objs.length - 1]; this.objs.pop(); } }

  surfY(s, x, z) {
    if (s.t === RAMP) {
      const u = clamp((x - s.x0) / (s.x1 - s.x0), 0, 1), v = clamp((z - s.z0) / (s.z1 - s.z0), 0, 1), d = s.dir;
      return s.y0 + (s.y1 - s.y0) * (d === 0 ? u : d === 1 ? v : d === 2 ? 1 - u : 1 - v);
    }
    if (s.t === PYR) {
      const hx = (s.x1 - s.x0) / 2, hz = (s.z1 - s.z0) / 2, m = Math.max(Math.abs(x - s.x0 - hx) / hx, Math.abs(z - s.z0 - hz) / hz);
      return s.y0 + (s.y1 - s.y0) * clamp(1 - m, 0, 1);
    }
    return s.y1;
  }
  /** Unique solids overlapping an XZ rectangle (returned array is reused). */
  near(x0, z0, x1, z1) {
    const st = ++this.stamp, out = this.q; out.length = 0;
    const i0 = clamp(((x0 + HALF) / GC) | 0, 0, GN - 1), i1 = clamp(((x1 + HALF) / GC) | 0, 0, GN - 1), j0 = clamp(((z0 + HALF) / GC) | 0, 0, GN - 1), j1 = clamp(((z1 + HALF) / GC) | 0, 0, GN - 1);
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const l = this.grid[j * GN + i]; if (!l) continue;
      for (let k = 0; k < l.length; k++) { const s = l[k]; if (s.s !== st) { s.s = st; if (s.x1 >= x0 && s.x0 <= x1 && s.z1 >= z0 && s.z0 <= z1) out.push(s); } }
    }
    return out;
  }
  /** Highest walkable surface at or below y. */
  floorAt(x, z, y, r = 0) {
    let g = this.t.height(x, z), top = null; const l = this.near(x - r, z - r, x + r, z + r);
    for (const s of l) {
      if (s.t === CYL) { if (Math.hypot(x - s.cx, z - s.cz) > s.r + r) continue; }
      const sy = this.surfY(s, x, z); if (sy <= y && sy > g) { g = sy; top = s; }
    }
    this.floorSolid = top; return g;
  }
  /** True when a vertical cylinder overlaps nothing solid. */
  free(x, y, z, r = 0.45, h = 1.7) {
    if (this.t.height(x, z) > y + 0.4) return false;
    for (const s of this.near(x - r, z - r, x + r, z + r)) {
      let lo = s.y0, hi = s.y1; if (s.t === RAMP || s.t === PYR) { hi = this.surfY(s, x, z); lo = hi - 0.25; }
      if (lo < y + h && hi > y + 0.15) return false;
    }
    return true;
  }
  /**
   * Slide a character through the world. c: {x,y,z,vx,vy,vz,h,grounded}
   * Returns impact speed when landing this step (0 otherwise).
   */
  move(c, dt) {
    const r = PHYS.radius, T = this.t; let impact = 0;
    const py = c.y, step = c.grounded ? PHYS.step : 0.3;
    c.x = clamp(c.x + c.vx * dt, -HALF + 6, HALF - 6); c.z = clamp(c.z + c.vz * dt, -HALF + 6, HALF - 6);
    const l = this.near(c.x - 1.2, c.z - 1.2, c.x + 1.2, c.z + 1.2); c.bump = null;
    for (let it = 0; it < 2; it++) for (let k = 0; k < l.length; k++) {
      const s = l[k]; if (!s.on) continue;
      if (s.t === BOX || s.t === CYL) {
        if (c.y + step >= s.y1 || c.y + c.h <= s.y0 + 0.02) continue;
        if (s.t === CYL) { const dx = c.x - s.cx, dz = c.z - s.cz, d = Math.hypot(dx, dz), m = s.r + r; if (d < m) { const q = d < 1e-4 ? 1 : d; c.x = s.cx + (dx / q) * m; c.z = s.cz + (dz / q) * m; c.bump = s; } continue; }
        const qx = clamp(c.x, s.x0, s.x1), qz = clamp(c.z, s.z0, s.z1), dx = c.x - qx, dz = c.z - qz, dd = dx * dx + dz * dz;
        if (dd >= r * r) continue; c.bump = s;
        if (dd > 1e-8) { const d = Math.sqrt(dd), p = (r - d) / d; c.x += dx * p; c.z += dz * p; }
        else { const a = c.x - s.x0, b = s.x1 - c.x, e = c.z - s.z0, f = s.z1 - c.z, m = Math.min(a, b, e, f); if (m === a) c.x = s.x0 - r; else if (m === b) c.x = s.x1 + r; else if (m === e) c.z = s.z0 - r; else c.z = s.z1 + r; }
      } else {
        const x = c.x, z = c.z; if (x < s.x0 - r * 0.6 || x > s.x1 + r * 0.6 || z < s.z0 - r * 0.6 || z > s.z1 + r * 0.6) continue;
        const sy = this.surfY(s, x, z), under = s.t === PYR ? s.y0 : sy - 0.22;
        if (c.y >= sy - 0.72 || c.y + c.h <= under) continue; c.bump = s;
        // Blocked by the slab: leave through the nearest side, or back up toward headroom.
        const a = x - s.x0, b = s.x1 - x, e = z - s.z0, f = s.z1 - z; let m = Math.min(a, b, e, f), px = 0, pz = 0;
        if (m === a) px = -(a + r * 0.62); else if (m === b) px = b + r * 0.62; else if (m === e) pz = -(e + r * 0.62); else pz = f + r * 0.62;
        if (s.t === RAMP) { const need = (c.y + c.h - under) / Math.max(0.1, s.y1 - s.y0) * (s.dir & 1 ? s.z1 - s.z0 : s.x1 - s.x0); if (need < Math.abs(px + pz)) { px = DIRS[s.dir][0] * need; pz = DIRS[s.dir][1] * need; } }
        c.x += px; c.z += pz;
      }
    }
    // Vertical
    c.y += c.vy * dt;
    let g = T.height(c.x, c.z), gs = null; const water = -1.15; if (g < water) { g = water; c.swim = true; } else c.swim = false;
    const reach = py + step; const rr = r * 0.55;
    for (let k = 0; k < l.length; k++) {
      const s = l[k]; if (!s.on || c.x < s.x0 - rr || c.x > s.x1 + rr || c.z < s.z0 - rr || c.z > s.z1 + rr) continue;
      if (s.t === CYL && Math.hypot(c.x - s.cx, c.z - s.cz) > s.r + rr) continue;
      const sy = this.surfY(s, c.x, c.z);
      if (sy <= reach + (s.t === RAMP || s.t === PYR ? 0.15 : 0)) { if (sy > g) { g = sy; gs = s; } }
      else if (c.vy > 0) { const lo = s.t === RAMP ? sy - 0.22 : s.y0; if (py + c.h <= lo + 0.25 && c.y + c.h > lo) { c.y = lo - c.h; c.vy = 0; } }
    }
    c.ground = gs;
    if (c.vy <= 0 && (c.y <= g || (c.grounded && c.y - g < 0.55))) { if (!c.grounded) impact = -c.vy; c.y = g; c.vy = 0; c.grounded = true; } else c.grounded = false;
    // Slide down slopes too steep to stand on
    if (c.grounded && !gs && !c.swim) { const n = T.normal(c.x, c.z, this._n || (this._n = {})); if (n.y < PHYS.maxSlope) { const k = (PHYS.maxSlope - n.y) * 95 * dt; c.x += n.x * k; c.z += n.z * k; c.y = Math.max(c.y - k * 0.6, T.height(c.x, c.z)); c.sliding = true; } else c.sliding = false; } else c.sliding = false;
    return impact;
  }
  /** Ray against terrain and solids. skip: bit flags of solids to ignore. pass: collects glass objects crossed. */
  ray(ox, oy, oz, dx, dy, dz, max, skip = 0, pass = null, out = {}) {
    let best = Math.min(max, this.t.raycast(ox, oy, oz, dx, dy, dz, max)), hs = null, nx = 0, ny = 1, nz = 0; const terr = best < max;
    const st = ++this.stamp; let i = Math.floor((ox + HALF) / GC), j = Math.floor((oz + HALF) / GC);
    const si = dx > 0 ? 1 : -1, sj = dz > 0 ? 1 : -1, ax = Math.abs(dx) < 1e-9 ? Infinity : GC / Math.abs(dx), az = Math.abs(dz) < 1e-9 ? Infinity : GC / Math.abs(dz);
    let tx = ax === Infinity ? Infinity : ((dx > 0 ? (i + 1) * GC : i * GC) - HALF - ox) / dx, tz = az === Infinity ? Infinity : ((dz > 0 ? (j + 1) * GC : j * GC) - HALF - oz) / dz, t = 0;
    const ix = 1 / (dx || 1e-12), iy = 1 / (dy || 1e-12), iz = 1 / (dz || 1e-12);
    while (t <= best && i >= 0 && j >= 0 && i < GN && j < GN) {
      const l = this.grid[j * GN + i];
      if (l) for (let k = 0; k < l.length; k++) {
        const s = l[k]; if (s.s === st) continue; s.s = st; if (s.f & skip) continue;
        // Slab test against the bounding box first
        let a = (s.x0 - ox) * ix, b = (s.x1 - ox) * ix, n = 0, near, far; if (a > b) { const q = a; a = b; b = q; } near = a; far = b;
        a = (s.y0 - (s.t === RAMP ? 0.22 : 0) - oy) * iy; b = (s.y1 - oy) * iy; if (a > b) { const q = a; a = b; b = q; } if (a > near) { near = a; n = 1; } if (b < far) far = b;
        a = (s.z0 - oz) * iz; b = (s.z1 - oz) * iz; if (a > b) { const q = a; a = b; b = q; } if (a > near) { near = a; n = 2; } if (b < far) far = b;
        if (near > far || far < 0 || near >= best) continue;
        let h = -1, mx = 0, my = 0, mz = 0;
        if (s.t === BOX) { h = Math.max(near, 0); if (n === 0) mx = -si; else if (n === 1) my = dy > 0 ? -1 : 1; else mz = -sj; }
        else if (s.t === CYL) {
          const fx = ox - s.cx, fz = oz - s.cz, A = dx * dx + dz * dz, B = fx * dx + fz * dz, C = fx * fx + fz * fz - s.r * s.r;
          if (n === 1 && near > 0) { const px = fx + dx * near, pz = fz + dz * near; if (px * px + pz * pz <= s.r * s.r) { h = near; my = dy > 0 ? -1 : 1; } }
          if (h < 0) { if (A < 1e-9) continue; const D = B * B - A * C; if (D < 0) continue; const q = (-B - Math.sqrt(D)) / A; if (q < 0 || q > far + 1e-4) continue; const y = oy + dy * q; if (y < s.y0 || y > s.y1) continue; h = q; mx = (fx + dx * q) / s.r; mz = (fz + dz * q) / s.r; }
        } else { // march the thin sloped surface inside its bounds
          const a0 = Math.max(near, 0), steps = 10; let pv = null, pt = a0;
          for (let q = 0; q <= steps; q++) { const tt = a0 + ((far - a0) * q) / steps, y = oy + dy * tt - this.surfY(s, ox + dx * tt, oz + dz * tt); if (pv !== null && pv * y <= 0) { h = pt + ((tt - pt) * Math.abs(pv)) / (Math.abs(pv) + Math.abs(y) + 1e-9); break; } pv = y; pt = tt; }
          if (h < 0) continue; const up = dy < 0 ? 1 : -1; my = 0.78 * up; if (s.t === RAMP) { mx = -DIRS[s.dir][0] * 0.62 * up; mz = -DIRS[s.dir][1] * 0.62 * up; }
        }
        if (h >= best) continue;
        if (s.f & F_GLASS && pass) { pass.push(s.o, h); continue; }
        best = h; hs = s; nx = mx; ny = my; nz = mz;
      }
      if (tx < tz) { t = tx; tx += ax; i += si; } else { t = tz; tz += az; j += sj; }
    }
    if (!hs && terr) { const n = this.t.normal(ox + dx * best, oz + dz * best); nx = n.x; ny = n.y; nz = n.z; }
    out.d = best; out.s = hs; out.terrain = !hs && terr; out.hit = !!hs || terr; out.nx = nx; out.ny = ny; out.nz = nz; return out;
  }
  /** Clear line between two points (glass is transparent). */
  los(ax, ay, az, bx, by, bz) {
    const dx = bx - ax, dy = by - ay, dz = bz - az, d = Math.hypot(dx, dy, dz); if (d < 0.01) return true;
    return !this.ray(ax, ay, az, dx / d, dy / d, dz / d, d - 0.05, F_GLASS, null, this._los || (this._los = {})).hit;
  }
}
