// Match orchestrator: owns every gameplay system and the rules that connect them.
import { Bus, RNG, clamp, d2 } from '../core/util.js';
import { Character, updateCharacter } from './character.js';
import { Combat } from './combat.js';
import { Building } from './building.js';
import { Loot } from './loot.js';
import { Storm } from './storm.js';
import { Bot } from './bot.js';
import { DIFFICULTY, STORM } from './config.js';

const NAMES = 'Moss Brindle Tully Quill Hazel Orrin Pike Juno Sable Wren Bexley Corvin Dahlia Ember Fenn Greta Holt Ines Jasper Kit Lark Milo Nova Odette Pax Quincy Rook Sorrel Thane Umber Vesper Willa Xan Yarrow Zeke Alder Birdie Cass Dorian Echo Flint Gale Huxley Iris Joss Knox Linden Marlow Nix Otis Perrin Rowan Sage Teagan Vance Wilder Ziggy'.split(' ');
const TAGS = ['', '', '', '', 'Six', 'X', 'Jr', '77', 'Prime', 'Fox', 'Zero', '_', 'TheTall', 'Grit', 'Volt', '404'];

export class Match extends Bus {
  /** env: {terrain, world, nav, map} persistent island. opts: {bots, difficulty, seed, player, stormSpeed, weather} */
  constructor(env, opts) {
    super(); Object.assign(this, env); this.opts = opts; this.rng = new RNG(opts.seed ?? (Math.random() * 1e9) | 0); this.diff = DIFFICULTY[opts.difficulty || 'standard']; this.time = 0; this.dead = []; this.timers = []; this.chars = []; this.over = false; this.pathBudget = 0; this.visibility = 1; this.dropCount = new Map(); this.winner = null; this.elimLog = [];
    this.combat = new Combat(this); this.build = new Building(this); this.loot = new Loot(this, env.map); this.storm = new Storm(this, opts.stormSpeed || 1);
    const names = this.rng.shuffle(NAMES.slice()); if (opts.player) { const p = (this.player = new Character(opts.player.name || 'You', { isPlayer: true, outfit: opts.player.outfit || 0, glider: opts.player.glider || 0, toolSkin: opts.player.toolSkin || 0 })); this.chars.push(p); }
    this.bots = []; for (let i = 0; i < opts.bots; i++) { const c = new Character(names[i % names.length] + (i >= names.length ? i : '') + this.rng.pick(TAGS), { outfit: this.rng.i(0, 11), glider: this.rng.i(0, 5), toolSkin: this.rng.i(0, 4) }); this.chars.push(c); this.bots.push(new Bot(this, c, i)); }
    this.total = this.alive = this.chars.length; this.initShip(); this.dropsLeft = [1, 2, 3];
  }
  initShip() { const r = this.rng, a = r.r(0, 6.283), off = r.r(-90, 90), dx = Math.cos(a), dz = Math.sin(a), L = 1150; this.ship = { dx, dz, x0: -dx * L * 0.5 - dz * off, z0: -dz * L * 0.5 + dx * off, len: L, speed: 48, t: 0, y: 205, x: 0, z: 0, vx: dx * 48, vz: dz * 48, canJump: false, active: true }; this.moveShip(0); }
  moveShip(dt) { const s = this.ship; s.t += s.speed * dt; s.x = s.x0 + s.dx * s.t; s.z = s.z0 + s.dz * s.t; s.canJump = s.t > s.len * 0.1; if (s.t > s.len * 0.9) for (const c of this.chars) if (c.alive && c.mode === 'ship') this.leaveShip(c); if (s.t > s.len * 1.6) s.active = false; if (!this.storm.active && s.t > s.len * 0.75) this.storm.start(); }
  leaveShip(c) { c.mode = 'fall'; c.airT = 0; c.vy = -4; c.vx *= 0.5; c.vz *= 0.5; this.emit('jumpShip', c); }
  later(t, fn) { this.timers.push([this.time + t, fn]); }
  noise(x, z, r, by, loud) { if (by) by.shotT = loud >= 1 ? this.time : by.shotT; for (const b of this.bots) if (b.c.alive && b.c !== by && Math.abs(b.c.x - x) < r && Math.abs(b.c.z - z) < r && d2(b.c.x, b.c.z, x, z) < r) b.hear(x, z, by, loud); }
  checkVent(c) { if (!c.grounded) return; for (const v of this.map.vents) if (Math.abs(c.x - v.x) < 1.7 && Math.abs(c.z - v.z) < 1.7 && Math.abs(c.y - v.y) < 1.5) { c.vy = 30; c.grounded = false; c.canGlide = true; this.emit('vent', { c, v }); return; } }
  damage(t, amt, by, info = {}) {
    if (!t.alive || this.over || amt <= 0) return; if (by && by !== t && by.bot && t.isPlayer) amt *= this.diff.dmg; if (t.god) return; amt = Math.max(1, Math.round(amt)); let sh = 0; if (!info.storm && !info.fall) { sh = Math.min(t.sh, amt); t.sh -= sh; } const hp = Math.min(t.hp, amt - sh), broke = sh > 0 && t.sh <= 0; t.hp -= hp; if (t.hp < 0.5) t.hp = 0; t.stats.taken += sh + hp; t.lastDmgT = this.time;
    if (by && by !== t) { by.stats.dmg += sh + hp; t.lastBy = by; t.lastByT = this.time; if (info.head) by.stats.heads++; } if (t.bot) t.bot.onHurt(by, sh + hp); if (t.useT > 0 && !info.storm && t.isPlayer === false && t.hp > 0 && this.rng.chance(0.3)) t.useT = 0;
    this.emit('damage', { t, by, amt: sh + hp, sh, hp, broke, ...info }); if (t.hp <= 0) this.eliminate(t, by && by !== t ? by : this.time - t.lastByT < 14 ? t.lastBy : null, info);
  }
  eliminate(t, by, info) {
    t.alive = false; t.hp = 0; t.place = this.alive; this.alive--; if (by && by.alive) { by.stats.elims++; by.stats.longest = Math.max(by.stats.longest, info.d || 0); } t.killer = by; this.loot.dropAll(t); const e = { t, by, info, place: t.place, time: this.time }; this.elimLog.push(e); this.emit('elim', e); this.checkEnd();
  }
  checkEnd() { if (this.over || this.alive > 1) return; this.over = true; this.winner = this.chars.find((c) => c.alive) || this.elimLog[this.elimLog.length - 1].t; this.winner.place = 1; this.emit('over', { winner: this.winner }); }
  tick(dt) {
    this.time += dt; this.pathBudget = 3; this.updatePace(dt); for (let i = this.timers.length - 1; i >= 0; i--) if (this.timers[i][0] <= this.time) { const f = this.timers[i][1]; this.timers.splice(i, 1); f(); }
    if (this.ship.active) this.moveShip(dt); const n = this.bots.length, o = (this.bo = ((this.bo || 0) + 1) % Math.max(1, n)); for (let i = 0; i < n; i++) this.bots[(i + o) % n].update(dt); for (const c of this.chars) updateCharacter(this, c, dt);
    this.combat.update(dt); this.build.update(dt); this.loot.update(dt); if (!this.over) this.storm.update(dt);
    const S = this.storm; if (S.active && S.state === 'shrink' && this.dropsLeft.includes(S.phase) && S.t < S.dur * 0.8) { this.dropsLeft.splice(this.dropsLeft.indexOf(S.phase), 1); for (let i = 0; i < 20; i++) { const a = this.rng.r(0, 6.28), d = this.rng.f() * S.nr * 0.75, x = S.nx + Math.cos(a) * d, z = S.nz + Math.sin(a) * d; if (this.terrain.height(x, z) > 1 && this.terrain.slope(x, z) < 0.5) { this.loot.callDrop(x, z); break; } } }
  }
  /** Pacing director: 0..1, how far the field is ahead of the intended elimination curve. Only bot-vs-bot fights use it. */
  updatePace() { const s = this.storm.k, C = [[0, 1], [50 * s, 0.93], [110 * s, 0.76], [190 * s, 0.56], [270 * s, 0.4], [350 * s, 0.27], [420 * s, 0.17], [500 * s, 0.07], [560 * s, 0]]; let i = 0; while (i < C.length - 2 && this.time > C[i + 1][0]) i++; const t = clamp((this.time - C[i][0]) / (C[i + 1][0] - C[i][0]), 0, 1), want = (C[i][1] + (C[i + 1][1] - C[i][1]) * t) * this.total; this.pace = clamp((want - this.alive) / (this.total * 0.1) + 0.35, 0, 1); }
  /** Restore the persistent island after a match. */
  dispose() { for (const o of this.dead) this.world.revive(o); for (const p of this.build.pieces.slice()) this.world.drop(p); for (const h of this.loot.chests) this.world.drop(h.o); for (const h of this.loot.drops) if (h.o) this.world.drop(h.o); for (const o of this.world.objs) if (o.maxHp !== undefined && o.hp !== o.maxHp) o.hp = o.maxHp; this.dead.length = 0; this.m.clear(); }
}
