// Small math / random / noise helpers shared by simulation and presentation.
export const TAU = Math.PI * 2;
export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, v) => { const t = clamp01((v - a) / (b - a)); return t * t * (3 - 2 * t); };
/** Frame-rate independent exponential approach. */
export const damp = (a, b, k, dt) => b + (a - b) * Math.exp(-k * dt);
export const wrapA = (a) => { a = (a + Math.PI) % TAU; return a < 0 ? a + Math.PI : a - Math.PI; };
export const dampA = (a, b, k, dt) => a + wrapA(b - a) * (1 - Math.exp(-k * dt));
export const d2 = (ax, az, bx, bz) => Math.hypot(ax - bx, az - bz);
export const d3 = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

/** Deterministic RNG (mulberry32) with convenience helpers. */
export class RNG {
  constructor(seed = 1) { this.s = seed >>> 0; }
  f() { let t = (this.s += 0x6d2b79f5); t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }
  r(a, b) { return a + (b - a) * this.f(); }
  i(a, b) { return Math.floor(this.r(a, b + 1)); }
  chance(p) { return this.f() < p; }
  pick(a) { return a[Math.floor(this.f() * a.length)]; }
  /** Weighted pick from [[item, weight], ...]. */
  weighted(list) { let t = 0; for (const e of list) t += e[1]; let r = this.f() * t; for (const e of list) if ((r -= e[1]) <= 0) return e[0]; return list[list.length - 1][0]; }
  shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(this.f() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
  gauss() { return (this.f() + this.f() + this.f() + this.f() - 2) * 0.866; }
}

export function hash2(x, y, s = 0) {
  let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(s | 0, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
/** Value noise in 0..1; optional integer period for tileable textures. */
export function vnoise(x, y, s = 0, period = 0) {
  const xi = Math.floor(x), yi = Math.floor(y); let fx = x - xi, fy = y - yi;
  fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
  let x0 = xi, x1 = xi + 1, y0 = yi, y1 = yi + 1;
  if (period) { x0 = ((x0 % period) + period) % period; x1 = ((x1 % period) + period) % period; y0 = ((y0 % period) + period) % period; y1 = ((y1 % period) + period) % period; }
  const a = hash2(x0, y0, s), b = hash2(x1, y0, s), c = hash2(x0, y1, s), d = hash2(x1, y1, s);
  return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
}
export function fbm(x, y, oct = 4, s = 0, period = 0) {
  let a = 0.5, f = 1, v = 0, n = 0;
  for (let i = 0; i < oct; i++) { v += a * vnoise(x * f, y * f, s + i * 17, period ? period * f : 0); n += a; a *= 0.5; f *= 2; }
  return v / n;
}
/** Tiny synchronous event bus. */
export class Bus {
  constructor() { this.m = new Map(); }
  on(t, fn) { let l = this.m.get(t); if (!l) this.m.set(t, (l = [])); l.push(fn); return () => { const i = l.indexOf(fn); if (i >= 0) l.splice(i, 1); }; }
  emit(t, e) { const l = this.m.get(t); if (l) for (let i = 0; i < l.length; i++) l[i](e); }
}
export const fmtTime = (s) => { s = Math.max(0, Math.ceil(s)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
/** Forward vector for yaw/pitch. Yaw 0 faces -Z, matching three.js cameras. */
export const dirFrom = (yaw, pitch, o = {}) => { const c = Math.cos(pitch); o.x = -Math.sin(yaw) * c; o.y = Math.sin(pitch); o.z = -Math.cos(yaw) * c; return o; };
export const yawTo = (dx, dz) => Math.atan2(-dx, -dz);
