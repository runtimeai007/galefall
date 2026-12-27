// The Gale: a shrinking safe zone that paces the match.
import { STORM } from './config.js';
import { lerp, d2 } from '../core/util.js';
export class Storm {
  constructor(m, speed = 1) { this.m = m; this.k = 1 / speed; this.phase = 0; this.state = 'wait'; this.x = 0; this.z = 0; this.r = 640; this.t = STORM[0].wait * this.k; this.dps = STORM[0].dps; this.active = false; this.tick = 0; this.warned = false; this.pick(); }
  pick() { // next circle: fully inside the current one, on walkable land
    const p = STORM[this.phase], rng = this.m.rng, T = this.m.terrain; this.nr = p.r; let best = null, bs = -1e9; const max = Math.min(this.r - p.r, this.phase === 0 ? 175 : 1e9) * 0.92;
    for (let i = 0; i < 50; i++) { const a = rng.r(0, 6.283), d = Math.sqrt(rng.f()) * max, x = this.x + Math.cos(a) * d, z = this.z + Math.sin(a) * d, h = T.height(x, z); let land = 0; for (let q = 0; q < 8; q++) land += T.height(x + Math.cos(q * 0.785) * p.r * 0.7, z + Math.sin(q * 0.785) * p.r * 0.7) > 1 ? 1 : 0; const s = land + (h > 2 ? 4 : -9) - (p.r < 120 ? T.slope(x, z) * 9 + (h > 45 ? 4 : 0) : 0) + rng.f() * 2; if (s > bs) { bs = s; best = [x, z]; } } [this.nx, this.nz] = best;
  }
  start() { this.active = true; this.m.emit('zone', { kind: 'reveal', s: this }); }
  /** Seconds until the current step ends. */
  get timer() { return this.t; }
  outside(x, z, pad = 0) { return d2(x, z, this.x, this.z) > this.r - pad; }
  update(dt) {
    if (!this.active) return; const p = STORM[this.phase]; this.t -= dt;
    if (this.state === 'wait') { if (!this.warned && this.t < 15) { this.warned = true; this.m.emit('zone', { kind: 'warn', s: this }); } if (this.t <= 0) { this.state = 'shrink'; this.dur = this.t = p.shrink * this.k; this.sx = this.x; this.sz = this.z; this.sr = this.r; this.dps = p.dps; this.m.emit('zone', { kind: 'shrink', s: this }); } }
    else if (this.state === 'shrink') { const k = 1 - Math.max(0, this.t) / this.dur; this.r = lerp(this.sr, this.nr, k); this.x = lerp(this.sx, this.nx, k); this.z = lerp(this.sz, this.nz, k); if (this.t <= 0) { this.phase++; this.warned = false; if (this.phase >= STORM.length) { this.phase = STORM.length - 1; this.state = 'final'; this.r = 0; this.t = 0; this.m.emit('zone', { kind: 'final', s: this }); } else { this.state = 'wait'; this.t = STORM[this.phase].wait * this.k; this.pick(); this.m.emit('zone', { kind: 'hold', s: this }); } } }
    this.tick += dt; if (this.tick >= 1) { this.tick -= 1; for (const c of this.m.chars) { if (!c.alive || c.mode === 'ship' || c.mode === 'fall') continue; if (this.outside(c.x, c.z)) { c.stormed = true; this.m.damage(c, this.dps, null, { storm: true }); } else c.stormed = false; } }
  }
}
