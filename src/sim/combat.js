// Weapons, projectiles, melee, explosions and damage resolution.
import { WEAPONS, RARITY, TOOL, ITEMS, MATS, BUILD } from './config.js';
import { clamp, dirFrom, lerp } from '../core/util.js';

const D = {}, H = {}, e_obj = new Map();
export class Combat {
  constructor(m) { this.m = m; this.proj = []; }
  /** Aim direction from the shooter's eye: explicit aim point if given, else view angles. */
  aimDir(c, o = {}) { const a = c.cmd.aim; if (a) { const x = a.x - c.x, y = a.y - c.eye, z = a.z - c.z, l = Math.hypot(x, y, z); if (l > 1.2) { o.x = x / l; o.y = y / l; o.z = z / l; return o; } } return dirFrom(c.yaw, c.pitch, o); }
  /** Nearest character hit by a ray. */
  rayChars(ox, oy, oz, d, max, skip) {
    let best = null, bd = max, head = false;
    for (const c of this.m.chars) {
      if (!c.alive || c === skip || c.mode === 'ship') continue; const rx = c.x - ox, rz = c.z - oz, hh = c.h, ry = c.y + hh * 0.5 - oy, t = rx * d.x + ry * d.y + rz * d.z; if (t < -1 || t > bd + 1.5) continue;
      const px = rx - d.x * t, py = ry - d.y * t, pz = rz - d.z * t; if (px * px + py * py + pz * pz > 1.7) continue;
      // Head sphere
      const hy = c.y + hh - 0.2, hx = c.x - Math.sin(c.yaw) * 0.05, hz = c.z - Math.cos(c.yaw) * 0.05, a = hx - ox, b = hy - oy, e = hz - oz, th = a * d.x + b * d.y + e * d.z, q = a * a + b * b + e * e - th * th;
      if (q < 0.0576 && th > 0) { const t0 = th - Math.sqrt(0.0576 - q); if (t0 < bd && t0 > 0) { bd = t0; best = c; head = true; continue; } }
      // Body cylinder
      const A = d.x * d.x + d.z * d.z; if (A < 1e-6) { if (Math.hypot(rx, rz) < 0.36 && t > 0 && t < bd) { bd = t; best = c; head = false; } continue; }
      const B = -(rx * d.x + rz * d.z), C = rx * rx + rz * rz - 0.36 * 0.36, disc = B * B - A * C; if (disc < 0) continue; const t1 = (-B - Math.sqrt(disc)) / A; if (t1 < 0 || t1 >= bd) continue; const y = oy + d.y * t1; if (y < c.y || y > c.y + hh - 0.3) continue; bd = t1; best = c; head = false;
    }
    return best ? { c: best, d: bd, head } : null;
  }
  shoot(c, h, w) {
    const m = this.m, rng = m.rng; h.mag--; c.stats.shots++; const base = this.aimDir(c, {}), oy = c.eye, sp = (c.spread * Math.PI) / 180, mul = RARITY[h.rar].mul, tr = []; m.noise(c.x, c.z, w.cat === 'Pistol' ? 80 : 125, c, 1);
    if (w.projectile || w.speed) {
      const d = this.jitter(base, sp * 0.5, rng, {}); this.proj.push({ kind: w.projectile || 'bullet', x: c.x + d.x * 0.6, y: oy + d.y * 0.6 - (w.projectile ? 0.1 : 0), z: c.z + d.z * 0.6, vx: d.x * w.speed, vy: d.y * w.speed + (w.projectile === 'grenade' ? 3 : 0), vz: d.z * w.speed, g: w.drop, by: c, w, mul, t: 0, life: w.projectile === 'grenade' ? 2.4 : 5, ox: c.x, oy, oz: c.z }); m.emit('shot', { c, w, tr, d: base, proj: true });
    } else {
      const hits = new Map(); let any = false;
      for (let p = 0; p < (w.pellets || 1); p++) {
        const d = this.jitter(base, sp, rng, {}), glass = []; const r = m.world.ray(c.x, oy, c.z, d.x, d.y, d.z, w.range, 0, glass, {}), q = this.rayChars(c.x, oy, c.z, d, r.d, c), end = q ? q.d : r.d;
        for (let i = 0; i < glass.length; i += 2) if (glass[i + 1] < end) this.damageObj(glass[i], 10, c);
        tr.push({ d: end, x: c.x + d.x * end, y: oy + d.y * end, z: c.z + d.z * end, nx: r.nx, ny: r.ny, nz: r.nz, char: q ? q.c : null, o: !q && r.s ? r.s.o : null, terrain: !q && r.terrain, hit: !!q || r.hit });
        const fall = lerp(1, w.min, clamp((end - w.near) / (w.far - w.near), 0, 1));
        if (q) { const e = hits.get(q.c) || { dmg: 0, head: false }; e.dmg += w.dmg * mul * fall * (q.head ? w.head : 1); e.head = e.head || q.head; hits.set(q.c, e); any = true; } else if (r.s) { e_obj.set(r.s.o, (e_obj.get(r.s.o) || 0) + w.dmg * mul * fall * w.build); }
      }
      for (const [o, d] of e_obj) this.damageObj(o, d, c); e_obj.clear();
      m.emit('shot', { c, w, tr, d: base }); if (any) c.stats.hits++;
      for (const [t, e] of hits) m.damage(t, e.dmg, c, { head: e.head, w, d: Math.hypot(t.x - c.x, t.z - c.z) });
    }
    c.bloom = Math.min(w.bloomMax, c.bloom + w.bloom); m.emit('recoil', { c, w });
  }
  jitter(b, s, rng, o) { const a = rng.f() * 6.283, r = Math.sqrt(rng.f()) * s, u = Math.hypot(b.x, b.z) || 1e-6, rx = -b.z / u, rz = b.x / u, ux = -b.y * (b.x / u), uy = u, uz = -b.y * (b.z / u), i = Math.cos(a) * r, j = Math.sin(a) * r; o.x = b.x + rx * i + ux * j; o.y = b.y + uy * j; o.z = b.z + rz * i + uz * j; const l = Math.hypot(o.x, o.y, o.z); o.x /= l; o.y /= l; o.z /= l; return o; }
  throwFrag(c, it) { const d = this.aimDir(c, {}); this.proj.push({ kind: 'frag', x: c.x + d.x * 0.6, y: c.eye + 0.1, z: c.z + d.z * 0.6, vx: d.x * 22, vy: d.y * 22 + 4.5, vz: d.z * 22, g: 18, by: c, w: { id: 'frag', name: it.name, dmg: it.dmg, radius: it.radius, build: 3.4, head: 1 }, mul: 1, t: 0, life: 2.6 }); this.m.emit('throw', c); }
  /** Melee swing with the Breaker: harvest objects or hit characters. */
  swing(c) {
    const m = this.m, d = this.aimDir(c, D), g = [], r = m.world.ray(c.x, c.eye, c.z, d.x, d.y, d.z, TOOL.range, 0, g, {}), q = this.rayChars(c.x, c.eye, c.z, d, Math.min(r.d, 2.2), c); for (let i = 0; i < g.length; i += 2) this.damageObj(g[i], 50, c);
    let rr = r; if (!q && !r.s) { const l = dirFrom(c.yaw, Math.min(c.pitch, -0.35), {}), r2 = m.world.ray(c.x, c.eye, c.z, l.x, l.y, l.z, TOOL.range + 0.3, 0, null, {}); if (r2.s) { rr = r2; Object.assign(d, l); } }
    const x = c.x + d.x * rr.d, y = c.eye + d.y * rr.d, z = c.z + d.z * rr.d;
    if (q) { m.damage(q.c, TOOL.dmg, c, { melee: true, d: q.d }); m.emit('meleeHit', { c, x: q.c.x, y: c.eye, z: q.c.z, char: q.c }); return; }
    if (rr.s) { const o = rr.s.o; m.emit('meleeHit', { c, x, y, z, o, nx: rr.nx, ny: rr.ny, nz: rr.nz }); m.noise(c.x, c.z, 24, c, 0.5); if (c.mats[o.mat] !== undefined && !(o.build && o.build.owner === c)) { const n = Math.min(BUILD.maxMat - c.mats[o.mat], o.build ? 4 : 6 + Math.floor(m.rng.f() * 5)); if (n > 0) { c.mats[o.mat] += n; c.stats.harvested += n; m.emit('harvest', { c, mat: o.mat, n }); } } this.damageObj(o, o.build ? (o.build.owner === c ? 60 : 42) : 34, c); }
    else if (rr.terrain) m.emit('meleeHit', { c, x, y, z, terrain: true, nx: rr.nx, ny: rr.ny, nz: rr.nz });
  }
  damageObj(o, dmg, by) {
    if (!o || !o.alive || o.hp === Infinity) return; o.hp -= dmg; const m = this.m; if (o.hp > 0) { m.emit('objHit', { o, by }); return; }
    if (o.build) { m.build.remove(o, by); return; } m.world.kill(o); m.dead.push(o); m.emit('objDestroy', { o, by }); if (o.explosive) { const s = o.solids[0]; m.later(0.12, () => this.explode((s.x0 + s.x1) / 2, s.y0 + 0.6, (s.z0 + s.z1) / 2, 5, 75, 3, by, { id: 'barrel', name: 'Fuel barrel' })); }
  }
  explode(x, y, z, radius, dmg, build, by, w) {
    const m = this.m; m.emit('explosion', { x, y, z, r: radius }); m.noise(x, z, 160, by, 1);
    for (const c of m.chars) { if (!c.alive || c.mode === 'ship') continue; const cy = c.y + c.h * 0.5, d = Math.max(0, Math.hypot(c.x - x, cy - y, c.z - z) - 0.4); if (d > radius) continue; const vis = m.world.los(x, y + 0.25, z, c.x, cy, c.z) || m.world.los(x, y + 0.25, z, c.x, c.eye, c.z), k = (1 - 0.65 * (d / radius)) * (vis ? 1 : 0.25); m.damage(c, dmg * k * (c === by ? 0.6 : 1), by, { w, boom: true, d }); if (c.alive) { const l = Math.hypot(c.x - x, c.z - z) || 1; c.vx += ((c.x - x) / l) * 7 * k; c.vz += ((c.z - z) / l) * 7 * k; c.vy = Math.max(c.vy, 5 * k); c.grounded = false; } }
    const seen = new Set(), l = m.world.near(x - radius, z - radius, x + radius, z + radius).slice(); for (const s of l) { const o = s.o; if (!o || seen.has(o) || !o.alive) continue; const dx = clamp(x, s.x0, s.x1) - x, dy = clamp(y, s.y0, s.y1) - y, dz = clamp(z, s.z0, s.z1) - z, d = Math.hypot(dx, dy, dz); if (d > radius * 0.8) continue; seen.add(o); this.damageObj(o, dmg * build * (1 - 0.5 * (d / radius)), by); }
  }
  update(dt) {
    const m = this.m, W = m.world;
    for (let i = this.proj.length - 1; i >= 0; i--) {
      const p = this.proj[i]; p.t += dt; p.vy -= p.g * dt; const v = Math.hypot(p.vx, p.vy, p.vz), st = v * dt, d = { x: p.vx / v, y: p.vy / v, z: p.vz / v }, glass = [], r = W.ray(p.x, p.y, p.z, d.x, d.y, d.z, st, 0, glass, H), q = this.rayChars(p.x, p.y, p.z, d, r.d, p.by); for (let g = 0; g < glass.length; g += 2) this.damageObj(glass[g], 10, p.by); const end = q ? q.d : r.d; let done = p.t > p.life;
      if (q || r.hit) {
        p.x += d.x * end; p.y += d.y * end; p.z += d.z * end;
        if (p.kind === 'bullet') { if (q) { p.by.stats.hits++; m.damage(q.c, p.w.dmg * p.mul * (q.head ? p.w.head : 1), p.by, { head: q.head, w: p.w, d: Math.hypot(q.c.x - p.ox, q.c.z - p.oz) }); } else if (r.s) this.damageObj(r.s.o, p.w.dmg * p.w.build, p.by); m.emit('impact', { x: p.x, y: p.y, z: p.z, nx: r.nx, ny: r.ny, nz: r.nz, char: q ? q.c : null, o: r.s ? r.s.o : null, terrain: r.terrain }); this.proj.splice(i, 1); m.emit('projEnd', p); continue; }
        if (p.kind === 'rocket' || q) done = true; else { const n = p.vx * r.nx + p.vy * r.ny + p.vz * r.nz, e = 1.42; p.vx = (p.vx - n * r.nx * e) * 0.66; p.vy = (p.vy - n * r.ny * e) * 0.66; p.vz = (p.vz - n * r.nz * e) * 0.66; p.x += r.nx * 0.06; p.y += r.ny * 0.06; p.z += r.nz * 0.06; m.emit('bounce', p); if (p.kind === 'grenade' && p.t > 0.9) done = true; }
      } else { p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; }
      if (done || p.y < -8) { this.proj.splice(i, 1); m.emit('projEnd', p); if (p.kind !== 'bullet' && p.y >= -8) this.explode(p.x, p.y, p.z, p.w.radius, p.w.dmg * p.mul, p.w.build, p.by, p.w); }
    }
  }
}

