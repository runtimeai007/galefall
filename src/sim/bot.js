// AI competitors. Perception -> goal selection -> movement / combat, all through the
// same command struct a human player uses.
import { WEAPONS, ITEMS, PHYS, BUILD, MATS, MAT_KEYS, STORM } from './config.js';
import { clamp, clamp01, wrapA, yawTo, d2, damp } from '../core/util.js';
import { POIS } from './terrain.js';
import { canUse } from './character.js';

// Behaviour profiles: aggr = willingness to push, build = defensive building, range = preferred distance bias,
// loot = time spent gearing up, edge = storm margin, hide = tendency to hold cover
export const STYLES = {
  rusher: { label: 'Rusher', aggr: 0.95, build: 0.45, range: -0.6, loot: 0.55, edge: 0.6, hide: 0.05, w: { Shotgun: 1.5, SMG: 1.35, 'Sniper rifle': 0.5 } },
  marksman: { label: 'Marksman', aggr: 0.45, build: 0.4, range: 0.8, loot: 0.9, edge: 1.1, hide: 0.5, w: { 'Sniper rifle': 1.8, 'Assault rifle': 1.25, SMG: 0.7 } },
  architect: { label: 'Architect', aggr: 0.6, build: 1, range: 0, loot: 1, edge: 1.1, hide: 0.2, w: { Shotgun: 1.2, 'Assault rifle': 1.15 } },
  scavenger: { label: 'Scavenger', aggr: 0.35, build: 0.5, range: 0.2, loot: 1.6, edge: 1.2, hide: 0.3, w: {} },
  ghost: { label: 'Ghost', aggr: 0.2, build: 0.55, range: 0.3, loot: 0.7, edge: 1.5, hide: 1, w: { SMG: 1.15 } },
  hunter: { label: 'Hunter', aggr: 0.8, build: 0.6, range: 0.1, loot: 0.8, edge: 0.9, hide: 0.05, w: { 'Assault rifle': 1.3, Explosive: 1.3 } },
};
const STYLE_KEYS = Object.keys(STYLES);

export class Bot {
  constructor(m, c, i) {
    this.m = m; this.c = c; c.bot = this; const r = (this.r = m.rng), D = m.diff; this.styleKey = STYLE_KEYS[i % STYLE_KEYS.length]; this.s = STYLES[this.styleKey];
    this.skill = r.r(D.skill[0], D.skill[1]); this.aggr = clamp01(this.s.aggr + r.r(-0.12, 0.12)); this.thinkT = r.f() * 0.4; this.seeT = r.f() * 0.3; this.known = new Map(); this.target = null; this.goal = null; this.path = null; this.pi = 0; this.repath = 0; this.yaw = r.r(-3, 3); this.pitch = 0;
    this.err = { x: 0, y: 0, tx: 0, ty: 0, t: 0 }; this.onT = 0; this.strafe = 1; this.strafeT = 0; this.stuckT = 0; this.lx = 0; this.lz = 0; this.stuckN = 0; this.black = new Map(); this.alert = null; this.buildCd = 0; this.hurtT = -99; this.look = 0; this.lookT = 0; this.burstT = 0; this.pauseT = 0; this.combo = null; this.coverT = 0; this.cover = null; this.fragCd = r.r(5, 15); this.holdT = 0; this.lookYaw = null; this.sweepT = 0; this.landT = 0;
  }
  chooseDrop() { // pick a landing spot reachable from the flight path
    const m = this.m, r = this.r, s = m.ship, opts = []; for (const p of POIS) { const t = clamp(((p.x - s.x0) * s.dx + (p.z - s.z0) * s.dz) / 1, 0, s.len), px = s.x0 + s.dx * t, pz = s.z0 + s.dz * t, d = d2(px, pz, p.x, p.z); if (d < 330) opts.push([{ p, t, d }, (p.big ? 2.6 : p.minor ? 0.55 : 1.25) * (1 + (this.aggr - 0.5) * (p.big ? 1.2 : -0.3)) / (1 + (m.dropCount.get(p.id) || 0) * 0.75)]); }
    if (r.chance(0.18) || !opts.length) { const t = r.r(0.25, 0.75) * s.len; const a = r.r(0, 6.28); this.drop = { x: s.x0 + s.dx * t + Math.cos(a) * 90, z: s.z0 + s.dz * t + Math.sin(a) * 90 }; if (m.terrain.height(this.drop.x, this.drop.z) < 2) { this.drop.x *= 0.6; this.drop.z *= 0.6; } this.jumpAt = t; }
    else { const o = r.weighted(opts); m.dropCount.set(o.p.id, (m.dropCount.get(o.p.id) || 0) + 1); const a = r.r(0, 6.28), q = Math.sqrt(r.f()) * o.p.r * 0.8; this.drop = { x: o.p.x + Math.cos(a) * q, z: o.p.z + Math.sin(a) * q }; this.jumpAt = clamp(o.t - Math.sqrt(Math.max(0, 1)) * 45 + r.r(-25, 25), s.len * 0.12, s.len * 0.9); }
  }
  get now() { return this.m.time; }
  hear(x, z, by, loud) { if (by === this.c || this.c.mode !== 'ground') return; const d = d2(x, z, this.c.x, this.c.z); if (this.target && this.now - this.target.t < 2) return;
    if (d < (loud >= 1 ? 60 : 24) && this.now - (this.glanceT ?? -9) > 2.2 && (!by || !by.isPlayer || this.r.chance(clamp01((0.4 + this.skill * 0.6) / this.m.diff.react)))) { this.glanceT = this.now; this.lookYaw = yawTo(x - this.c.x, z - this.c.z); this.sweepT = 0.9; } // glance towards close sounds
    if (!this.alert || d < this.alert.d || this.now - this.alert.t > 4) this.alert = { x: x + this.r.r(-1, 1) * d * 0.12, z: z + this.r.r(-1, 1) * d * 0.12, t: this.now, d, by, loud }; }
  onHurt(by, dmg) { this.hurtT = this.now; if (!by || by === this.c) return; let k = this.known.get(by); if (!k) this.known.set(by, (k = { c: by, t: this.now, aware: 0 })); k.t = this.now; k.x = by.x; k.y = by.y; k.z = by.z; k.aware = Math.max(k.aware, 0.75); k.hurt = (k.hurt || 0) + dmg; this.thinkT = Math.min(this.thinkT, 0.08 + (1 - this.skill) * 0.2); this.lookYaw = yawTo(by.x - this.c.x, by.z - this.c.z); this.sweepT = 1; }

