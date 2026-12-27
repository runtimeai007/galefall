// Building kit. Emits destructible objects with collision solids plus render "parts"
// (plain data) that the view layer turns into merged meshes.
import { World, BOX, F_GLASS, F_NONAV } from './world.js';
import { RNG } from '../core/util.js';

// Texture-array layers shared with view/materials.js
export const L = { plain: 0, plaster: 1, brick: 2, siding: 3, concrete: 4, corrugated: 5, tiles: 6, glass: 7, boards: 8, ceramic: 9, rock: 10, bark: 11, asphalt: 12, panel: 13, fabric: 14, crate: 15 };
export const FH = 3.2; // storey height
const PX = 1, NX = 2, PY = 4, NY = 8, PZ = 16, NZ = 32, ALL = 63;
export const FACE = { PX, NX, PY, NY, PZ, NZ, ALL };

/** Axis aligned box part from min/max corners. */
export const pb = (x0, y0, z0, x1, y1, z1, l, c, o) => ({ k: 'b', x: (x0 + x1) / 2, y: (y0 + y1) / 2, z: (z0 + z1) / 2, sx: x1 - x0, sy: y1 - y0, sz: z1 - z0, l, c, ...o });
export const pc = (x, y0, z, r0, r1, h, l, c, o) => ({ k: 'c', x, y: y0 + h / 2, z, r0, r1, sy: h, n: 10, l, c, ...o });

export class Kit {
  constructor(world, seed = 7) { this.w = world; this.t = world.t; this.rng = new RNG(seed); this.buildings = []; this.loot = []; this.chests = []; this.ammo = []; this.lamps = []; this.animated = []; }
  /** Generic object. */
  obj(kind, mat, hp, solids, vis, extra) { return this.w.add({ kind, mat, hp, solids, vis, ...extra }); }
  prop(kind, mat, hp, x0, y0, z0, x1, y1, z1, vis, extra) { return this.obj(kind, mat, hp, [World.box(x0, y0, z0, x1, y1, z1)], vis, extra); }
  deco(vis) { return this.obj('deco', 'none', Infinity, [], vis); }

