// Turns input into the player's command struct: look, recoil, aim assist, building, interaction.
import { ITEMS, MAT_KEYS } from './sim/config.js';
import { clamp, wrapA, damp, d3 } from './core/util.js';

const DEG = Math.PI / 180, PIECES = ['wall', 'floor', 'ramp', 'roof'], O = {}, A = {}, MV = {};
export class PlayerControl {
  constructor(game) { this.g = game; this.yaw = 0; this.pitch = -0.15; this.piece = 'wall'; this.reset(); }
  reset() { this.crouch = false; this.sprint = false; this.adsT = false; this.rec = 0; this.kp = this.ky = 0; this.hold = 0; this.target = null; this.assist = null; this.at = 0; this.lockT = 0; this.turn = 0; }
  start(c, ship) { this.reset(); this.c = c; this.yaw = Math.atan2(-ship.dx, -ship.dz); this.pitch = -0.32; }
  look(dt, spectate = false) {
    const I = this.g.input, S = this.g.settings, gv = this.g.gv, c = this.c, ads = !spectate && c.ads, w = c.weapon, zoom = ads && w ? (gv.scoped ? 1 / w.zoom : 0.72) * S.adsSens : 1, inv = S.invertY ? -1 : 1;
    let dy = I.dx * 0.0022 * S.mouseSens * zoom, dp = I.dy * 0.0022 * S.mouseSens * zoom * inv;
    if (I.free) { const ex = I.mx < 0.04 ? -1 : I.mx > 0.96 ? 1 : 0; dy += ex * 1.9 * dt; } // free-look fallback: push against the screen edge to keep turning
    if (I.rx || I.ry) {
      const l = Math.hypot(I.rx, I.ry), k = Math.pow(l, S.curve) / (l || 1); this.turn = l > 0.94 ? Math.min(1, this.turn + dt * 2.2) : 0; const boost = ads ? 1 : 1 + this.turn * 0.55; let sl = 1; if (this.assist && S.aimAssist > 0) sl = 1 - 0.5 * S.aimAssist * this.assist.k;
      dy += I.rx * k * 3.3 * S.padSensX * zoom * boost * sl * dt; dp += I.ry * k * 2.3 * S.padSensY * zoom * sl * dt * inv;
    }
    if (!spectate) this.aimAssist(dt, I, S);
    // Recoil is applied quickly, then most of it settles back when the trigger is released
    const K = gv.kick; this.kp += K.p; this.ky += K.y; K.p = K.y = 0; const a = 1 - Math.exp(-28 * dt), rk = c.crouch ? 0.8 : 1, ap = this.kp * a * rk, ay = this.ky * a * rk; this.kp -= this.kp * a; this.ky -= this.ky * a; this.rec += ap; dy += ay * DEG; this.pitch += ap * DEG;
    if (dp > 0) this.rec = Math.max(0, this.rec - dp / DEG); if (!I.down('fire') || c.reloadT > 0) { const r = this.rec * (1 - Math.exp(-6 * dt)); this.rec -= r; this.pitch -= r * DEG * 0.75; }
    this.yaw = wrapA(this.yaw - dy); this.pitch = clamp(this.pitch - dp, -1.42, 1.42);
  }
  /** Optional, controller only: slows the stick near an opponent and follows part of their movement. */
  aimAssist(dt, I, S) {
    const c = this.c, m = this.g.match, w = c.weapon; if (I.device !== 'pad' || !(S.aimAssist > 0) || !w || c.build || c.mode !== 'ground') { this.assist = null; return; }
    this.at -= dt; if (this.at <= 0) { this.at = 0.07; let best = null, bs = c.ads ? 5.5 : 7; const max = Math.min(w.scope ? 170 : 85, w.range); for (const t of m.chars) { if (t === c || !t.alive || t.mode !== 'ground') continue; const d = d3(t.x, t.y, t.z, c.x, c.y, c.z); if (d > max || d < 1.2) continue; const b = this.bearing(t, A), ang = Math.hypot(wrapA(b.yaw - this.yaw), b.pitch - this.pitch) / DEG; if (ang < bs && m.world.los(c.x, c.eye, c.z, t.x, t.y + 1.2, t.z)) { bs = ang; best = t; } } if (!best) this.assist = null; else if (!this.assist || this.assist.t !== best) { const b = this.bearing(best, {}); this.assist = { t: best, yaw: b.yaw, pitch: b.pitch, k: 0 }; } if (best) this.assist.k = clamp(1.3 - bs / (c.ads ? 5 : 6.5), 0, 1); }
    const q = this.assist; if (!q) return; const b = this.bearing(q.t, A), dy = wrapA(b.yaw - q.yaw), dp = b.pitch - q.pitch; q.yaw = b.yaw; q.pitch = b.pitch; const active = c.ads || c.moveSpeed > 1 || Math.abs(I.rx) + Math.abs(I.ry) > 0.1; if (active && Math.abs(dy) < 0.2) { const k = 0.5 * S.aimAssist * q.k; this.yaw = wrapA(this.yaw + dy * k); this.pitch += dp * k * 0.6; }
  }
  bearing(t, o) { const p = this.g.gv.cam.position, dx = t.x - p.x, dy = t.y + 1.15 - p.y, dz = t.z - p.z; o.yaw = Math.atan2(-dx, -dz); o.pitch = Math.atan2(dy, Math.hypot(dx, dz)); return o; }
  setBuild(p) { const c = this.c; if (p) this.piece = p; c.cmd.build = p; this.adsT = false; }
  cycleMat() { const c = this.c, n = MAT_KEYS.length; let i = MAT_KEYS.indexOf(c.buildMat); for (let k = 0; k < n; k++) { i = (i + 1) % n; if (c.mats[MAT_KEYS[i]] >= 10) break; } c.cmd.mat = MAT_KEYS[i]; this.g.audio.ui('tick'); }
  cycleSlot(d) { const c = this.c; let i = c.sel; for (let k = 0; k < 6; k++) { i += d; if (i > 4) i = -1; if (i < -1) i = 4; if (i === -1 || c.slots[i]) break; } if (i !== c.sel) c.cmd.sel = i; }
  quickHeal() { const c = this.c, o = ['medkit', 'bandage', 'battery', 'cell', 'tonic']; let best = -1, bs = -1; for (let i = 0; i < 5; i++) { const s = c.slots[i]; if (!s || s.kind !== 'item') continue; const it = ITEMS[s.id]; if (it.kind !== 'heal') continue; const need = (it.hp && c.hp < it.cap ? 100 - c.hp : 0) * (c.hp < 60 ? 1.6 : 0.7) + (it.sh && c.sh < it.cap ? 100 - c.sh : 0) * 0.8 - o.indexOf(s.id) * 2 - it.time; if (need > bs && ((it.hp && c.hp < it.cap) || (it.sh && c.sh < it.cap))) { bs = need; best = i; } } if (best < 0) { this.g.hud.toast('Nothing to heal with right now'); this.g.audio.ui('deny'); return; } if (c.sel !== best) c.cmd.sel = best; this.autoUse = 0.36; this.healing = true; }
  /** Fill the command struct for this frame. `ui` true while a panel (map, inventory) is open. */
  command(dt, ui) {
    const g = this.g, I = g.input, S = g.settings, c = this.c, k = c.cmd, m = g.match, ground = c.mode === 'ground', H = (a) => !ui && I.hit(a), D = (a) => !ui && I.down(a); I.move(MV); const freeze = ui && I.device === 'pad'; k.mx = freeze ? 0 : MV.x; k.mz = freeze ? 0 : MV.y; k.yaw = this.yaw; k.pitch = this.pitch;
    k.jump = H('jump') || (c.swim && D('jump')); k.dive = D('crouch') && !ground; const building = !!c.build;
    // Stances
    if (S.sprintMode === 'always') this.sprint = !I.down('crouch') && k.mz > 0.4 && !D('ads'); else if (S.sprintMode === 'toggle' || I.device === 'pad') { if (H('sprint')) this.sprint = !this.sprint; if (Math.hypot(k.mx, k.mz) < 0.25) this.sprint = false; if (I.device === 'key' && S.sprintMode === 'hold') this.sprint = I.down('sprint'); } else this.sprint = I.down('sprint');
    if (S.crouchMode === 'hold' && I.device === 'key') this.crouch = I.down('crouch'); else if (H('crouch') && ground) this.crouch = !this.crouch; if (k.jump || (this.sprint && k.mz > 0.4 && ground && c.grounded && H('sprint'))) this.crouch = false; if (!ground) this.crouch = false; k.sprint = this.sprint; k.crouch = this.crouch;
    if (this.g.over || !c.alive) { k.mx = k.mz = 0; k.fire = k.fireP = false; return; }
    this.interact(dt, ui); if (!ground) { k.fire = k.fireP = k.ads = false; g.gv.builds.showGhost(null); return; }
    // Direct piece keys and build toggle
    for (const p of PIECES) if (!ui && I.keyHit(p)) this.setBuild(c.build === p ? null : p); if (H('build')) this.setBuild(building ? null : this.piece); if (H('edit')) { k.edit = true; } else k.edit = false;
    if (building) {
      if (I.device === 'pad') { // pad: every trigger and bumper is a piece, hold to keep placing
        let f = null; for (const [a, p] of [['fire', 'wall'], ['ads', 'ramp'], ['next', 'floor'], ['prev', 'roof']]) { if (!ui && I.padHit(a)) { this.setBuild(p); this.padPiece = a; } if (!ui && I.padDown(a) && this.padPiece === a) f = p; } k.fire = !!f; if (H('tool')) this.cycleMat(); if (H('interact') && !this.target) k.edit = true;
      } else { for (let i = 0; i < 4; i++) if (H('slot' + (i + 1))) this.setBuild(PIECES[i]); const ix = PIECES.indexOf(c.build); if (H('next')) this.setBuild(PIECES[(ix + 1) % 4]); if (H('prev')) this.setBuild(PIECES[(ix + 3) % 4]); if (H('ads')) this.cycleMat(); k.fire = D('fire'); if (H('tool')) { this.setBuild(null); k.sel = -1; } }
      k.fireP = false; k.ads = false; k.reload = false; const type = k.build === undefined ? c.build : k.build; g.gv.builds.showGhost(type ? (this.plan = m.build.plan(c, type, this.yaw, this.pitch)) : null);
    } else {
      g.gv.builds.showGhost(null); this.plan = null; for (let i = 0; i < 5; i++) if (H('slot' + (i + 1))) { if (c.slots[i]) k.sel = i; else g.audio.ui('deny'); } if (H('next')) this.cycleSlot(1); if (H('prev')) this.cycleSlot(-1); if (H('tool')) k.sel = c.sel === -1 && c.slots[c.lastWeapon] ? c.lastWeapon : -1; if (H('heal')) this.quickHeal();
      k.fire = D('fire'); if (H('fire')) k.fireP = true; if (this.autoUse > 0) { this.autoUse -= dt; if (this.autoUse <= 0) { k.fireP = true; } }
      if (S.adsMode === 'toggle') { if (H('ads')) this.adsT = !this.adsT; if (!c.weapon || k.sel !== null) this.adsT = false; k.ads = this.adsT; } else k.ads = D('ads'); k.reload = H('reload') || (H('interact') && I.device === 'pad' && !this.target);
      if (c.useT > 0 && (H('fire') || k.reload)) { c.useT = 0; k.fireP = false; }
    }
  }
  interact(dt, ui) {
    const g = this.g, I = g.input, m = g.match, c = this.c; if (c.mode !== 'ground' || c.useT > 0) { this.target = null; this.hold = 0; return; } const t = m.loot.target(c); if (!t || !this.target || t.e !== this.target.e) this.hold = 0; this.target = t; if (!t || ui) { this.hold = 0; return; }
    if (t.type === 'chest') { if (I.down('interact') && !this.block) { this.hold += dt / 0.4; if (this.hold >= 1) { this.hold = 0; this.block = true; m.loot.open(c, t.e); } } else this.hold = 0; } else if (I.hit('interact')) { this.block = true; m.loot.take(c, t.e); } if (!I.down('interact')) this.block = false;
  }
  aim() { const c = this.c, gv = this.g.gv; gv.aimPoint(c, O); this.look3 = O; const a = c.cmd.aim || (c.cmd.aim = {}); a.x = O.x; a.y = O.y; a.z = O.z; return O; }
}