  update(dt) {
    const c = this.c, k = c.cmd, m = this.m; if (!c.alive) return; k.mx = k.mz = 0; k.fire = k.fireP = k.jump = k.sprint = k.ads = k.reload = k.crouch = k.dive = false; k.aim = null;
    if (c.mode === 'ship') { if (!this.drop) this.chooseDrop(); if (m.ship.t >= this.jumpAt) k.jump = true; return; }
    if (c.mode === 'fall' || c.mode === 'glide') return this.airborne(dt);
    this.landT += dt; this.seeT -= dt; if (this.seeT <= 0) { this.seeT = 0.16 + this.r.f() * 0.1 + (1 - this.skill) * 0.08; this.perceive(); }
    this.thinkT -= dt; if (this.thinkT <= 0) { this.thinkT = 0.35 + this.r.f() * 0.3; this.think(); }
    this.buildCd -= dt; this.fragCd -= dt; this.coverT -= dt;
    const T = this.target, vis = T && T.vis;
    if (c.useT > 0 && !(vis && T.d < 14)) { this.healing(dt); this.apply(dt); return; }
    if (this.combo) { this.runCombo(dt); this.apply(dt); return; }
    if (T && this.goal && this.goal.type === 'fight') this.fight(dt); else if (this.goal) this.pursue(dt); else this.idle(dt);
    this.apply(dt);
  }
  airborne() { const c = this.c, k = c.cmd, dx = this.drop.x - c.x, dz = this.drop.z - c.z, d = Math.hypot(dx, dz); this.yaw = yawTo(dx, dz); k.yaw = this.yaw; k.pitch = c.mode === 'fall' && d < 60 ? -0.9 : -0.2; k.mz = d > 5 ? 1 : 0; if (c.mode === 'glide' && d < 14) k.dive = true; }
  // ---- senses ----
  perceive() {
    const m = this.m, c = this.c, W = m.world, view = 165 * m.visibility, cy = Math.cos(this.yaw), sy = Math.sin(this.yaw); let rays = 0;
    for (const o of m.chars) {
      if (o === c || !o.alive || o.mode === 'ship') { if (!o.alive) this.known.delete(o); continue; } const dx = o.x - c.x, dz = o.z - c.z, d = Math.hypot(dx, dz); let k = this.known.get(o); if (k) k.vis = false; if (d > view * (o.mode !== 'ground' ? 0.7 : 1)) continue;
      const f = d < 0.5 ? 1 : (-dx * sy - dz * cy) / d; const seen = f > 0.35 || (k && this.now - k.t < 1.2 && f > -0.2) || (d < 7 && !o.crouch); if (!seen || rays > 5) continue; rays++;
      if (!W.los(c.x, c.eye, c.z, o.x, o.y + o.h * 0.62, o.z) && !(d < 80 && W.los(c.x, c.eye, c.z, o.x, o.y + o.h - 0.12, o.z))) continue;
      if (!k) this.known.set(o, (k = { c: o, aware: 0, t: 0 })); const stance = (o.crouch ? 0.5 : 1) * (o.moveSpeed > 5 ? 1.35 : o.moveSpeed < 0.5 ? 0.75 : 1) * (this.now - (o.shotT ?? -9) < 1 ? 1.8 : 1);
      if (this.now - k.t > 6) k.aware *= 0.3; k.aware = Math.min(1, k.aware + (0.12 + this.skill * 0.22) * stance * clamp(70 / (d + 8), 0.25, 3.2) * (0.5 + f * 0.5) / m.diff.react); k.vis = k.aware >= 0.6; k.t = this.now; k.d = d; k.x = o.x; k.y = o.y; k.z = o.z;
    }
    // Choose a target
    let best = null, bs = -1e9; for (const [o, k] of this.known) { if (!o.alive) { this.known.delete(o); continue; } const age = this.now - k.t; if (age > 9) { this.known.delete(o); continue; } if (k.aware < 0.6) continue; k.d = d2(k.x, k.z, c.x, c.z); k.hurt = (k.hurt || 0) * 0.97; const s = -k.d * 0.55 - age * 9 + (k.vis ? 25 : 0) + (k.hurt || 0) * 0.35 + (this.target === k ? 14 : 0) + (100 - o.hp - o.sh) * 0.06; if (s > bs) { bs = s; best = k; } } if (best !== this.target) { this.onT = 0; if (best && (!this.target || best.c !== this.target.c)) this.err.t = 0; } this.target = best;
  }
  // ---- evaluation ----
  weaponValue(id, rar) { const w = WEAPONS[id]; const base = { kestrel: 60, trident: 58, wasp: 46, hornet: 48, thumper: 54, rattler: 50, longwatch: 44, harrier: 50, sidekick: 26, hammerhead: 32, cyclone: 50, lobber: 42 }[id]; return base * (1 + rar * 0.16) * (this.s.w[w.cat] || 1); }
  slotValue(s) { if (!s) return 0; return s.kind === 'weapon' ? this.weaponValue(s.id, s.rar) : { bandage: 24, medkit: 38, cell: 36, battery: 42, tonic: 60, frag: 22, updraft: 14 }[s.id] || 10; }
  power() { const c = this.c; let b = 0; for (const s of c.slots) if (s && s.kind === 'weapon' && (s.mag > 0 || c.ammo[WEAPONS[s.id].ammo] > 0)) b = Math.max(b, this.weaponValue(s.id, s.rar)); return b; }
  /** How much is this ground item worth to me? <=0 means skip. */
  want(e) {
    const c = this.c; if (e.kind === 'weapon') { const w = WEAPONS[e.id], v = this.weaponValue(e.id, e.rar), same = c.slots.filter((s) => s && s.kind === 'weapon' && WEAPONS[s.id].cat === w.cat); if (same.length) { const b = Math.max(...same.map((s) => this.weaponValue(s.id, s.rar))); return v > b * 1.05 ? v - b + 8 : 0; } const n = c.slots.filter((s) => s && s.kind === 'weapon').length; if (n >= 3) { const low = Math.min(...c.slots.filter((s) => s && s.kind === 'weapon').map((s) => this.weaponValue(s.id, s.rar))); return v > low * 1.15 ? v - low : 0; } return v * (n === 0 ? 2.4 : 1.1); }
    if (e.kind === 'item') { const it = ITEMS[e.id], h = c.slots.find((s) => s && s.id === e.id); if (h) return h.n < it.stack ? 12 : 0; const free = c.slots.some((s) => !s); const items = c.slots.filter((s) => s && s.kind === 'item').length; if (!free && items >= 2) return 0; return this.slotValue({ kind: 'item', id: e.id }) * (free ? 1 : 0.5); }
    if (e.kind === 'ammo') { const uses = c.slots.some((s) => s && s.kind === 'weapon' && WEAPONS[s.id].ammo === e.id); return uses ? clamp(28 - c.ammo[e.id] * 0.18, 0, 28) : 0; } return c.mats[e.id] < 200 ? 16 : 0;
  }
  takeItem(e) { const c = this.c, L = this.m.loot; if (e.taken) return; if (e.kind === 'ammo' || e.kind === 'mat') { L.take(c, e); return; } if (c.slots.some((s) => !s) || (e.kind === 'item' && c.slots.some((s) => s && s.id === e.id))) { L.take(c, e); return; } let i = -1, lv = 1e9; const cat = e.kind === 'weapon' && WEAPONS[e.id].cat; c.slots.forEach((s, q) => { let v = this.slotValue(s); if (cat && s.kind === 'weapon' && WEAPONS[s.id].cat === cat) v -= 60; if (e.kind === 'item' && s.kind === 'weapon') v += 100; if (v < lv) { lv = v; i = q; } }); L.take(c, e, i); }
  bestWeapon(d) { const c = this.c; let bi = -1, bs = -1; c.slots.forEach((s, i) => { if (!s || s.kind !== 'weapon') return; const w = WEAPONS[s.id]; if (s.mag <= 0 && c.ammo[w.ammo] <= 0) return; const [a, b] = w.bot; let v = this.weaponValue(s.id, s.rar); if (d > b) v *= Math.max(0.05, 1 - (d - b) / (b * 0.9 + 10)); if (d < a) v *= Math.max(0.12, 1 - (a - d) / (a + 4)); if (w.pellets && d < 9) v *= 1.5; if (s.mag <= 0) v *= 0.45; if (w.radius && d < 8) v *= 0.05; if (i === c.sel) v *= 1.12; if (v > bs) { bs = v; bi = i; } }); return bi; }
  // ---- goals ----
  setGoal(g) { const p = this.goal; if (p && g && p.type === g.type && p.ref === g.ref && (g.ref || d2(p.x || 0, p.z || 0, g.x || 0, g.z || 0) < 5)) { p.pri = g.pri; return; } this.goal = g; this.path = null; this.repath = 0; this.stuckN = 0; this.gt = this.now; }
  think() {
    const c = this.c, m = this.m, S = m.storm, r = this.r, T = this.target, armed = this.power() > 0; const tot = c.hp + c.sh; for (const [k, t] of this.black) if (this.now > t) this.black.delete(k);
    // 1. Storm
    const out = S.active && S.outside(c.x, c.z, 1), dn = d2(c.x, c.z, S.nx, S.nz) - S.nr * 0.88, travel = dn / 6.2; let stormUrg = 0; if (out) stormUrg = 1; else if (S.active && dn > 0) { const eta = S.state === 'wait' ? S.t + STORM[S.phase].shrink * S.k * 0.45 : S.t * 0.55; stormUrg = travel * (1 + this.s.edge * 0.45) + 9 * this.s.edge > eta ? 0.9 : 0.15; }
    const threat = T && (T.vis || this.now - T.t < 4.5);
    if (stormUrg >= 0.9 && !(threat && T.vis && T.d < 45 && !out && armed) && !(out && S.dps < 3 && threat && T.vis && T.d < 25 && armed)) { if (!(this.goal && this.goal.type === 'storm' && this.now - this.gt < 12 && !this.goalOutside())) { const p = this.zonePoint(0.75); this.setGoal({ type: 'storm', x: p.x, z: p.z, run: true }); } return; }
    // 2. Heal
    const heal = this.pickHeal(); if (heal >= 0 && !(T && T.vis && T.d < 60) && (!threat || c.hp < 55 || c.sh < 30)) { if (threat && c.matCount() >= 40 && this.s.build > 0.4 && this.now - this.hurtT < 5 && this.buildCd <= 0) { this.boxUp(); return; } this.setGoal({ type: 'heal', slot: heal }); return; }
    // 3. Fight or flee
    if (threat) {
      const o = T.c, risk = (o.hp + o.sh) / 200 + 0.25, conf = (tot / 200) * 0.9 + clamp01(this.power() / 90) * 0.55 + this.aggr * 0.65 + (T.hurt > 5 ? 0.12 : 0) + (m.alive < 6 ? 0.25 : 0) - (o.isPlayer ? 0 : m.pace * 0.55);
      const fresh = this.landT < 70 / Math.max(0.5, this.aggr + 0.3), band = c.weapon ? WEAPONS[c.weapon.id].bot[1] : 40, far = T.d > (fresh ? 38 : band * (0.95 + this.aggr * 0.5)) && this.now - this.hurtT > 4;
      if (far && !(T.vis && T.d < 30)) { /* too far to be worth it: keep doing useful things */ }
      else if (armed && (conf > risk || (T.vis && T.d < 28 - (o.isPlayer ? 0 : m.pace * 14)) || this.now - this.hurtT < 3)) { this.setGoal({ type: 'fight', ref: T.c }); return; }
      else if (!armed && T.vis && T.d < 5) { this.setGoal({ type: 'melee', ref: T.c }); return; }
      else if (T.vis && T.d < 60 || T.d < 30) { if (!(this.goal && this.goal.type === 'flee' && this.now - this.gt < 5)) { const a = Math.atan2(c.z - T.z, c.x - T.x) + r.r(-0.6, 0.6), p = m.nav.open(clamp(c.x + Math.cos(a) * 40, -430, 430), clamp(c.z + Math.sin(a) * 40, -430, 430), 8); if (p && m.terrain.height(p.x, p.z) > 0.5) { this.setGoal({ type: 'flee', x: p.x, z: p.z, run: true }); return; } } else return; }
    }
    if (this.goal && ['fight', 'melee', 'heal', 'flee'].includes(this.goal.type)) this.goal = null;
    // 4. Loot (visible world knowledge limited to nearby area)
    const need = 1.9 - clamp01(this.power() / 85) * 0.9 - (c.sh > 60 ? 0.2 : 0) - clamp01(this.landT / (150 * this.s.loot)) * 0.7; const R = armed ? 26 + this.s.loot * 26 : 95; let bg = null, bv = armed ? 0.55 : 0.05;
    const reach = (e) => { if (this.black.has(e)) return false; if (S.active && d2(e.x, e.z, S.nx, S.nz) > S.nr + 60 && S.phase > 0) return false; const up = e.up || 0; if (up >= 9 || (up > 0 && !(e.b && e.b.stairs.length >= up))) return false; return true; };
    for (const e of m.loot.items) { const d = d2(e.x, e.z, c.x, c.z); if (d > R || Math.abs(e.y - c.y) > 12) continue; const src = e.src || e; if (!e.src && Math.abs(e.y - m.terrain.height(e.x, e.z)) > 1.6 && Math.abs(e.y - c.y) > 1.5) continue; if (!reach(e.src ? { ...src, x: e.x, z: e.z } : e) || this.black.has(e)) continue; const w = this.want(e); if (w <= 0) continue; const v = (w * need) / (d + 9 + Math.abs(e.y - c.y) * 2); if (v > bv) { bv = v; bg = { type: 'loot', ref: e, x: e.x, y: e.y, z: e.z, up: src.up || 0, b: src.b }; } }
    for (const h of m.loot.chests) { if (h.open || (h.hidden && !(d2(h.x, h.z, c.x, c.z) < 18))) continue; const d = d2(h.x, h.z, c.x, c.z); if (d > R * 1.3 || !reach(h) || this.black.has(h)) continue; const v = ((h.type === 'chest' ? 62 : 16) * need) / (d + 9); if (v > bv) { bv = v; bg = { type: 'loot', ref: h, chest: true, x: h.x, y: h.y, z: h.z, up: h.up, b: h.b }; } }
    for (const h of m.loot.drops) { if (h.open || !h.landed) continue; const d = d2(h.x, h.z, c.x, c.z); if (d > 190 || this.black.has(h)) continue; const v = (130 * (0.4 + this.aggr)) / (d + 25); if (v > bv) { bv = v; bg = { type: 'loot', ref: h, chest: true, x: h.x, y: h.y, z: h.z, up: 0 }; } }
    if (bg) { if (this.goal && this.goal.type === 'loot' && !this.goal.ref.taken && !this.goal.ref.open && this.now - this.gt < 9 && this.goal.ref !== bg.ref && d2(c.x, c.z, this.goal.x, this.goal.z) < 12) return; this.setGoal(bg); return; }
    // 5. Investigate noise
    if (armed && this.alert && this.now - this.alert.t < 6 && this.alert.loud > 0.7 && this.alert.d > 25 && this.alert.d < 170 && r.chance(this.aggr * 0.65 * (1 - m.pace * 0.8)) && !(this.goal && this.goal.type === 'investigate')) { this.setGoal({ type: 'investigate', x: this.alert.x, z: this.alert.z, run: this.aggr > 0.6 }); this.alert = null; return; }
    if (this.goal && this.goal.type === 'investigate' && this.now - this.gt < 25) return;
    // 6. Harvest
    const wantM = 60 + this.s.build * 220; if (c.matCount() < wantM && r.chance(0.9) && !(this.goal && this.goal.type === 'harvest' && this.goal.ref.alive)) { const o = this.findHarvest(); if (o) { this.setGoal({ type: 'harvest', ref: o, x: (o.solids[0].x0 + o.solids[0].x1) / 2, z: (o.solids[0].z0 + o.solids[0].z1) / 2 }); return; } } if (this.goal && this.goal.type === 'harvest' && this.goal.ref.alive && c.matCount() < wantM && this.now - this.gt < 14) return;
    // 7. Roam / hold
    if (this.goal && this.goal.type === 'hold' && this.now - this.gt < this.goal.dur && !this.goalOutside()) return; if (this.goal && this.goal.type === 'roam' && this.now - this.gt < 60 && !this.goalOutside()) return;
    if (r.chance(this.s.hide * 0.55) && armed && this.goal && this.goal.type === 'roam') { this.setGoal({ type: 'hold', x: c.x, z: c.z, dur: r.r(6, 18) * (0.5 + this.s.hide) }); return; }
    const p = this.roamPoint(); this.setGoal({ type: 'roam', x: p.x, z: p.z, run: r.chance(0.65) });
  }
  goalOutside() { const S = this.m.storm, g = this.goal; return S.active && g.x !== undefined && d2(g.x, g.z, S.nx, S.nz) > S.nr; }
  zonePoint(k) { const S = this.m.storm, r = this.r; for (let i = 0; i < 14; i++) { const a = r.r(0, 6.28), d = Math.sqrt(r.f()) * S.nr * k, x = S.nx + Math.cos(a) * d, z = S.nz + Math.sin(a) * d; if (this.m.terrain.height(x, z) > 0.6 && this.m.terrain.slope(x, z) < 0.8) { const o = this.m.nav.open(x, z, 4); if (o) return o; } } return { x: S.nx, z: S.nz }; }
  roamPoint() { const m = this.m, S = m.storm, r = this.r, c = this.c; if (S.phase > 1 || r.chance(0.35)) { let b = null, bs = -1e9; for (let i = 0; i < 5; i++) { const p = this.zonePoint(0.8), h = m.terrain.height(p.x, p.z), s = h * (this.s.range > 0.5 ? 0.6 : 0.15) - d2(p.x, p.z, c.x, c.z) * 0.12 + r.f() * 8; if (s > bs) { bs = s; b = p; } } return b; } const near = POIS.filter((p) => { const d = d2(p.x, p.z, c.x, c.z); return d > p.r * 0.7 && d < 330 && (!S.active || d2(p.x, p.z, S.nx, S.nz) < S.nr + 15); }); if (!near.length) return this.zonePoint(0.8); const p = r.pick(near); return m.nav.open(p.x + r.r(-0.6, 0.6) * p.r, p.z + r.r(-0.6, 0.6) * p.r, 6) || p; }
  findHarvest() { const c = this.c, l = this.m.world.near(c.x - 22, c.z - 22, c.x + 22, c.z + 22); let b = null, bd = 1e9; for (const s of l) { const o = s.o; if (!o || o.hp === Infinity || !['tree', 'rock', 'car', 'crate', 'logs', 'hay', 'container', 'barrel', 'fence', 'dumpster'].includes(o.kind) || o.explosive || this.black.has(o) || Math.abs(s.y0 - c.y) > 3) continue; const d = d2((s.x0 + s.x1) / 2, (s.z0 + s.z1) / 2, c.x, c.z) + (o.kind === 'fence' ? 9 : 0); if (d < bd) { bd = d; b = o; } } return b; }
  pickHeal() { const c = this.c; let bi = -1, bs = 0; c.slots.forEach((s, i) => { if (!s || s.kind !== 'item') return; const it = ITEMS[s.id]; if (it.kind !== 'heal' || !canUse(c, it)) return; let v = 0; if (it.hp) v += Math.min(it.hp, it.cap - c.hp) * (c.hp < 45 ? 2 : 1.1); if (it.sh) v += Math.min(it.sh, it.cap - c.sh); v = v / (it.time + 1.5); if (c.hp > 85 && it.hp && !it.sh) v = 0; if (v > bs) { bs = v; bi = i; } }); return bs > 3 ? bi : -1; }
  // ---- movement ----
  stairRoute(b, from, to) { const o = []; if (to > from) for (let k = from; k < to; k++) { const s = b.stairs[k]; if (k > from) { o.push({ x: s.side.x, z: s.side.z0, raw: 1 }, { x: s.side.x, z: s.side.z1, raw: 1 }); } o.push({ ...s.bot, raw: 1 }, { ...s.top, raw: 1 }); } else for (let k = from - 1; k >= to; k--) { const s = b.stairs[k]; if (k < from - 1) o.push({ x: s.side.x, z: s.side.z1, raw: 1 }, { x: s.side.x, z: s.side.z0, raw: 1 }); o.push({ ...s.top, raw: 1 }, { ...s.bot, raw: 1 }); } return o; }
  floorOf(b, y) { return clamp(Math.round((y - b.y) / b.h), 0, b.stairs.length); }
  inside() { const c = this.c; if (this.inB && c.x > this.inB.x0 && c.x < this.inB.x1 && c.z > this.inB.z0 && c.z < this.inB.z1) return this.inB; this.inB = null; for (const b of this.m.map.buildings) if (c.x > b.x0 && c.x < b.x1 && c.z > b.z0 && c.z < b.z1) return (this.inB = b); return null; }
  plan(gx, gz, up = 0, b = null) {
    const c = this.c, N = this.m.nav, here = this.inside(), fl = here ? this.floorOf(here, c.y) : 0; let pre = [], sx = c.x, sz = c.z; const same = here && here === b; this.repath = this.now + 6 + this.r.f() * 2;
    if (here && fl > 0 && here.stairs.length && !(same && fl === up)) { const to = same ? up : 0; pre = this.stairRoute(here, fl, to); if (same && up > 0) { this.path = [...pre, { x: gx, z: gz, raw: 1 }]; this.pi = 0; return; } const l = pre[pre.length - 1]; sx = l.x; sz = l.z; } else if (same && fl === up && up > 0) { this.path = [{ x: gx, z: gz, raw: 1 }]; this.pi = 0; return; }
    let tx = gx, tz = gz, post = []; if (up > 0 && b && b.stairs.length) { post = this.stairRoute(b, 0, up); post.push({ x: gx, z: gz, raw: 1 }); tx = b.stairs[0].bot.x; tz = b.stairs[0].bot.z; }
    const d = d2(sx, sz, tx, tz); let p; if (d < 46) { p = N.fine(sx, sz, tx, tz); if (p && p.partial && post.length) p = null; } else { p = N.far(sx, sz, tx, tz).map((q) => ({ ...q, far: 1 })); post = []; this.repath = this.now + 14; } if (!p) { this.path = null; this.fail = true; return; } this.path = [...pre, ...p, ...post]; this.pi = 0; this.sub = null;
  }
  /** Follow the current path toward a point. Returns distance left to the goal. */
  go(gx, gz, dt, o = {}) {
    const c = this.c, k = c.cmd, N = this.m.nav, dist = d2(gx, gz, c.x, c.z); if (dist < (o.stop ?? 0.9) && !(o.up > 0 && Math.abs((o.y ?? c.y) - c.y) > 1.5)) return dist;
    if (!this.path || this.now > this.repath) { if (this.m.pathBudget > 0) { this.m.pathBudget--; this.fail = false; this.plan(gx, gz, o.up || 0, o.b); if (this.fail) { this.giveUp(); return dist; } } else if (!this.path) return dist; }
    let w = this.path[this.pi]; while (w && d2(w.x, w.z, c.x, c.z) < (w.raw ? 0.55 : w.far ? 6 : 0.7)) { this.pi++; this.sub = null; w = this.path[this.pi]; } if (!w) { this.path = null; w = { x: gx, z: gz }; }
    if (w.far) { // refine long legs around local obstacles
      if (!this.sub || this.now > this.subT) { if (this.m.pathBudget > 0) { this.m.pathBudget--; const d = d2(w.x, w.z, c.x, c.z), t = d > 34 ? 34 / d : 1; this.sub = N.fine(c.x, c.z, c.x + (w.x - c.x) * t, c.z + (w.z - c.z) * t, 1400); this.si = 0; this.subT = this.now + 2.5 + this.r.f(); if (!this.sub) { this.pi++; } } } if (this.sub) { let q = this.sub[this.si]; while (q && d2(q.x, q.z, c.x, c.z) < 0.8) { this.si++; q = this.sub[this.si]; } if (q) w = q; else this.sub = null; } }
    this.steer(w.x, w.z, o.run !== false, o.face); this.unstick(dt); return dist;
  }
  steer(x, z, run, face) { const c = this.c, k = c.cmd, dx = x - c.x, dz = z - c.z, l = Math.hypot(dx, dz) || 1, my = yawTo(dx, dz); if (face === undefined) { this.turn(my, clamp((this.m.terrain.height(x, z) - c.y) / (l + 3), -0.3, 0.3) * 0.3); } const a = wrapA(my - this.yaw); k.mz = Math.cos(a); k.mx = -Math.sin(a); k.sprint = run && Math.abs(a) < 0.9; }
  turn(yaw, pitch, rate = 7) { this.wy = yaw; this.wp = pitch; this.wr = rate; }
  unstick(dt) {
    const c = this.c, r = this.r; this.stuckT += dt; if (this.stuckT < 0.7) return; const mv = d2(c.x, c.z, this.lx, this.lz); this.lx = c.x; this.lz = c.z; this.stuckT = 0; if (mv > 0.9) { this.stuckN = Math.max(0, this.stuckN - 1); return; } this.stuckN++;
    if (this.stuckN === 1) c.cmd.jump = true; else if (this.stuckN === 2) { this.path = null; this.jig = { t: 0.45, a: r.chance(0.5) ? 1 : -1 }; } else if (this.stuckN <= 5) { const b = c.bump && c.bump.o; if (b && b.hp !== Infinity) this.combo = { type: 'break', o: b, t: 5 }; else { this.jig = { t: 0.7, a: r.chance(0.5) ? 1 : -1 }; c.cmd.jump = true; this.path = null; } } else this.giveUp();
  }
  giveUp() { const g = this.goal; if (g && g.ref) this.black.set(g.ref, this.now + 45); this.goal = null; this.path = null; this.stuckN = 0; this.thinkT = 0.1; if (g && g.type === 'storm') { this.jig = { t: 1.2, a: this.r.chance(0.5) ? 1 : -1 }; } }
  // ---- goal execution ----
  pursue(dt) {
    const g = this.goal, c = this.c, k = c.cmd, m = this.m; if (g.ref && (g.ref.taken || (g.chest && g.ref.open) || (g.type === 'harvest' && !g.ref.alive))) { this.goal = null; this.thinkT = 0; return; }
    if (this.now - this.gt > 45 && g.type === 'loot') { this.giveUp(); return; }
    // Opportunistic shots while relocating
    const T = this.target; if (T && T.vis && (g.type === 'storm' || g.type === 'flee') && T.d < 60 && g.type === 'storm') { this.go(g.x, g.z, dt, { run: true, face: 1 }); this.engage(dt, true); return; }
    switch (g.type) {
      case 'loot': { const d = this.go(g.x, g.z, dt, { stop: g.chest ? 1.7 : 1.3, up: g.up, b: g.b, y: g.y, run: true }); if (d < (g.chest ? 2.1 : 1.7) && Math.abs(c.y - g.y) < 1.8) { this.path = null; if (g.chest) { this.turn(yawTo(g.x - c.x, g.z - c.z), -0.4); g.hold = (g.hold || 0) + dt; if (g.hold > 0.55) { m.loot.open(c, g.ref); this.goal = null; this.thinkT = 0.45; } } else { this.takeItem(g.ref); if (!g.ref.taken) this.black.set(g.ref, this.now + 60); this.goal = null; this.thinkT = 0.08; } } break; }
      case 'harvest': { const s = g.ref.solids[0], qx = clamp(c.x, s.x0, s.x1), qz = clamp(c.z, s.z0, s.z1), d = d2(qx, qz, c.x, c.z); if (d > 1.5) { this.go(qx, qz, dt, { stop: 0.4 }); if (this.now - this.gt > 12) this.giveUp(); } else { k.sel = c.sel !== -1 ? -1 : null; const y = clamp(c.eye - 0.4, s.y0 + 0.2, s.y1 - 0.1); this.turn(yawTo(g.x - c.x, g.z - c.z), Math.atan2(y - c.eye, Math.max(0.6, d + 0.3))); if (Math.abs(wrapA(this.wy - this.yaw)) < 0.4) k.fire = true; } break; }
      case 'heal': { const s = c.slots[g.slot]; if (!s || s.kind !== 'item' || !canUse(c, ITEMS[s.id])) { this.goal = null; this.thinkT = 0; break; } if (c.sel !== g.slot || c.build) k.sel = g.slot; else if (c.swapT <= 0) k.fireP = k.fire = true; k.crouch = true; break; }
      case 'melee': { const T = this.target; if (!T) { this.goal = null; break; } if (c.sel !== -1) k.sel = -1; this.steer(T.x, T.z, true, 1); this.turn(yawTo(T.x - c.x, T.z - c.z), Math.atan2(T.y + 1.1 - c.eye, Math.max(1, T.d))); if (T.d < 2.2) k.fire = true; break; }
      case 'hold': this.idle(dt); k.crouch = this.s.hide > 0.4; if (this.now - this.gt > g.dur) this.goal = null; break;
      default: { const d = this.go(g.x, g.z, dt, { stop: 2.5, run: g.run }); if (d < 3.2) { const t = g.type; this.goal = null; this.thinkT = 0; if (t === 'storm' && this.r.chance(0.4 + this.s.hide * 0.4)) this.setGoal({ type: 'hold', x: c.x, z: c.z, dur: this.r.r(3, 10) }); } else this.ready(); }
    }
  }
  /** Keep a gun in hand and topped up while travelling. */
  ready() { const c = this.c; if (c.sel < 0 || !c.weapon) { const i = this.bestWeapon(30); if (i >= 0) c.cmd.sel = i; } else if (c.held.mag < c.weapon.mag * 0.6 && !c.sprint) c.cmd.reload = true; else if (c.held.mag < c.weapon.mag * 0.4) { c.cmd.reload = true; c.cmd.sprint = false; } }
  idle(dt) { this.ready(); this.lookT -= dt; if (this.lookT <= 0) { this.lookT = this.r.r(0.8, 2.4); this.look = this.alert && this.now - this.alert.t < 5 ? yawTo(this.alert.x - this.c.x, this.alert.z - this.c.z) : this.yaw + this.r.r(-1.8, 1.8); } this.turn(this.look, 0, 3); }
  healing(dt) { const c = this.c, k = c.cmd; k.crouch = true; this.lookT -= dt; if (this.lookT <= 0) { this.lookT = 0.8; this.look = this.yaw + this.r.r(-1.5, 1.5); } this.turn(this.look, 0, 3); }
  // ---- combat ----
  fight(dt) {
    const T = this.target, c = this.c, k = c.cmd, m = this.m, r = this.r, o = T.c; const d = T.d, w = c.weapon; const i = this.bestWeapon(d); if (i >= 0 && i !== c.sel && c.reloadT <= 0 && c.fireT <= 0) k.sel = i; else if (c.build) k.sel = c.sel;
    if (!T.vis) { // lost sight: push, hold or lob something
      this.onT = 0; const age = this.now - T.t; this.turn(yawTo(T.x - c.x, T.z - c.z), Math.atan2(T.y + 1.2 - c.eye, Math.max(2, d)));
      if (w && c.held.mag < w.mag * 0.7) k.reload = true; if (this.tryFrag(T, d)) return;
      if (age > 0.5 && (this.aggr > 0.6 || age > 4)) { this.go(T.x, T.z, dt, { stop: 2, run: d > 25, face: d < 25 ? 1 : undefined }); this.breach(T, d); } else { this.shuffle(dt, 0); if (this.aggr < 0.4 && c.reloadT <= 0) k.crouch = true; } return;
    }
    const hurt = this.now - this.hurtT < 1.4, tot = c.hp + c.sh;
    // Defensive building
    if (hurt && this.buildCd <= 0 && d > 6 && c.grounded && c.matCount() >= 20 && !this.inside() && r.chance(this.s.build * (0.45 + this.skill * 0.55))) { this.buildCd = 3 + r.r(0, 4) * (1.4 - this.skill); this.combo = { type: r.chance(0.35 + this.skill * 0.4) && c.matCount() >= 30 && d > 12 ? 'fort' : 'wall', step: 0, t: 1.4, yaw: yawTo(T.x - c.x, T.z - c.z) }; return; } else if (hurt && this.buildCd <= 0) this.buildCd = 1;
    // Ramp rush
    if (this.aggr > 0.7 && this.skill > 0.45 && d > 14 && d < 40 && c.grounded && c.matCount() >= 60 && this.buildCd <= 0 && T.y > c.y + 2 && !this.inside()) { this.buildCd = 7; this.combo = { type: 'rush', step: 0, t: 3.2, yaw: yawTo(T.x - c.x, T.z - c.z) }; return; }
    if (this.tryFrag(T, d)) return;
    // Take cover to reload or when losing
    if (this.coverT <= 0 && ((tot < 70 && this.aggr < 0.85) || (c.reloadT > 0 && d > 12))) { this.coverT = 1.6; this.cover = this.findCover(T); }
    if (this.cover && this.coverT > 0) { if (d2(c.x, c.z, this.cover.x, this.cover.z) > 0.8) this.steer(this.cover.x, this.cover.z, false, 1); else { k.crouch = true; } } else this.shuffle(dt, d);
    this.engage(dt, false);
  }
  shuffle(dt, d) {
    const c = this.c, k = c.cmd, r = this.r, T = this.target, w = c.weapon; this.strafeT -= dt; if (this.strafeT <= 0) { this.strafeT = r.r(0.35, 1.1) + (1 - this.skill) * 0.7; this.strafe = r.chance(0.12 + (1 - this.skill) * 0.25) ? 0 : r.chance(0.5) ? 1 : -1; if (this.skill > 0.35 && d < 22 && r.chance(0.28)) k.jump = true; }
    let f = 0; if (w && d) { const [a, b] = w.bot, want = clamp(a + (b - a) * (0.32 + this.s.range * 0.22), a, b); if (d > want + 4) f = 1; else if (d < want - 4) f = -0.8; if (d > 60 && this.s.range > 0.5) f = 0; } const ty = T ? yawTo(T.x - c.x, T.z - c.z) : this.yaw, a = wrapA(ty - this.yaw), sx = this.strafe, mx = sx * Math.cos(a) - f * Math.sin(a), mz = f * Math.cos(a) + sx * Math.sin(a), px = c.x + (Math.cos(this.yaw) * mx - Math.sin(this.yaw) * mz) * 1.6, pz = c.z + (-Math.sin(this.yaw) * mx - Math.cos(this.yaw) * mz) * 1.6;
    if (c.y - this.m.terrain.height(c.x, c.z) < 1.5 && this.m.nav.blocked(px, pz)) { this.strafe = -this.strafe; k.mx = -mx * 0.6; k.mz = 0; return; } k.mx = mx; k.mz = mz; if (d > 55 && this.strafe === 0) k.crouch = true;
  }
  /** Aim with human-like error and fire when the sights settle. */
  engage(dt, moving) {
    const T = this.target, c = this.c, k = c.cmd, w = c.weapon, m = this.m, r = this.r, o = T.c; if (!w || !T.vis) return; this.onT += dt; const d = Math.max(1, T.d), diff = o.isPlayer ? m.diff.aim : 1 + m.pace * 3.2;
    let lead = w.speed ? d / w.speed : 0.03, tx = o.x + o.vx * lead, ty = o.y + o.h * (this.skill > 0.7 && !w.radius ? 0.78 : 0.6), tz = o.z + o.vz * lead; if (w.projectile === 'rocket') ty = o.y + 0.4; if (w.drop) ty += 0.5 * w.drop * lead * lead - (w.projectile === 'grenade' ? 3 * lead : 0);
    // Error shrinks while tracking and grows with target / own motion
    const e = this.err; e.t -= dt; const own = c.moveSpeed / 8, tan = Math.hypot(o.vx, o.vz) / 8, mag = (0.013 + (1 - this.skill) * 0.034) * diff * (1 + 2.6 * Math.exp(-this.onT * (1.3 + this.skill * 1.7))) * (1 + tan * 0.8 + own * 0.4 + (o.grounded ? 0 : 0.5)) * (w.pellets ? 1.25 : 1); if (e.t <= 0) { e.t = r.r(0.15, 0.4); e.tx = r.gauss() * mag; e.ty = r.gauss() * mag * 0.7; } e.x = damp(e.x, e.tx, 7, dt); e.y = damp(e.y, e.ty, 7, dt);
    const dx = tx - c.x, dz = tz - c.z, h = Math.hypot(dx, dz) || 1, ay = yawTo(dx, dz), ap = Math.atan2(ty - c.eye, h); this.turn(ay + e.x, ap + e.y, 6 + this.skill * 9);
    k.ads = !moving && d > 11 && !w.pellets; const off = Math.hypot(wrapA(ay - this.yaw), ap - this.pitch), tol = Math.max(0.42 / d, 0.012) * (w.scope ? 1.1 : w.pellets ? 1.8 : 2) + mag * 0.9;
    this.burstT -= dt; this.pauseT -= dt; if (off < tol && this.onT > (0.16 + (1 - this.skill) * 0.3) * m.diff.react && this.pauseT <= 0) { if (w.scope && this.onT < 0.55) return; k.fire = true; if (!w.auto) { if (c.fireT <= 0) { k.fireP = true; if (w.rps > 3) this.pauseT = 0.09 + (1 - this.skill) * 0.12; } } else if (d > 25 && this.burstT <= 0) { this.burstT = r.r(0.5, 1); this.pauseT = r.r(0.12, 0.35); } if (d > w.bot[1] * 2) k.fire = k.fireP = false; } o.lastSeenBy = c;
  }
  findCover(T) { const c = this.c, m = this.m, r = this.r; let b = null, bd = 1e9; for (let i = 0; i < 9; i++) { const a = r.r(0, 6.28), d = r.r(2, 10), x = c.x + Math.cos(a) * d, z = c.z + Math.sin(a) * d; if (m.nav.blocked(x, z) || !m.nav.clear(c.x, c.z, x, z)) continue; const y = m.terrain.height(x, z); if (Math.abs(y - c.y) > 3) continue; if (!m.world.los(T.x, T.y + 1.5, T.z, x, y + 1.2, z) && d < bd) { bd = d; b = { x, z }; } } return b; }
  tryFrag(T, d) { const c = this.c, k = c.cmd; if (this.fragCd > 0 || d < 9 || d > 34 || c.useT > 0) return false; const i = c.slots.findIndex((s) => s && s.id === 'frag'); if (i < 0) return false; if (T.vis && !this.r.chance(0.02 + this.skill * 0.03)) return false; this.combo = { type: 'frag', slot: i, t: 1.6, x: T.x, y: T.y, z: T.z, d }; this.fragCd = this.r.r(9, 18); return true; }
  breach(T, d) { const c = this.c, k = c.cmd, m = this.m, w = c.weapon; if (!w || d > 40 || c.reloadT > 0) return; const D = { x: T.x - c.x, y: T.y + 1.1 - c.eye, z: T.z - c.z }, l = Math.hypot(D.x, D.y, D.z), r = m.world.ray(c.x, c.eye, c.z, D.x / l, D.y / l, D.z / l, l, 0, null, {}); if (r.s && r.s.o && r.s.o.build && r.s.o.build.owner !== c && this.now - T.t < 5) { this.turn(yawTo(D.x, D.z), Math.asin(D.y / l), 8); if (Math.abs(wrapA(this.wy - this.yaw)) < 0.1) { k.fire = true; if (!w.auto && c.fireT <= 0) k.fireP = true; k.mx = k.mz = 0; } } }
  boxUp() { this.buildCd = 9; this.combo = { type: 'box', step: 0, t: 2, yaw: Math.round(this.yaw / 1.5708) * 1.5708 }; }
  /** Short scripted sequences: walls, forts, boxes, ramp rushes, grenades, breaking obstacles. */
  runCombo(dt) {
    const q = this.combo, c = this.c, k = c.cmd, m = this.m, B = m.build; q.t -= dt; q.cd = (q.cd || 0) - dt; if (q.t <= 0) { this.combo = null; if (c.build) k.sel = Math.max(0, this.bestWeapon(20)); return; } const gap = 0.16 + (1 - this.skill) * 0.16; c.buildMat = MAT_KEYS.reduce((a, b) => (c.mats[b] > c.mats[a] ? b : a), 'timber');
    switch (q.type) {
      case 'wall': this.turn(q.yaw, 0, 12); if (q.cd <= 0) { B.place(c, 'wall', q.yaw, 0); this.combo = null; } break;
      case 'fort': this.turn(q.yaw, 0.1, 12); if (q.cd <= 0) { q.cd = gap; if (q.step === 0) B.place(c, 'wall', q.yaw, 0); else { B.place(c, 'ramp', q.yaw, 0); this.combo = { type: 'climb', t: 0.7, yaw: q.yaw }; return; } q.step++; } break;
      case 'climb': this.turn(q.yaw, 0, 10); k.mz = 1; break;
      case 'box': if (q.cd <= 0) { q.cd = gap; if (q.step < 4) { const y = q.yaw + q.step * 1.5708; this.turn(y, 0, 14); B.place(c, 'wall', y, 0); q.step++; } else { B.place(c, 'roof', q.yaw, 0); this.combo = null; this.thinkT = 0; } } break;
      case 'rush': this.turn(q.yaw, 0.2, 10); k.mz = 1; k.sprint = true; if (q.cd <= 0) { q.cd = 0.42; if (c.matCount() < 10 || q.step > 5) { this.combo = null; break; } B.place(c, 'ramp', q.yaw, 0); if (this.skill > 0.7) B.place(c, 'wall', q.yaw, 0); q.step++; } break;
      case 'frag': { if (c.sel !== q.slot) { if (!c.slots[q.slot] || c.slots[q.slot].id !== 'frag') { this.combo = null; break; } k.sel = q.slot; } const dx = q.x - c.x, dz = q.z - c.z, a = clamp((q.d - 8) * 0.014 + (q.y - c.y) * 0.02, -0.2, 0.7); this.turn(yawTo(dx, dz), a, 9); if (c.sel === q.slot && c.swapT <= 0 && c.useT <= 0 && Math.abs(wrapA(this.wy - this.yaw)) < 0.12) { if (q.thrown) { this.combo = null; break; } k.fireP = true; q.thrown = true; q.t = 0.7; } break; }
      case 'break': { if (!q.o.alive) { this.combo = null; this.path = null; break; } if (c.sel !== -1) k.sel = -1; const s = q.o.solids[0], x = clamp(c.x, s.x0, s.x1), z = clamp(c.z, s.z0, s.z1); this.turn(yawTo(x - c.x, z - c.z), clamp(Math.atan2(clamp(c.eye - 0.5, s.y0, s.y1) - c.eye, 1), -0.9, 0.5), 9); if (Math.abs(wrapA(this.wy - this.yaw)) < 0.4) k.fire = true; if (this.target && this.target.vis) this.combo = null; break; }
    }
  }
  apply(dt) {
    const k = this.c.cmd; if (this.jig) { this.jig.t -= dt; k.mx = this.jig.a; k.mz = 0.3; if (this.jig.t <= 0) this.jig = null; } if (this.sweepT > 0 && !(this.target && this.target.vis) && this.lookYaw !== null) { this.sweepT -= dt; this.wy = this.lookYaw; this.wr = 9; }
    if (this.wy !== undefined) { const a = wrapA(this.wy - this.yaw), mx = (this.wr || 7) * dt; this.yaw = wrapA(this.yaw + clamp(a * Math.min(1, dt * 14), -mx, mx)); this.pitch += clamp((this.wp - this.pitch) * Math.min(1, dt * 14), -mx, mx); } k.yaw = this.yaw; k.pitch = this.pitch; if (this.c.swim) { k.jump = false; }
  }
}
