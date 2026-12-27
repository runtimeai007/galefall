// Shared character simulation. Players and bots both drive it through a `cmd` struct,
// so every competitor obeys identical movement, weapon and building rules.
import { PHYS, WEAPONS, ITEMS, TOOL, AMMO, MATS, MAT_KEYS, BUILD } from './config.js';
import { clamp, damp, dirFrom } from '../core/util.js';

export const newCmd = () => ({ mx: 0, mz: 0, yaw: 0, pitch: 0, jump: false, sprint: false, crouch: false, ads: false, fire: false, fireP: false, reload: false, sel: null, build: undefined, mat: null, edit: false, aim: null, dive: false });
let NID = 1;
export class Character {
  constructor(name, opts = {}) {
    Object.assign(this, {
      id: NID++, name, isPlayer: false, bot: null, outfit: 0, glider: 0, toolSkin: 0,
      x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, h: PHYS.height, yaw: 0, pitch: 0, grounded: false, swim: false, sliding: false,
      hp: 100, sh: 0, alive: true, mode: 'ship', crouch: false, sprint: false, ads: false, moveSpeed: 0,
      slots: [null, null, null, null, null], sel: -1, lastWeapon: 0, ammo: { light: 0, medium: 0, shells: 0, heavy: 0, rockets: 0 }, mats: { timber: 0, stone: 0, alloy: 0 },
      build: null, buildMat: 'timber', buildT: 0, bloom: 0, fireT: 0, burst: 0, reloadT: 0, reloadDur: 0, useT: 0, useDur: 0, swapT: 0, swingT: 0, swingHit: false, airT: 0, stepAcc: 0, coyote: 0,
      stats: { elims: 0, dmg: 0, taken: 0, shots: 0, hits: 0, heads: 0, built: 0, harvested: 0, opened: 0, healed: 0, dist: 0, longest: 0, time: 0 }, lastBy: null, lastByT: -99, lastDmgT: -99, stormed: false, place: 0,
      cmd: newCmd(),
    }, opts);
  }
  get eye() { return this.y + (this.crouch ? PHYS.crouchEye : this.swim ? 1.3 : PHYS.eye); }
  get held() { return this.sel >= 0 ? this.slots[this.sel] : null; }
  get weapon() { const h = this.held; return h && h.kind === 'weapon' ? WEAPONS[h.id] : null; }
  get spread() { const w = this.weapon; if (!w) return 0; let s = this.ads ? w.ads : w.hip; const mv = clamp(this.moveSpeed / PHYS.sprint, 0, 1); s += (this.ads ? 0.5 : 1.2) * mv * (w.pellets ? 0.25 : 1); if (!this.grounded) s += w.scope ? 3 : 1.6; if (this.crouch && mv < 0.1) s *= 0.75; return s + this.bloom; }
  matCount() { return this.mats.timber + this.mats.stone + this.mats.alloy; }
}

