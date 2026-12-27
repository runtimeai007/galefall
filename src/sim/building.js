// Player construction: grid placement, structural support, collapse, edits, build-up health.
import { BUILD, MATS, MAT_KEYS } from './config.js';
import { World, RAMP } from './world.js';
import { clamp } from '../core/util.js';

const C = BUILD.cell, H = BUILD.h, T = 0.11;
export class Building {
  constructor(m) { this.m = m; this.pieces = []; this.growing = []; this.count = new Map(); this.collapse = []; }
  /** Vertical grid phase: follow nearby structures so pieces connect; otherwise start from the ground. */
  phase(c, x, z) {
    let best = null, bd = 1e9; for (const s of this.m.world.near(x - 6, z - 6, x + 6, z + 6)) { const b = s.o && s.o.build; if (!b) continue; const d = Math.hypot((s.x0 + s.x1) / 2 - x, (s.z0 + s.z1) / 2 - z) + Math.abs(b.y - c.y) * 0.5; if (d < bd) { bd = d; best = b; } } return best ? best.y : null;
  }
  /** Where would this piece go? Returns a spec with validity. */
  plan(c, type, yaw = c.yaw, pitch = c.pitch) {
    const fx = -Math.sin(yaw), fz = -Math.cos(yaw), ax = Math.abs(fx) > Math.abs(fz), dir = ax ? (fx > 0 ? 0 : 2) : fz > 0 ? 1 : 3, W = this.m.world, g = c.ground && c.ground.t === RAMP && c.ground.o.build ? c.ground : null;
    const ph = this.phase(c, c.x, c.z); let lvl;
    if (g && c.grounded) lvl = g.dir === dir ? g.y1 : g.y0; else if (ph === null) lvl = Math.min(c.y, Math.max(c.y - 1.2, this.lowEdge(c, type, dir, ax))); else lvl = ph + Math.round((c.y - ph) / H) * H;
    const onUp = g && g.dir === dir; const s = { type, y: lvl, dir, axis: ax ? 1 : 0, mat: c.buildMat, ok: true, why: '' };
    if (type === 'wall') { const px = c.x + fx * (onUp ? 1.4 : 0.35), pz = c.z + fz * (onUp ? 1.4 : 0.35), i = Math.floor(px / C), j = Math.floor(pz / C); if (ax) { s.gx = fx > 0 ? i + 1 : i; s.gz = j; } else { s.gx = i; s.gz = fz > 0 ? j + 1 : j; } if (pitch > 0.62) s.y += H; }
    else { const reach = type === 'ramp' ? 2.5 : pitch < -0.95 || (type === 'roof' && pitch < 0.4) ? 0 : 2.4; s.gx = Math.floor((c.x + fx * reach) / C); s.gz = Math.floor((c.z + fz * reach) / C); if (type === 'floor' && pitch > 0.35) s.y += H; if (type === 'roof') s.y += pitch < -0.6 ? 0 : H; if (type === 'ramp' && pitch < -0.85) s.y -= H * 0; }
    s.key = this.key(s); const b = this.bounds(s), cx = (b[0] + b[3]) / 2, cz = (b[2] + b[5]) / 2, th = W.t.height(cx, cz); s.b = b; s.sup = this.support(s, b);
    if (this.find(s)) { s.ok = false; s.why = 'Occupied'; } else if (!s.sup.length && !s.gr) { s.ok = false; s.why = 'Needs support'; } else if (s.y - th > BUILD.maxLevels * H) { s.ok = false; s.why = 'Height limit reached'; } else if (th > s.y + (type === 'floor' ? 1 : 2.6)) { s.ok = false; s.why = 'Blocked by terrain'; } else if (Math.abs(cx) > 470 || Math.abs(cz) > 470) { s.ok = false; s.why = 'Out of bounds'; }
    if (s.ok && c.mats[s.mat] < BUILD.cost) { const alt = MAT_KEYS.find((k) => c.mats[k] >= BUILD.cost); if (alt) s.mat = alt; else { s.ok = false; s.why = 'Not enough materials'; } }
    if (s.ok && (this.count.get(c.id) || 0) >= BUILD.maxPieces) { s.ok = false; s.why = 'Piece limit reached'; }
    return s;
  }
  lowEdge(c, type, dir, ax) { const T2 = this.m.world.t, d = [[1, 0], [0, 1], [-1, 0], [0, -1]][dir]; return T2.height(c.x + d[0] * 2, c.z + d[1] * 2); }
  key(s) { return `${s.type[0]}${s.type === 'wall' ? s.axis : ''}:${s.gx}:${s.gz}`; }
  find(s) { for (const o of this.pieces) if (o.build.key === s.key && Math.abs(o.build.y - s.y) < H * 0.5) return o; return null; }
  bounds(s) { const x = s.gx * C, z = s.gz * C, y = s.y; if (s.type === 'wall') return s.axis ? [x - T, y, z, x + T, y + H, z + C] : [x, y, z - T, x + C, y + H, z + T]; if (s.type === 'floor') return [x, y - 0.2, z, x + C, y + 0.02, z + C]; if (s.type === 'ramp') return [x, y, z, x + C, y + H, z + C]; return [x, y, z, x + C, y + 2.1, z + C]; }
  support(s, b) {
    const W = this.m.world, t = W.t, e = 0.16, nb = []; s.gr = false; const tol = 0.95;
    for (const [u, v] of [[0, 0], [1, 0], [0, 1], [1, 1], [0.5, 0.5]]) if (t.height(b[0] + (b[3] - b[0]) * u, b[2] + (b[5] - b[2]) * v) >= b[1] - tol) { s.gr = true; break; } if (s.type === 'roof') s.gr = false;
    const seen = new Set(); for (const q of W.near(b[0] - e, b[2] - e, b[3] + e, b[5] + e)) { if (q.y1 < b[1] - 0.35 || q.y0 > b[4] + 0.35 || !q.o || !q.o.alive || seen.has(q.o)) continue; seen.add(q.o); if (q.o.build) nb.push(q.o); else if (q.o.kind !== 'glass' && q.o.kind !== 'tree') s.gr = true; } return nb;
  }
  solids(s) {
    const [x0, y0, z0, x1, y1, z1] = s.b, sk = s.type === 'wall' && s.gr ? 1.2 : 0;
    if (s.type === 'ramp') return [World.ramp(x0, y0, z0, x1, y1, z1, s.dir)]; if (s.type === 'roof') return [World.pyr(x0, y0, z0, x1, y1, z1)]; if (s.type === 'floor' || !s.variant) return [World.box(x0, y0 - sk, z0, x1, y1, z1)];
    const R = s.variant === 1 ? [[0, -sk, 1.1, H], [2.9, -sk, 4, H], [1.1, 2.4, 2.9, H]] : [[0, -sk, 4, 1], [0, 2.2, 4, H], [0, 1, 1.2, 2.2], [2.8, 1, 4, 2.2]]; return R.map(([a, b, c, d]) => (s.axis ? World.box(x0, y0 + b, z0 + a, x1, y0 + d, z0 + c) : World.box(x0 + a, y0 + b, z0, x0 + c, y0 + d, z1)));
  }
  place(c, type, yaw, pitch) {
    const s = this.plan(c, type, yaw, pitch), m = this.m; if (!s.ok) { if (s.why !== 'Occupied') m.emit('buildFail', { c, why: s.why }); return null; }
    c.mats[s.mat] -= BUILD.cost; c.stats.built++; const M = MATS[s.mat], o = m.world.add({ kind: 'build', mat: s.mat, hp: M.hp * M.start, maxHp: M.hp, solids: this.solids(s), vis: null, build: s });
    s.owner = c; s.variant = 0; s.t0 = m.time; s.nb = new Set(s.sup); for (const n of s.sup) n.build.nb.add(o); this.pieces.push(o); this.growing.push(o); this.count.set(c.id, (this.count.get(c.id) || 0) + 1);
    // Lift anyone standing where a floor or ramp appears
    for (const q of m.chars) { if (!q.alive || q.mode !== 'ground' || q.x < s.b[0] - 0.2 || q.x > s.b[3] + 0.2 || q.z < s.b[2] - 0.2 || q.z > s.b[5] + 0.2) continue; if (type === 'ramp' || type === 'floor') { const y = m.world.surfY(o.solids[0], q.x, q.z); if (q.y < y && y - q.y < 1.9 && m.world.free(q.x, y + 0.05, q.z, 0.25, 1.2)) { q.y = y + 0.02; q.grounded = true; } } }
    m.emit('build', { o, c }); return o;
  }
  /** Cycle a wall between solid, doorway and window. */
  editFor(c) {
    const m = this.m, d = m.combat.aimDir(c, {}), r = m.world.ray(c.x, c.eye, c.z, d.x, d.y, d.z, 5.5, 0, null, {}); let o = r.s && r.s.o; if (!o || !o.build) { o = null; let bd = 3.4; for (const q of this.pieces) { if (q.build.type !== 'wall' || q.build.owner !== c) continue; const b = q.build.b, dd = Math.hypot((b[0] + b[3]) / 2 - c.x - d.x * 1.5, (b[2] + b[5]) / 2 - c.z - d.z * 1.5, (b[1] + b[4]) / 2 - c.y - 1); if (dd < bd) { bd = dd; o = q; } } }
    if (!o || o.build.owner !== c || o.build.type !== 'wall') { m.emit('buildFail', { c, why: 'Aim at one of your walls to edit it' }); return; } for (const s of o.solids) m.world.unlink(s); o.build.variant = (o.build.variant + 1) % 3; o.solids = this.solids(o.build); for (const s of o.solids) { s.o = o; m.world.link(s); } m.emit('edit', { o, c });
  }
  remove(o, by) { if (!o.alive) return; const b = o.build; this.m.world.drop(o); const i = this.pieces.indexOf(o); if (i >= 0) this.pieces.splice(i, 1); this.count.set(b.owner.id, (this.count.get(b.owner.id) || 1) - 1); this.m.emit('unbuild', { o, by }); for (const n of b.nb) { n.build.nb.delete(o); this.check(n); } b.nb.clear(); }
  /** Flood fill to find ground contact; unsupported groups fall. */
  check(o) { if (!o.alive) return; const seen = new Set([o]), q = [o]; while (q.length) { const p = q.pop(); if (p.build.gr) return; for (const n of p.build.nb) if (n.alive && !seen.has(n)) { seen.add(n); q.push(n); } } let i = 0; for (const p of seen) if (!p.build.falling) { p.build.falling = true; this.collapse.push([this.m.time + 0.12 + 0.05 * i++, p]); } }
  update(dt) {
    for (let i = this.growing.length - 1; i >= 0; i--) { const o = this.growing[i], M = MATS[o.mat]; if (!o.alive) { this.growing.splice(i, 1); continue; } o.hp = Math.min(o.maxHp, o.hp + (M.hp * (1 - M.start) * dt) / M.time); if (this.m.time - o.build.t0 > M.time) this.growing.splice(i, 1); }
    for (let i = this.collapse.length - 1; i >= 0; i--) if (this.collapse[i][0] <= this.m.time) { const o = this.collapse[i][1]; this.collapse.splice(i, 1); if (o.alive) this.remove(o, null); }
  }
}