  /** One 4 m wall panel. axis 0 runs along x at z=az, axis 1 along z at x=ax. out = outward sign. */
  panel(axis, ax, az, y, out, type, st, o = {}) {
    const T = o.t ?? 0.15, H = o.h ?? FH, rng = this.rng, W = o.w ?? 4;
    const wb = (u0, v0, w0, u1, v1, w1) => { const a = Math.min(w0 * out, w1 * out), b = Math.max(w0 * out, w1 * out); return axis ? [ax + a, y + v0, az + u0, ax + b, y + v1, az + u1] : [ax + u0, y + v0, az + a, ax + u1, y + v1, az + b]; };
    const inner = axis ? (out > 0 ? NX : PX) : out > 0 ? NZ : PZ;
    let R, G = null, frame = null;
    if (type === 'window') { R = [[0, 0, W, 1], [0, 2.35, W, H], [0, 1, 1, 2.35], [3, 1, W, 2.35]]; G = [1, 1, 3, 2.35]; frame = G; }
    else if (type === 'door') { R = [[0, 0, 1, H], [3, 0, W, H], [1, 2.45, 3, H]]; frame = [1, 0, 3, 2.45]; }
    else if (type === 'shop') { R = [[0, 0, 0.35, H], [3.65, 0, W, H], [0.35, 2.75, 3.65, H], [0.35, 0, 3.65, 0.35]]; G = [0.35, 0.35, 3.65, 2.75]; frame = G; }
    else if (type === 'office') { R = [[0, 0, W, 0.7], [0, 2.75, W, H], [0, 0.7, 0.2, 2.75], [3.8, 0.7, W, 2.75]]; G = [0.2, 0.7, 3.8, 2.75]; }
    else if (type === 'garage') { R = [[0, 0, 0.25, H], [3.75, 0, W, H], [0.25, 2.9, 3.75, H]]; }
    else if (type === 'low') R = [[0, 0, W, 0.95]];
    else if (type === 'ruin') { R = []; let u = 0; while (u < W) { const v = Math.min(H, rng.r(0.6, 1.2) * H * (o.ruin ?? 0.8)); R.push([u, 0, u + 1, v]); u += 1; } }
    else R = [[0, 0, W, H]];
    const solids = [], vis = [], ic = st.inner ?? 0xe8dcc6;
    for (const r of R) {
      const b = wb(r[0], r[1], -T, r[2], r[3], T); solids.push(World.box(...b));
      vis.push(pb(...b, st.wall, st.color, { s: st.s }));
      if (!o.noInner) { const q = wb(r[0], r[1], -T - 0.012, r[2], r[3], -T); vis.push(pb(...q, st.innerL ?? L.plaster, ic, { m: inner, d: 1 })); }
    }
    if (frame && !o.noFrame) {
      const c = st.trim ?? 0xf3ead7, [u0, v0, u1, v1] = frame, e = T + 0.05;
      vis.push(pb(...wb(u0 - 0.12, v0 - (v0 ? 0.1 : 0), -e, u0, v1 + 0.1, e), L.plain, c, { d: 1 }), pb(...wb(u1, v0 - (v0 ? 0.1 : 0), -e, u1 + 0.12, v1 + 0.1, e), L.plain, c, { d: 1 }), pb(...wb(u0 - 0.12, v1, -e, u1 + 0.12, v1 + 0.13, e), L.plain, c, { d: 1 }));
      if (v0) vis.push(pb(...wb(u0 - 0.18, v0 - 0.1, -e, u1 + 0.18, v0, e + 0.08), L.plain, c, { d: 1 }));
      if (type === 'window') vis.push(pb(...wb(1.96, v0, -0.03, 2.04, v1, 0.03), L.plain, c, { d: 1 }));
    }
    const hp = st.hp ?? 180, ob = this.obj('wall', st.mat ?? 'timber', hp, solids, vis);
    if (G && !(o.broken && rng.chance(0.6))) { const g = wb(G[0], G[1], -0.03, G[2], G[3], 0.03); this.obj('glass', 'none', 1, [World.box(...g, F_GLASS)], [pb(...g, L.glass, st.glass ?? 0x8fc4d4, { m: axis ? PX | NX : PZ | NZ })]); }
    return ob;
  }
  slab(x0, z0, x1, z1, y, top, color, o = {}) {
    const b = [x0, y - 0.25, z0, x1, y, z1];
    return this.obj('floor', o.mat ?? 'timber', o.hp ?? 200, [World.box(...b)], [pb(...b, top, color, { s: o.s }), pb(x0, y - 0.262, z0, x1, y - 0.25, z1, L.plaster, 0xe6ded0, { m: NY, d: 1 })]);
  }
  /**
   * Enterable building. x,z: integer min corner; w,d: size in 4 m tiles; f: storeys.
   * st: style {wall, color, trim, inner, floor, floorC, roof: flat|gable|none|hip, roofC, ...}
   * doors: [['s', tile], ...] sides n(-z) s(+z) w(-x) e(+x).
   */
  building({ x, z, w, d, f = 1, st, doors, base, room = 'home', windows = 'window', density = 0.6, h = FH, broken = false, name, stairs = true, roofAccess = false, chest = 0.7 }) {
    const t = this.t, rng = this.rng, W = w * 4, D = d * 4; base = base ?? t.height(x + W / 2, z + D / 2) + 0.12;
    const b = { x0: x, z0: z, x1: x + W, z1: z + D, y: base, f, h, name, stairs: [], doors: [] }; this.buildings.push(b);
    const multi = stairs && (f > 1 || roofAccess) && d >= 3, fl = st.floor ?? L.boards, fc = st.floorC ?? 0xb98d5f;
    // Foundation
    this.obj('base', 'stone', Infinity, [World.box(x - 0.15, base - 3, z - 0.15, x + W + 0.15, base, z + D + 0.15, F_NONAV)], [pb(x - 0.18, base - 3, z - 0.18, x + W + 0.18, base - 0.012, z + D + 0.18, L.concrete, 0x9d9a90), pb(x + 0.1, base - 0.1, z + 0.1, x + W - 0.1, base, z + D - 0.1, fl, fc, { m: PY })]);
    const isDoor = (s, i) => doors.some((q) => q[0] === s && q[1] === i), rot = rng.i(0, 3);
    for (const [s, i] of doors) { const u = i * 4 + 2; b.doors.push(s === 'n' ? { x: x + u, z: z - 1.2 } : s === 's' ? { x: x + u, z: z + D + 1.2 } : s === 'w' ? { x: x - 1.2, z: z + u } : { x: x + W + 1.2, z: z + u }); }
    for (let k = 0; k < f; k++) {
      const y = base + k * h, hh = { h, broken };
      const type = (s, i) => {
        if (k === 0 && isDoor(s, i)) return st.door ?? 'door';
        if (st.ruin) return rng.chance(0.75) ? 'ruin' : 'void';
        if (multi && s === 'w' && i === 1) return 'solid';
        if (k === 0 && st.shop && !rng.chance(0.2)) return 'shop';
        if (windows === 'none') return 'solid';
        return windows === 'office' ? 'office' : (i + rot + k) % 3 === 0 && !(st.allWin) ? 'solid' : windows;
      };
      const S = { ...st, color: k === 0 && st.color0 ? st.color0 : st.color, wall: k === 0 && st.wall0 !== undefined ? st.wall0 : st.wall };
      for (let i = 0; i < w; i++) { let q = type('n', i); if (q !== 'void') this.panel(0, x + i * 4, z, y, -1, q, S, { ...hh, ruin: st.ruin }); q = type('s', i); if (q !== 'void') this.panel(0, x + i * 4, z + D, y, 1, q, S, { ...hh, ruin: st.ruin }); }
      for (let i = 0; i < d; i++) { let q = type('w', i); if (q !== 'void') this.panel(1, x, z + i * 4, y, -1, q, S, { ...hh, ruin: st.ruin }); q = type('e', i); if (q !== 'void') this.panel(1, x + W, z + i * 4, y, 1, q, S, { ...hh, ruin: st.ruin }); }
      if (st.post !== false) for (const [cx, cz] of [[x, z], [x + W, z], [x, z + D], [x + W, z + D]]) this.deco([pb(cx - 0.2, y, cz - 0.2, cx + 0.2, y + h, cz + 0.2, L.plain, st.trim ?? 0xf3ead7)]);
      if (st.band && k) this.deco([[x - 0.24, z - 0.24, x + W + 0.24, z], [x - 0.24, z + D, x + W + 0.24, z + D + 0.24], [x - 0.24, z, x, z + D], [x + W, z, x + W + 0.24, z + D]].map((b) => pb(b[0], y - 0.28, b[1], b[2], y + 0.06, b[3], L.concrete, st.band)));
      // Ceiling / next floor, with a stairwell in column 0, row 1
      const last = k === f - 1, up = y + h, need = multi && (!last || roofAccess);
      if (!(last && (st.roof === 'none' || st.openTop)) && !st.ruin) for (let i = 0; i < w; i++) for (let j = 0; j < d; j++) {
        const tx = x + i * 4, tz = z + j * 4, roofTop = last && st.roof === 'flat', lay = roofTop ? L.concrete : fl, col = roofTop ? st.roofC ?? 0x8d8a83 : fc, o = roofTop ? { mat: 'stone', hp: 260 } : {};
        if (need && i === 0 && j === 1) this.slab(tx + 2.1, tz, tx + 4, tz + 4, up, lay, col, o); else this.slab(tx, tz, tx + 4, tz + 4, up, lay, col, o);
      }
      if (need) {
        const c = st.stairC ?? 0x9c7248, steps = [], n = 8; for (let q = 0; q < n; q++) steps.push(pb(x + 0.2, y + (h * q) / n, z + 4 + (4 * q) / n, x + 2.05, y + (h * (q + 1)) / n, z + 4 + (4 * (q + 1)) / n, L.boards, c));
        steps.push(pb(x + 2.02, y + 0.9, z + 4, x + 2.1, y + 1, z + 4.1, L.plain, c));
        this.obj('stairs', 'timber', 260, [World.ramp(x + 0.15, y, z + 4, x + 2.08, up, z + 8, 1)], steps);
        b.stairs.push({ k, bot: { x: x + 1.1, y, z: z + 3.1 }, top: { x: x + 1.1, y: up, z: z + 8.9 }, side: { x: x + 3, z0: z + 8.9, z1: z + 3.1 } });
      }
      // Interior partition
      if (w >= 4 && room !== 'hall' && !st.ruin) { const px = x + 8, dr = rng.i(0, d - 1); for (let j = 0; j < d; j++) this.panel(1, px, z + j * 4, y, 1, j === dr || rng.chance(0.25) ? 'door' : 'solid', { ...st, wall: L.plaster, color: st.inner ?? 0xe8dcc6, hp: 90 }, { t: 0.1, h, noInner: true }); }
      // Contents
      for (let i = 0; i < w; i++) for (let j = 0; j < d; j++) {
        if (multi && i === 0 && j < 3) continue;
        const cx = x + i * 4 + 2, cz = z + j * 4 + 2, edge = [j === 0 && !(k === 0 && isDoor('n', i)) && 'n', j === d - 1 && !(k === 0 && isDoor('s', i)) && 's', i === 0 && !(k === 0 && isDoor('w', j)) && 'w', i === w - 1 && !(k === 0 && isDoor('e', j)) && 'e'].filter(Boolean);
        const nearDoor = k === 0 && ((j === 0 && isDoor('n', i)) || (j === d - 1 && isDoor('s', i)) || (i === 0 && isDoor('w', j)) || (i === w - 1 && isDoor('e', j)));
        const mustStay = w >= 4 && room !== 'hall' && (i === 1 || i === 2);
        if (!nearDoor && edge.length && rng.chance(density)) this.furnish(cx, cz, y, rng.pick(edge), room);
        else if (room === 'hall' && !nearDoor && !edge.length && rng.chance(density * 0.6)) this.stack(cx + rng.r(-0.6, 0.6), y, cz + rng.r(-0.6, 0.6));
        if (rng.chance(mustStay ? 0.2 : 0.3)) this.loot.push({ x: cx + rng.r(-0.7, 0.7), y: y + 0.05, z: cz + rng.r(-0.7, 0.7), up: k, b });
        if (edge.length && !nearDoor && rng.chance(chest * 0.16 * (k ? 1.5 : 1))) this.wallSpot(cx, cz, y, rng.pick(edge), 'chest', k, b);
        else if (edge.length && !nearDoor && rng.chance(0.05)) this.wallSpot(cx, cz, y, rng.pick(edge), 'ammo', k, b);
      }
    }
    this.roof(x, z, w, d, base + f * h, st, b);
    return b;
  }
  wallSpot(cx, cz, y, side, what, up, b) {
    const o = 1.2, p = { x: cx + (side === 'e' ? o : side === 'w' ? -o : 0), y, z: cz + (side === 's' ? o : side === 'n' ? -o : 0), side, up, b };
    if (this.w.free(p.x, p.y, p.z, 0.5, 1)) (what === 'chest' ? this.chests : this.ammo).push(p);
  }
  roof(x, z, w, d, y, st, b) {
    const W = w * 4, D = d * 4, c = st.roofC ?? 0xb4583f, lay = st.roofL ?? L.tiles;
    if (st.roof === 'flat') {
      const p = { ...st, color: st.parapet ?? st.color, hp: 140 };
      for (let i = 0; i < w; i++) { this.panel(0, x + i * 4, z, y, -1, 'low', p, { noInner: true, noFrame: true }); this.panel(0, x + i * 4, z + D, y, 1, 'low', p, { noInner: true, noFrame: true }); }
      for (let i = 0; i < d; i++) { this.panel(1, x, z + i * 4, y, -1, 'low', p, { noInner: true, noFrame: true }); this.panel(1, x + W, z + i * 4, y, 1, 'low', p, { noInner: true, noFrame: true }); }
      if (this.rng.chance(0.7)) { const ax = x + W - 3.5, az = z + 2; this.prop('ac', 'alloy', 120, ax, y, az, ax + 1.8, y + 1.2, az + 1.4, [pb(ax, y, az, ax + 1.8, y + 1.2, az + 1.4, L.panel, 0xb9c0c0), pc(ax + 0.9, y + 1.2, az + 0.7, 0.5, 0.5, 0.12, L.corrugated, 0x5c6468)]); }
      if (this.rng.chance(0.4)) this.loot.push({ x: x + W / 2, y: y + 0.05, z: z + D / 2, up: 9, b });
    } else if (st.roof === 'gable') {
      const alongX = W >= D, n = alongX ? w : d, half = (alongX ? D : W) / 2, rise = half * (st.pitch ?? 0.62), e = 0.55; // ridge follows the longer side
      for (let i = 0; i < n; i++) for (const s of [0, 1]) {
        const a0 = (alongX ? x : z) + i * 4 - (i === 0 ? e : 0), a1 = (alongX ? x : z) + i * 4 + 4 + (i === n - 1 ? e : 0), c0 = alongX ? z : x, r0 = s ? c0 + half : c0 - e, r1 = s ? c0 + half * 2 + e : c0 + half, low = y - (e / half) * rise;
        const q = alongX ? [a0, low, r0, a1, y + rise, r1] : [r0, low, a0, r1, y + rise, a1], dir = alongX ? (s ? 3 : 1) : s ? 2 : 0;
        this.obj('roof', st.roofMat ?? 'timber', 160, [World.ramp(...q, dir, F_NONAV)], [{ k: 'r', x0: q[0], y0: q[1], z0: q[2], x1: q[3], y1: q[4], z1: q[5], dir, l: lay, c, th: 0.2 }]);
      }
      for (const s of [0, 1]) { // gable ends
        const g = alongX ? { k: 'w', x: x + (s ? W : 0), y: y + rise / 2, z: z + D / 2, sx: D, sy: rise, sz: 0.24, ry: Math.PI / 2 } : { k: 'w', x: x + W / 2, y: y + rise / 2, z: z + (s ? D : 0), sx: W, sy: rise, sz: 0.24 };
        const q = alongX ? [x + (s ? W : 0) - 0.12, y, z + half * 0.5, x + (s ? W : 0) + 0.12, y + rise * 0.5, z + half * 1.5] : [x + half * 0.5, y, z + (s ? D : 0) - 0.12, x + half * 1.5, y + rise * 0.5, z + (s ? D : 0) + 0.12];
        this.obj('wall', 'timber', 140, [World.box(...q, F_NONAV)], [{ ...g, l: st.wall, c: st.color }]);
      }
      if (st.chimney) { const cx = x + W * 0.75, cz = z + D * 0.3; this.obj('chimney', 'stone', 200, [World.box(cx - 0.4, y, cz - 0.4, cx + 0.4, y + rise + 0.9, cz + 0.4, F_NONAV)], [pb(cx - 0.4, y, cz - 0.4, cx + 0.4, y + rise + 0.9, cz + 0.4, L.brick, 0xa5563f), pb(cx - 0.5, y + rise + 0.9, cz - 0.5, cx + 0.5, y + rise + 1.05, cz + 0.5, L.concrete, 0x8b8880)]); }
      if (st.attic !== false && rise > 2.1 && this.rng.chance(0.55)) this.chests.push({ x: x + W / 2, y, z: z + D / 2, side: 'n', up: 9, b, hidden: true });
    } else if (st.roof === 'hip') {
      this.obj('roof', 'timber', 320, [World.pyr(x - 0.5, y, z - 0.5, x + W + 0.5, y + Math.min(W, D) * 0.4, z + D + 0.5, F_NONAV)], [{ k: 'p', x: x + W / 2, y, z: z + D / 2, sx: W + 1, sy: Math.min(W, D) * 0.4, sz: D + 1, l: lay, c }]);
    }
  }
  // ---- furniture -------------------------------------------------------
  /** Place an item against a wall. (u along the wall, w depth from it) */
  against(cx, cz, side, wd, dp) {
    const e = 1.78; // distance tile centre -> inner wall face
    if (side === 'n') return [cx - wd / 2, cz - e, cx + wd / 2, cz - e + dp]; if (side === 's') return [cx - wd / 2, cz + e - dp, cx + wd / 2, cz + e];
    if (side === 'w') return [cx - e, cz - wd / 2, cx - e + dp, cz + wd / 2]; return [cx + e - dp, cz - wd / 2, cx + e, cz + wd / 2];
  }
  furnish(cx, cz, y, side, room) {
    const r = this.rng, D = { d: 1 };
    const pick = { home: ['bed', 'sofa', 'shelf', 'table', 'kitchen', 'dresser'], shop: ['shelfs', 'shelfs', 'counter', 'stack'], office: ['desk', 'desk', 'cabinet', 'sofa', 'shelf'], hall: ['stack', 'stack', 'rack', 'barrels', 'machine'], ruin: ['stack', 'rubble'], lab: ['server', 'desk', 'server', 'cabinet'] }[room] || ['stack'];
    const k = r.pick(pick), col = r.pick([0xc65f46, 0x3f7f86, 0xd9a441, 0x6d8f5a, 0x8b5a7a]);
    const box = (kind, mat, hp, wd, dp, h, vis) => { const [a, b, c, d] = this.against(cx, cz, side, wd, dp); return this.prop(kind, mat, hp, a, y, b, c, y + h, d, vis(a, b, c, d)); };
    switch (k) {
      case 'bed': box(k, 'timber', 70, side === 'n' || side === 's' ? 1.7 : 1.7, 2.3, 0.6, (a, b, c, d) => [pb(a, y, b, c, y + 0.35, d, L.boards, 0x8a6240, D), pb(a + 0.06, y + 0.35, b + 0.06, c - 0.06, y + 0.6, d - 0.06, L.fabric, col, D), pb(...(side === 'n' ? [a + 0.2, y + 0.6, b + 0.12, c - 0.2, y + 0.74, b + 0.6] : side === 's' ? [a + 0.2, y + 0.6, d - 0.6, c - 0.2, y + 0.74, d - 0.12] : side === 'w' ? [a + 0.12, y + 0.6, b + 0.2, a + 0.6, y + 0.74, d - 0.2] : [c - 0.6, y + 0.6, b + 0.2, c - 0.12, y + 0.74, d - 0.2]), L.fabric, 0xf4efe4, D)]); break;
      case 'sofa': box(k, 'timber', 60, 2.4, 0.95, 0.75, (a, b, c, d) => { const bk = side === 'n' ? [a, y, b, c, y + 0.85, b + 0.28] : side === 's' ? [a, y, d - 0.28, c, y + 0.85, d] : side === 'w' ? [a, y, b, a + 0.28, y + 0.85, d] : [c - 0.28, y, b, c, y + 0.85, d]; return [pb(a, y + 0.08, b, c, y + 0.42, d, L.fabric, col, D), pb(...bk, L.fabric, col, D)]; }); break;
      case 'shelf': case 'shelfs': box(k, 'timber', 60, 2.2, 0.45, 2, (a, b, c, d) => { const v = [pb(a, y, b, a + 0.06, y + 2, d, L.boards, 0x7c5636, D), pb(c - 0.06, y, b, c, y + 2, d, L.boards, 0x7c5636, D)]; for (let q = 0; q < 4; q++) { v.push(pb(a, y + 0.1 + q * 0.62, b, c, y + 0.15 + q * 0.62, d, L.boards, 0x8f6540, D)); for (let g = 0; g < 3; g++) { const lx = c - a > d - b, u = r.r(0.08, 0.62), s = r.r(0.16, 0.34); const ga = lx ? a + (g + u * 0.6) * ((c - a) / 3) : a + 0.06, gb = lx ? b + 0.05 : b + (g + u * 0.6) * ((d - b) / 3); if (q < 3) v.push(pb(ga, y + 0.15 + q * 0.62, gb, lx ? ga + s : c - 0.06, y + 0.15 + q * 0.62 + r.r(0.18, 0.42), lx ? d - 0.06 : gb + s, L.plain, r.pick([0xc65f46, 0x3f7f86, 0xd9a441, 0xefe6d2, 0x6d8f5a]), D)); } } return v; }); break;
      case 'table': { const tx = cx, tz = cz; this.prop(k, 'timber', 40, tx - 0.8, y, tz - 0.55, tx + 0.8, y + 0.8, tz + 0.55, [pb(tx - 0.8, y + 0.72, tz - 0.55, tx + 0.8, y + 0.8, tz + 0.55, L.boards, 0xa8794c, D), ...[[-0.7, -0.45], [0.62, -0.45], [-0.7, 0.37], [0.62, 0.37]].map(([a, b]) => pb(tx + a, y, tz + b, tx + a + 0.08, y + 0.72, tz + b + 0.08, L.plain, 0x7c5636, D)), pc(tx + 0.1, y + 0.8, tz, 0.12, 0.09, 0.25, L.plain, col, D)]); break; }
      case 'kitchen': case 'counter': box(k, 'timber', 90, 3, 0.7, 0.95, (a, b, c, d) => [pb(a, y, b, c, y + 0.88, d, L.panel, k === 'counter' ? 0x3f7f86 : 0xdcd3c0, D), pb(a - 0.03, y + 0.88, b - 0.02, c + 0.03, y + 0.95, d + 0.02, L.ceramic, 0x5c554d, D)]); break;
      case 'dresser': case 'cabinet': box(k, k === 'cabinet' ? 'alloy' : 'timber', 60, 1.2, 0.55, 1.25, (a, b, c, d) => [pb(a, y, b, c, y + 1.25, d, k === 'cabinet' ? L.panel : L.boards, k === 'cabinet' ? 0x93a1a4 : 0x9a6d45, D)]); break;
      case 'desk': box(k, 'timber', 60, 1.9, 0.85, 0.78, (a, b, c, d) => { const mx = (a + c) / 2, mz = (b + d) / 2; return [pb(a, y + 0.7, b, c, y + 0.78, d, L.boards, 0xc49a6a, D), pb(a, y, b, a + (c - a > d - b ? 0.4 : c - a), y + 0.7, c - a > d - b ? d : b + 0.4, L.panel, 0x8c9698, D), pb(mx - 0.28, y + 0.86, mz - 0.28, mx + 0.28, y + 1.26, mz + 0.28, L.plain, 0x23292c, { d: 1, ...(c - a > d - b ? { sz: 0.06 } : { sx: 0.06 }) })]; }); break;
      case 'server': box(k, 'alloy', 110, 1.8, 0.8, 2.1, (a, b, c, d) => [pb(a, y, b, c, y + 2.1, d, L.panel, 0x34454c, D), ...[0.4, 0.8, 1.2, 1.6].map((q) => pb(a - 0.01, y + q, b - 0.01, c + 0.01, y + q + 0.05, d + 0.01, L.plain, 0x67e0c8, { d: 1, e: 1 }))]); break;
      case 'rack': box(k, 'alloy', 120, 3, 1, 2.6, (a, b, c, d) => { const v = []; for (const q of [0.1, 1, 1.9]) { v.push(pb(a, y + q, b, c, y + q + 0.08, d, L.panel, 0xd9822f, D)); const lx = c - a > d - b; for (let g = 0; g < 3; g++) if (r.chance(0.7)) { const o = g * 1 + 0.12; v.push(pb(lx ? a + o : a + 0.1, y + q + 0.08, lx ? b + 0.1 : b + o, lx ? a + o + 0.7 : c - 0.1, y + q + 0.08 + r.r(0.4, 0.7), lx ? d - 0.1 : b + o + 0.7, L.crate, r.pick([0xb98d5f, 0xa9774a, 0x8aa0a0]), D)); } } return v; }); break;
      case 'machine': box(k, 'alloy', 200, 2.4, 1.5, 1.7, (a, b, c, d) => [pb(a, y, b, c, y + 1.1, d, L.panel, 0x4f8a86), pb(a + 0.3, y + 1.1, b + 0.2, c - 0.5, y + 1.7, d - 0.2, L.panel, 0xd9a441), pc((a + c) / 2, y + 1.1, (b + d) / 2, 0.22, 0.22, 0.9, L.corrugated, 0x8c9698)]); break;
      case 'barrels': for (let q = 0; q < 3; q++) this.barrel(cx + r.r(-1.2, 1.2), y, cz + r.r(-1.2, 1.2)); break;
      case 'rubble': this.rubble(cx, y, cz); break;
      default: this.stack(cx, y, cz, side);
    }
  }
  crate(x, y, z, s, c = 0xb98d5f, mat = 'timber') { return this.prop('crate', mat, 60, x - s / 2, y, z - s / 2, x + s / 2, y + s, z + s / 2, [pb(x - s / 2, y, z - s / 2, x + s / 2, y + s, z + s / 2, mat === 'alloy' ? L.panel : L.crate, c, { s: 1 / s, fit: 1 })]); }
  stack(x, y, z) { const r = this.rng, s = r.r(1, 1.35), c = r.pick([0xb98d5f, 0xa9774a, 0x7f9a8b, 0xc9a26b]); this.crate(x, y, z, s, c); if (r.chance(0.45)) this.crate(x + r.r(-0.15, 0.15), y + s, z + r.r(-0.15, 0.15), s * 0.75, c); if (r.chance(0.5)) this.crate(x + s * 0.9, y, z + r.r(-0.3, 0.3), s * 0.7, r.pick([0xb98d5f, 0x7f9a8b])); }
  barrel(x, y, z, c, explosive) { c = c ?? this.rng.pick([0x3f7f86, 0xd9822f, 0x9aa4a4]); return this.obj('barrel', 'alloy', explosive ? 25 : 60, [World.cyl(x, z, 0.36, y, y + 1)], [pc(x, y, z, 0.36, 0.36, 1, L.panel, explosive ? 0xd43d2a : c, { n: 12 }), pc(x, y + 0.3, z, 0.375, 0.375, 0.05, L.plain, 0x4b4f50, { n: 12 }), pc(x, y + 0.66, z, 0.375, 0.375, 0.05, L.plain, 0x4b4f50, { n: 12 }), ...(explosive ? [pc(x, y + 0.4, z, 0.372, 0.372, 0.2, L.plain, 0xf2d16b, { n: 12 })] : [])], { explosive }); }
  rubble(x, y, z) { const r = this.rng; for (let i = 0; i < 3; i++) this.rock(x + r.r(-1.2, 1.2), z + r.r(-1.2, 1.2), r.r(0.3, 0.7), 0xa59c8a, y); }
  rock(x, z, s, c = 0x8f8c83, y) { y = y ?? this.t.height(x, z) - s * 0.25; const r = this.rng, sy = s * r.r(0.75, 1.15); return this.obj('rock', 'stone', 60 + s * 90, [World.cyl(x, z, s * 0.86, y - 1, y + sy * 1.15, s < 0.55 ? F_NONAV : 0)], [{ k: 's', x, y: y + sy * 0.4, z, sx: s, sy, sz: s * r.r(0.85, 1.1), ry: r.r(0, 6), seed: r.i(0, 999), l: L.rock, c }]); }
  // ---- street furniture --------------------------------------------------
  gy(x, z) { return this.t.height(x, z); }
  car(x, z, ax, c, type = 'car') {
    const r = this.rng, y = this.gy(x, z), lx = ax ? 1.95 : 4.3, lz = ax ? 4.3 : 1.95; c = c ?? r.pick([0xd1543d, 0x3f8f98, 0xe0b04a, 0xefe6d2, 0x5d7f57, 0x46505a, 0xb7c1c1]);
    const P = (u0, v0, w0, u1, v1, w1, l, col, o) => (ax ? pb(x + w0, y + v0, z + u0, x + w1, y + v1, z + u1, l, col, o) : pb(x + u0, y + v0, z + w0, x + u1, y + v1, z + w1, l, col, o));
    const wheel = (u, w) => ({ k: 'c', x: ax ? x + w : x + u, y: y + 0.36, z: ax ? z + u : z + w, r0: 0.37, r1: 0.37, sy: 0.24, n: 12, l: L.plain, c: 0x23262a, ...(ax ? { rz: Math.PI / 2 } : { rx: Math.PI / 2 }) });
    const v = [wheel(-1.35, -0.86), wheel(1.35, -0.86), wheel(-1.35, 0.86), wheel(1.35, 0.86)];
    let H = 1.5;
    if (type === 'van') { H = 2.3; v.push(P(-2.15, 0.35, -0.95, 1.5, 2.25, 0.95, L.panel, c), P(1.5, 0.35, -0.93, 2.15, 1.25, 0.93, L.panel, c), P(1.25, 1.3, -0.96, 1.6, 2.05, 0.96, L.glass, 0x2c3a40), P(-2.2, 0.3, -0.97, 2.2, 0.5, 0.97, L.plain, 0x3a3f42)); }
    else if (type === 'pickup') { H = 1.7; v.push(P(-2.15, 0.4, -0.95, 2.15, 0.95, 0.95, L.panel, c), P(-0.2, 0.95, -0.85, 1.1, 1.65, 0.85, L.glass, 0x2c3a40), P(-0.3, 1.62, -0.88, 1.05, 1.74, 0.88, L.panel, c), P(-2.15, 0.95, -0.95, -0.3, 1.2, -0.85, L.panel, c), P(-2.15, 0.95, 0.85, -0.3, 1.2, 0.95, L.panel, c), P(-2.15, 0.95, -0.9, -2.05, 1.2, 0.9, L.panel, c)); }
    else v.push(P(-2.1, 0.36, -0.94, 2.1, 0.9, 0.94, L.panel, c), P(-1.3, 0.9, -0.82, 0.95, 1.42, 0.82, L.glass, 0x2c3a40), P(-1.15, 1.4, -0.84, 0.7, 1.5, 0.84, L.panel, c), P(-2.16, 0.3, -0.9, 2.16, 0.48, 0.9, L.plain, 0x3a3f42));
    v.push(P(2.1, 0.62, -0.8, 2.17, 0.8, -0.45, L.plain, 0xfff1c4, { e: 1 }), P(2.1, 0.62, 0.45, 2.17, 0.8, 0.8, L.plain, 0xfff1c4, { e: 1 }), P(-2.17, 0.62, -0.8, -2.1, 0.78, -0.45, L.plain, 0xd23b2c), P(-2.17, 0.62, 0.45, -2.1, 0.78, 0.8, L.plain, 0xd23b2c));
    return this.prop('car', 'alloy', 260, x - lx / 2, y, z - lz / 2, x + lx / 2, y + H, z + lz / 2, v);
  }
  lamp(x, z, side = 1) { const y = this.gy(x, z); this.lamps.push({ x: x + side * 1.1, y: y + 5, z }); return this.obj('lamp', 'alloy', 90, [World.cyl(x, z, 0.14, y, y + 5.2, F_NONAV)], [pc(x, y, z, 0.12, 0.07, 5.2, L.plain, 0x39464b, { n: 6 }), pc(x, y, z, 0.24, 0.16, 0.5, L.plain, 0x39464b, { n: 6 }), pb(x + Math.min(0, side * 1.4), y + 5.1, z - 0.06, x + Math.max(0, side * 1.4), y + 5.2, z + 0.06, L.plain, 0x39464b), pb(x + side * 1.1 - 0.35, y + 5, z - 0.16, x + side * 1.1 + 0.35, y + 5.1, z + 0.16, L.plain, 0xffe2a6, { e: 2 })]); }
  bench(x, z, ax, y) { y = y ?? this.gy(x, z); const a = ax ? 0.3 : 0.9, b = ax ? 0.9 : 0.3; return this.prop('bench', 'timber', 40, x - a, y, z - b, x + a, y + 0.5, z + b, [pb(x - a, y + 0.42, z - b, x + a, y + 0.5, z + b, L.boards, 0xb5834f), pb(x - a * 0.8, y, z - b * 0.8, x + a * 0.8, y + 0.42, z + b * 0.8, L.plain, 0x4a5256), ax ? pb(x - a - 0.05, y + 0.5, z - b, x - a + 0.05, y + 0.95, z + b, L.boards, 0xb5834f) : pb(x - a, y + 0.5, z - b - 0.05, x + a, y + 0.95, z - b + 0.05, L.boards, 0xb5834f)]); }
  /** Straight fence between axis aligned points in 4 m destructible sections. */
  fence(x0, z0, x1, z1, type = 'wood', gap = -1) {
    const ax = Math.abs(z1 - z0) > Math.abs(x1 - x0), len = ax ? z1 - z0 : x1 - x0, n = Math.max(1, Math.round(Math.abs(len) / 4)), st = len / n;
    for (let i = 0; i < n; i++) {
      if (i === gap) continue; const a = (ax ? z0 : x0) + st * i, b = a + st, lo = Math.min(a, b), hi = Math.max(a, b), mx = ax ? x0 : (lo + hi) / 2, mz = ax ? (lo + hi) / 2 : z0, ya = this.gy(ax ? x0 : lo, ax ? lo : z0), yb = this.gy(ax ? x0 : hi, ax ? hi : z0), y = Math.min(ya, yb), top = Math.max(ya, yb), v = [], H = type === 'chain' ? 2.4 : type === 'stone' ? 1.1 : 1.15;
      const P = (u0, v0, w0, u1, v1, w1, l, c, o) => (ax ? pb(x0 + w0, v0, lo + u0, x0 + w1, v1, lo + u1, l, c, o) : pb(lo + u0, v0, z0 + w0, lo + u1, v1, z0 + w1, l, c, o)), LN = hi - lo;
      if (type === 'wood') { for (let q = 0; q < 2; q++) v.push(P(0, y + 0.35 + q * 0.45, -0.04, LN, y + 0.5 + q * 0.45 + (top - y), 0.04, L.boards, 0xa88458)); for (const u of [0, LN / 2]) v.push(P(u - 0.07, y - 0.4, -0.08, u + 0.07, top + 1.15, 0.08, L.boards, 0x8b6a45)); }
      else if (type === 'white') { for (let u = 0.1; u < LN; u += 0.4) v.push(P(u, y, -0.03, u + 0.22, top + 0.95, 0.03, L.plain, 0xf3ead7)); v.push(P(0, y + 0.4, -0.05, LN, y + 0.52 + (top - y), 0.05, L.plain, 0xe2d8c2)); }
      else if (type === 'stone') v.push(P(0, y - 0.5, -0.25, LN, top + 1.1, 0.25, L.rock, 0xa39d8f));
      else { v.push(P(-0.05, y - 0.3, -0.05, 0.05, top + 2.4, 0.05, L.plain, 0x6b7679)); for (const q of [0.1, 0.85, 1.6, 2.35]) v.push(P(0, y + q, -0.02, LN, y + q + 0.05 + (top - y), 0.02, L.plain, 0x8c9799)); for (let u = 0.5; u < LN; u += 0.5) v.push(P(u, y, -0.015, u + 0.03, top + 2.4, 0.015, L.plain, 0x8c9799)); }
      const s = P(0, 0, -0.12, LN, 1, 0.12); this.obj('fence', type === 'chain' ? 'alloy' : type === 'stone' ? 'stone' : 'timber', type === 'stone' ? 140 : 45, [World.box(s.x - s.sx / 2, y - 0.3, s.z - s.sz / 2, s.x + s.sx / 2, top + H, s.z + s.sz / 2)], v);
    }
  }
  container(x, z, ax, lvl, c, y0, open = false) {
    const y = (y0 ?? this.gy(x, z)) + lvl * 2.6, hx = ax ? 1.22 : 3.05, hz = ax ? 3.05 : 1.22, v = [], T = 0.08, B = (a, b, d, e, f, g) => [x + a, y + b, z + d, x + e, y + f, z + g];
    if (!open) return this.prop('container', 'alloy', 420, x - hx, y, z - hz, x + hx, y + 2.6, z + hz, [pb(...B(-hx, 0, -hz, hx, 2.6, hz), L.corrugated, c), pb(...B(-hx - 0.02, 0, -hz - 0.02, hx + 0.02, 0.14, hz + 0.02), L.plain, 0x3a4347), pb(...B(-hx - 0.02, 2.46, -hz - 0.02, hx + 0.02, 2.62, hz + 0.02), L.plain, c)]);
    const w = ax ? [[-hx, 0, -hz, -hx + T, 2.6, hz], [hx - T, 0, -hz, hx, 2.6, hz], [-hx, 0, -hz, hx, 2.6, -hz + T]] : [[-hx, 0, -hz, hx, 2.6, -hz + T], [-hx, 0, hz - T, hx, 2.6, hz], [-hx, 0, -hz, -hx + T, 2.6, hz]];
    w.push([-hx, 2.5, -hz, hx, 2.6, hz]); for (const q of w) v.push(pb(...B(...q), L.corrugated, c)); v.push(pb(...B(-hx, 0, -hz, hx, 0.06, hz), L.boards, 0x8a6a48));
    this.obj('container', 'alloy', 420, w.map((q) => World.box(...B(...q))), v); this.loot.push({ x, y: y + 0.1, z, up: 0 }); if (this.rng.chance(0.4)) this.chests.push({ x: x - (ax ? 0 : 2), y: y + 0.06, z: z - (ax ? 2 : 0), side: ax ? 'n' : 'w', up: 0 });
  }
  /** Vertical tank / silo / stack. */
  tank(x, z, r, h, c, o = {}) { const y = this.gy(x, z), v = [pc(x, y - 1, z, r, r, h + 1, o.l ?? L.panel, c, { n: 18 }), pc(x, y + h, z, r, r * (o.top ?? 0.3), o.cap ?? r * 0.35, L.panel, o.capC ?? c, { n: 18 })]; for (let q = 1; q < h; q += o.ring ?? 2.6) v.push(pc(x, y + q, z, r + 0.05, r + 0.05, 0.12, L.plain, o.ringC ?? 0x5c6a6e, { n: 18 })); return this.obj('tank', 'alloy', 600, [World.cyl(x, z, r, y - 1, y + h)], v); }
  sign(x, z, ax, text, c = 0x2f6f78) { const y = this.gy(x, z), hx = ax ? 0.08 : 2.2, hz = ax ? 2.2 : 0.08; return this.obj('sign', 'timber', 60, [World.box(x - hx, y, z - hz, x + hx, y + 3, z + hz, F_NONAV)], [pb(x - hx, y + 1.5, z - hz, x + hx, y + 3, z + hz, L.boards, c), pb(x - (ax ? 0.1 : 1.8), y - 0.5, z - (ax ? 1.8 : 0.1), x + (ax ? 0.1 : -1.6), y + 3.1, z + (ax ? -1.6 : 0.1), L.plain, 0x6d4f33), pb(x + (ax ? -0.1 : 1.6), y - 0.5, z + (ax ? 1.6 : -0.1), x + (ax ? 0.1 : 1.8), y + 3.1, z + (ax ? 1.8 : 0.1), L.plain, 0x6d4f33)], { text, face: ax }); }
}