export function updateCharacter(m, c, dt) {
  const k = c.cmd; c.stats.time += dt; if (!c.alive) return;
  c.yaw = k.yaw; c.pitch = clamp(k.pitch, -1.45, 1.45);
  if (c.mode === 'ship') { const s = m.ship; c.x = s.x; c.y = s.y - 3; c.z = s.z; c.vx = s.vx; c.vz = s.vz; c.vy = 0; if (k.jump && s.canJump) m.leaveShip(c); return; }
  if (c.mode === 'fall' || c.mode === 'glide') return updateAir(m, c, dt);

  // ---- locomotion ----
  if (k.crouch && !c.crouch) { c.crouch = true; c.h = PHYS.crouchHeight; } else if (!k.crouch && c.crouch && m.world.free(c.x, c.y, c.z, 0.3, PHYS.height)) { c.crouch = false; c.h = PHYS.height; }
  const l = Math.hypot(k.mx, k.mz), mx = l > 1 ? k.mx / l : k.mx, mz = l > 1 ? k.mz / l : k.mz, using = c.useT > 0;
  c.ads = k.ads && !c.build && !!c.weapon && c.reloadT <= 0 && !c.swim; let w = c.weapon;
  c.sprint = k.sprint && mz > 0.35 && !c.crouch && !c.ads && !using && !c.swim && c.fireT <= 0.02;
  let sp = c.swim ? PHYS.swim : c.crouch ? PHYS.crouch : c.ads ? PHYS.ads : c.sprint ? PHYS.sprint : PHYS.walk; if (using) sp *= 0.5; if (!c.sprint && mz < 0) sp *= 0.85; if (w && w.scope && c.ads) sp *= 0.7;
  const s = Math.sin(c.yaw), q = Math.cos(c.yaw), tx = (mx * q - mz * s) * sp, tz = (-mx * s - mz * q) * sp, a = (c.grounded ? PHYS.accel : PHYS.airAccel) * dt;
  const dx = tx - c.vx, dz = tz - c.vz, d = Math.hypot(dx, dz); if (d > a) { c.vx += (dx / d) * a; c.vz += (dz / d) * a; } else { c.vx = tx; c.vz = tz; }
  c.coyote = c.grounded ? 0.12 : c.coyote - dt; c.jumpBuf = k.jump ? 0.12 : (c.jumpBuf || 0) - dt;
  if (c.jumpBuf > 0 && c.coyote > 0 && !c.sliding && !c.swim) { c.vy = PHYS.jump; c.grounded = false; c.coyote = 0; c.jumpBuf = 0; m.emit('jump', c); } else if (k.jump && c.swim) c.vy = 5;
  c.vy = Math.max(c.vy - PHYS.gravity * dt, -48);
  const ox = c.x, oz = c.z, impact = m.world.move(c, dt), mv = Math.hypot(c.x - ox, c.z - oz); c.stats.dist += mv; c.moveSpeed = damp(c.moveSpeed, mv / dt, 14, dt);
  c.airT = c.grounded ? 0 : c.airT + dt;
  if (impact > 5) { m.emit('land', { c, v: impact }); if (impact > 17) m.damage(c, Math.round((impact - 17) * 6), null, { fall: true }); }
  if (c.vy < -12 && c.canGlide && c.y - m.terrain.height(c.x, c.z) > 9) { c.mode = 'glide'; c.canGlide = false; m.emit('glide', c); return; } if (c.grounded) c.canGlide = false;
  if (c.grounded && !c.crouch) { c.stepAcc += mv; if (c.stepAcc > (c.sprint ? 2.5 : 1.85)) { c.stepAcc = 0; m.emit('step', c); if (c.moveSpeed > 4) m.noise(c.x, c.z, c.sprint ? 17 : 10, c, 0.4); } }
  m.checkVent(c);

  // ---- timers ----
  c.fireT = Math.max(0, c.fireT - dt); c.swapT = Math.max(0, c.swapT - dt); c.buildT = Math.max(0, c.buildT - dt); c.bloom = Math.max(0, c.bloom - (w ? w.bloomMax * 2.2 : 3) * dt);
  // ---- selection ----
  if (k.mat) { c.buildMat = k.mat; k.mat = null; }
  if (k.build !== undefined) { if (k.build !== c.build) { c.build = k.build; cancelUse(c); c.reloadT = 0; m.emit('buildmode', c); } k.build = undefined; }
  if (k.sel !== null) { const n = k.sel; k.sel = null; c.build = null; if (n !== c.sel && (n < 0 || c.slots[n])) selectSlot(m, c, n); }
  if (c.edit !== k.edit && k.edit) m.build.editFor(c); c.edit = k.edit;

  if (c.build) { if (k.fire && c.buildT <= 0) { c.buildT = BUILD.rate; if (m.build.place(c, c.build, c.yaw, c.pitch)) c.buildT = BUILD.rate; } k.fireP = false; return; }
  const h = c.held; w = c.weapon;
  if (c.sel < 0 || !h) return updateTool(m, c, k, dt);
  if (h.kind === 'item') {
    const it = ITEMS[h.id];
    if (c.useT > 0) { c.useT -= dt; if (c.useT <= 0) finishUse(m, c, h, it); } else if ((it.kind === 'heal' ? k.fireP : k.fireP) && c.swapT <= 0) { if (it.kind === 'heal' && !canUse(c, it)) m.emit('deny', { c, why: it.hp && !it.sh ? 'Health is already high enough' : 'Shield is already high enough' }); else { c.useT = c.useDur = it.time; m.emit('use', { c, it }); } } k.fireP = false; return;
  }
  // ---- weapon ----
  if (c.reloadT > 0) {
    c.reloadT -= dt;
    if (c.reloadT <= 0) {
      const need = w.mag - h.mag, n = Math.min(w.shellReload ? 1 : need, c.ammo[w.ammo]); h.mag += n; c.ammo[w.ammo] -= n; m.emit('reloaded', c);
      if (w.shellReload && h.mag < w.mag && c.ammo[w.ammo] > 0 && !k.fire) { c.reloadT = c.reloadDur = w.reload; m.emit('reload', c); }
    } else if (!(w.shellReload && h.mag > 0 && k.fireP)) { k.fireP = false; return; } else c.reloadT = 0;
  }
  if (c.burst > 0) { c.burstT -= dt; if (c.burstT <= 0) { if (h.mag > 0) m.combat.shoot(c, h, w); c.burst = h.mag > 0 ? c.burst - 1 : 0; c.burstT = w.burstGap; } k.fireP = false; return; }
  const want = w.auto ? k.fire : k.fireP;
  if (want && c.fireT <= 0 && c.swapT <= 0) { if (h.mag > 0) { c.fireT = 1 / w.rps; m.combat.shoot(c, h, w); if (w.burst) { c.burst = w.burst - 1; c.burstT = w.burstGap; } } else { if (c.ammo[w.ammo] > 0) startReload(m, c); else if (k.fireP) m.emit('dry', c); } }
  else if ((k.reload && h.mag < w.mag) || (h.mag === 0 && c.fireT <= 0.05)) startReload(m, c);
  k.fireP = false;
}
export function startReload(m, c) { const w = c.weapon, h = c.held; if (!w || c.reloadT > 0 || h.mag >= w.mag || c.ammo[w.ammo] <= 0) return; c.reloadT = c.reloadDur = w.reload * (1 - h.rar * 0.03); m.emit('reload', c); }
export function selectSlot(m, c, n) { cancelUse(c); c.reloadT = 0; c.burst = 0; c.bloom = 0; if (c.sel >= 0) c.lastWeapon = c.sel; c.sel = n; c.swapT = 0.32; m.emit('swap', c); }
export function cancelUse(c) { c.useT = 0; }
export function canUse(c, it) { return (it.hp && c.hp < it.cap) || (it.sh && c.sh < it.cap); }
function finishUse(m, c, h, it) {
  c.useT = 0;
  if (it.kind === 'heal') { const a = c.hp + c.sh; if (it.hp) c.hp = Math.max(c.hp, Math.min(it.cap, c.hp + it.hp)); if (it.sh) c.sh = Math.max(c.sh, Math.min(it.cap, c.sh + it.sh)); c.stats.healed += c.hp + c.sh - a; m.emit('healed', { c, it }); }
  else if (it.kind === 'throw') m.combat.throwFrag(c, it);
  else if (it.kind === 'updraft') { c.vy = 27; c.grounded = false; c.canGlide = true; m.emit('updraft', c); }
  if (--h.n <= 0) { c.slots[c.sel] = null; const i = c.slots.findIndex((s) => s && s.kind === 'weapon'); selectSlot(m, c, i); c.swapT = 0.15; }
}
function updateTool(m, c, k, dt) {
  if (c.swingT > 0) { const p = c.swingT; c.swingT -= dt; if (!c.swingHit && p > 0.3 && c.swingT <= 0.3) { c.swingHit = true; m.combat.swing(c); } } else if (k.fire && c.swapT <= 0) { c.swingT = 1 / TOOL.rps; c.swingHit = false; m.emit('swing', c); }
  k.fireP = false;
}
function updateAir(m, c, dt) {
  const k = c.cmd, g = m.world.floorAt(c.x, c.z, c.y + 0.5, 0.3), alt = c.y - Math.max(g, 0), l = Math.max(1, Math.hypot(k.mx, k.mz)), s = Math.sin(c.yaw), q = Math.cos(c.yaw), mx = k.mx / l, mz = k.mz / l;
  const fall = c.mode === 'fall', diving = fall && k.mz > 0.3 && c.pitch < -0.5, sp = fall ? (diving ? 14 : PHYS.freeSpeed) : PHYS.glideSpeed * (k.dive ? 0.6 : 1), tx = (mx * q - mz * s) * sp, tz = (-mx * s - mz * q) * sp;
  c.vx = damp(c.vx, tx, fall ? 1.3 : 2, dt); c.vz = damp(c.vz, tz, fall ? 1.3 : 2, dt); c.vy = damp(c.vy, fall ? -(diving ? PHYS.dive : PHYS.freefall) : k.dive ? -11 : -PHYS.glide, fall ? 1.1 : 3, dt); c.diving = diving; c.grounded = false; c.h = PHYS.height; c.crouch = c.sprint = c.ads = false;
  m.world.move(c, dt); c.moveSpeed = Math.hypot(c.vx, c.vz); c.airT += dt;
  if (fall && (alt < 58 || (k.jump && c.airT > 1.2 && alt < 160))) { c.mode = 'glide'; m.emit('glide', c); }
  if (c.grounded) { c.mode = 'ground'; c.vy = 0; m.emit('land', { c, v: 6 }); m.emit('touchdown', c); }
}
