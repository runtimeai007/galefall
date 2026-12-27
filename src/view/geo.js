// Turns builder "parts" into compact merged BufferGeometry.
import * as THREE from 'three';
import { SCALE } from './materials.js';
import { hash2 } from '../core/util.js';

const M = new THREE.Matrix4(), E = new THREE.Euler(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), ONE = new THREE.Vector3(1, 1, 1), V = new THREE.Vector3(), NM = new THREE.Vector3(), COL = new THREE.Color();
const cache = new Map();
export const linear = (hex) => { let c = cache.get(hex); if (!c) { COL.set(hex); cache.set(hex, (c = [COL.r, COL.g, COL.b])); } return c; };
const FACES = [ // normal, u axis, v axis, bit
  [[1, 0, 0], 2, 1, 1], [[-1, 0, 0], 2, 1, 2], [[0, 1, 0], 0, 2, 4], [[0, -1, 0], 0, 2, 8], [[0, 0, 1], 0, 1, 16], [[0, 0, -1], 0, 1, 32]];
let ICO = null;

export class GeoBuf {
  constructor(cap = 4096) { this.n = 0; this.i = []; this.alloc(cap); }
  alloc(c) { const g = (o, C, s) => { const a = new C(c * s); if (o) a.set(o); return a; }; this.p = g(this.p, Float32Array, 3); this.nr = g(this.nr, Int8Array, 4); this.c = g(this.c, Uint8Array, 4); this.u = g(this.u, Float32Array, 4); this.cap = c; }
  v(x, y, z, nx, ny, nz, c, sh, u, v, l, e) {
    if (this.n >= this.cap) this.alloc(this.cap * 2); const i = this.n++, a = i * 3, b = i * 4; this.p[a] = x; this.p[a + 1] = y; this.p[a + 2] = z; this.nr[b] = nx * 127; this.nr[b + 1] = ny * 127; this.nr[b + 2] = nz * 127;
    this.c[b] = Math.min(255, c[0] * sh * 255); this.c[b + 1] = Math.min(255, c[1] * sh * 255); this.c[b + 2] = Math.min(255, c[2] * sh * 255); this.c[b + 3] = 255; this.u[b] = u; this.u[b + 1] = v; this.u[b + 2] = l; this.u[b + 3] = e; return i;
  }
  xf(p) { E.set(p.rx || 0, p.ry || 0, p.rz || 0); M.compose(P.set(p.x || 0, p.y || 0, p.z || 0), Q.setFromEuler(E), ONE); return M; }
  add(p) { switch (p.k) { case 'b': this.b(p); break; case 'c': this.cyl(p); break; case 'p': this.pyr(p); break; case 'r': this.r(p); break; case 'w': this.w(p); break; case 's': this.s(p); break; case 'd': this.d(p); break; } return this; }
  addAll(l) { for (const p of l) this.add(p); return this; }
  b(p) {
    const rot = p.rx || p.ry || p.rz, c = linear(p.c), l = p.l || 0, e = p.e || 0, mask = p.m || 63, h = [p.sx / 2, p.sy / 2, p.sz / 2], s = p.s && !p.fit ? p.s : SCALE[l], C = [p.x, p.y, p.z]; if (rot) this.xf(p); const jit = ((p.x * 7.3 + p.z * 3.1) % 1) * 0.5;
    for (const [n, ua, va, bit] of FACES) {
      if (!(mask & bit)) continue; const na = n[0] ? 0 : n[1] ? 1 : 2, sg = n[na], base = this.n, vert = na !== 1;
      for (let q = 0; q < 4; q++) { const a = q === 1 || q === 2 ? 1 : -1, b = q >= 2 ? 1 : -1, o = [0, 0, 0]; o[na] = h[na] * sg; o[ua] = h[ua] * a; o[va] = h[va] * b; let u, v; if (p.fit) { u = (a + 1) / 2; v = (b + 1) / 2; } else { u = ((rot ? 0 : C[ua]) + o[ua]) * s + jit * (vert ? 0 : 1); v = ((rot ? 0 : C[va]) + o[va]) * s; } const sh = na === 1 ? (sg > 0 ? 1 : 0.7) : b < 0 && p.sy > 0.8 ? 0.84 : 1;
        if (rot) { V.set(o[0], o[1], o[2]).applyMatrix4(M); NM.set(n[0], n[1], n[2]).applyQuaternion(Q); this.v(V.x, V.y, V.z, NM.x, NM.y, NM.z, c, sh, u, v, l, e); } else this.v(C[0] + o[0], C[1] + o[1], C[2] + o[2], n[0], n[1], n[2], c, sh, u, v, l, e); }
      const f = (na === 0 ? -sg : na === 1 ? -sg : sg) > 0; if (f) this.i.push(base, base + 1, base + 2, base, base + 2, base + 3); else this.i.push(base, base + 2, base + 1, base, base + 3, base + 2);
    }
  }
  poly(pts, n, c, l, e = 0, sh = 1, uv = null) { // flat convex polygon, counter-clockwise
    const b = this.n, s = SCALE[l], ax = Math.abs(n[0]) > 0.7 ? 0 : Math.abs(n[1]) > 0.5 ? 1 : 2; for (const q of pts) this.v(q[0], q[1], q[2], n[0], n[1], n[2], c, sh, (ax === 0 ? q[2] : q[0]) * s, (ax === 1 ? q[2] : q[1]) * s, l, e); for (let i = 1; i < pts.length - 1; i++) this.i.push(b, b + i, b + i + 1);
  }
  flat(a, pts, c, l, e, sh) { const u = [pts[1][0] - pts[0][0], pts[1][1] - pts[0][1], pts[1][2] - pts[0][2]], w = [pts[2][0] - pts[0][0], pts[2][1] - pts[0][1], pts[2][2] - pts[0][2]], n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], q = Math.hypot(...n) || 1; this.poly(pts, n.map((v) => v / q), c, l, e, sh); }
  /** Prism: triangle in XY extruded along Z. */
  w(p) { this.xf(p); const X = p.sx / 2, Y = p.sy / 2, Z = p.sz / 2, T = (x, y, z) => { V.set(x, y, z).applyMatrix4(M); return [V.x, V.y, V.z]; }, a = T(-X, -Y, Z), b = T(X, -Y, Z), t = T(0, Y, Z), a2 = T(-X, -Y, -Z), b2 = T(X, -Y, -Z), t2 = T(0, Y, -Z), c = linear(p.c), l = p.l || 0; for (const q of [[a, b, t], [b2, a2, t2], [b, b2, t2, t], [a2, a, t, t2], [a, a2, b2, b]]) this.flat(0, q, c, l, 0, 1); }
  r(p) { // sloped slab
    const { x0, y0, z0, x1, y1, z1, dir, th = 0.2 } = p, Y = (x, z) => { const u = dir === 0 ? (x - x0) / (x1 - x0) : dir === 2 ? (x1 - x) / (x1 - x0) : dir === 1 ? (z - z0) / (z1 - z0) : (z1 - z) / (z1 - z0); return y0 + (y1 - y0) * u; }, c = linear(p.c), l = p.l || 0;
    const t = [[x0, z0], [x0, z1], [x1, z1], [x1, z0]].map(([x, z]) => [x, Y(x, z), z]), b = t.map((q) => [q[0], q[1] - th, q[2]]); this.flat(0, t, c, l, 0, 1); this.flat(0, [b[3], b[2], b[1], b[0]], c, l, 0, 0.7); for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; this.flat(0, [t[i], b[i], b[j], t[j]], c, 0, 0, 0.9); }
  }
  pyr(p) { const X = p.sx / 2, Z = p.sz / 2, c = linear(p.c), l = p.l || 0, a = [p.x - X, p.y, p.z - Z], b = [p.x - X, p.y, p.z + Z], d = [p.x + X, p.y, p.z + Z], e = [p.x + X, p.y, p.z - Z], t = [p.x, p.y + p.sy, p.z]; for (const q of [[a, b, t], [b, d, t], [d, e, t], [e, a, t]]) this.flat(0, q, c, l, 0, 1); this.flat(0, [e, d, b, a], c, l, 0, 0.65); }
  cyl(p) {
    this.xf(p); const n = p.n || 10, c = linear(p.c), l = p.l || 0, e = p.e || 0, H = p.sy / 2, s = SCALE[l], b = this.n, sl = (p.r0 - p.r1) / p.sy, k = 1 / Math.hypot(1, sl); const reps = Math.max(1, Math.round(p.r0 * 6.283 * s));
    for (let i = 0; i <= n; i++) { const a = (i / n) * 6.2832, x = Math.cos(a), z = Math.sin(a); for (const t of [0, 1]) { const r = t ? p.r1 : p.r0; V.set(x * r, t ? H : -H, z * r).applyMatrix4(M); NM.set(x * k, sl * k, z * k).applyQuaternion(Q); this.v(V.x, V.y, V.z, NM.x, NM.y, NM.z, c, t || p.sy < 1 ? 1 : 0.86, (i / n) * reps, (t ? H : -H) * s, l, e); } } for (let i = 0; i < n; i++) { const o = b + i * 2; this.i.push(o, o + 1, o + 2, o + 2, o + 1, o + 3); }
    for (const t of [0, 1]) { const r = t ? p.r1 : p.r0; if (r < 0.06 && p.sy > 0.3) continue; NM.set(0, t ? 1 : -1, 0).applyQuaternion(Q); const nx = NM.x, ny = NM.y, nz = NM.z, o = this.n; for (let i = 0; i < n; i++) { const a = (i / n) * 6.2832; V.set(Math.cos(a) * r, t ? H : -H, Math.sin(a) * r).applyMatrix4(M); this.v(V.x, V.y, V.z, nx, ny, nz, c, t ? 1 : 0.75, Math.cos(a) * r * s, Math.sin(a) * r * s, l, e); } for (let i = 1; i < n - 1; i++) t ? this.i.push(o, o + i + 1, o + i) : this.i.push(o, o + i, o + i + 1); }
  }
  /** Faceted boulder / blob. */
  s(p) {
    if (!ICO) { const g = new THREE.IcosahedronGeometry(1, 1); ICO = g.attributes.position.array; } this.xf(p); const c = linear(p.c), l = p.l || 0, a = ICO, sd = p.seed || 0, D = (x, y, z) => 0.8 + 0.42 * hash2(Math.round(x * 50) + sd * 7, Math.round(y * 50) + Math.round(z * 50) * 13, sd);
    for (let i = 0; i < a.length; i += 9) { const t = []; for (let k = 0; k < 3; k++) { const x = a[i + k * 3], y = a[i + k * 3 + 1], z = a[i + k * 3 + 2], d = l === 10 ? D(x, y, z) : 1; V.set(x * p.sx * d, y * p.sy * d, z * p.sz * d).applyMatrix4(M); t.push([V.x, V.y, V.z]); } const u = [t[1][0] - t[0][0], t[1][1] - t[0][1], t[1][2] - t[0][2]], w = [t[2][0] - t[0][0], t[2][1] - t[0][1], t[2][2] - t[0][2]], ny = (u[2] * w[0] - u[0] * w[2]) / (Math.hypot(u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]) || 1); this.flat(0, t, c, l, p.e || 0, 0.84 + 0.16 * ny); }
  }
  /** Parabolic dish. */
  d(p) { this.xf(p); const n = 20, R = 5, c = linear(p.c), b = this.n; for (const side of [1, -1]) for (let i = 0; i <= n; i++) for (let j = 0; j <= R; j++) { const a = (i / n) * 6.2832, r = (j / R) * p.r, y = (r * r) / (p.r * 2.6), k = (2 * r) / (p.r * 2.6), q = 1 / Math.hypot(1, k); V.set(Math.cos(a) * r, y - (side < 0 ? 0.12 : 0), Math.sin(a) * r).applyMatrix4(M); NM.set(-Math.cos(a) * k * q * side, q * side, -Math.sin(a) * k * q * side).applyQuaternion(Q); this.v(V.x, V.y, V.z, NM.x, NM.y, NM.z, c, j % 2 ? 0.94 : 1, a, r * 0.3, p.l || 0, 0); } const row = R + 1, tot = (n + 1) * row; for (let q = 0; q < 2; q++) for (let i = 0; i < n; i++) for (let j = 0; j < R; j++) { const o = b + q * tot + i * row + j; q ? this.i.push(o, o + 1, o + row, o + 1, o + row + 1, o + row) : this.i.push(o, o + row, o + 1, o + 1, o + row, o + row + 1); } }
  build(dynamic = false) {
    const g = new THREE.BufferGeometry(), n = this.n; g.setAttribute('position', new THREE.BufferAttribute(this.p.slice(0, n * 3), 3)); g.setAttribute('normal', new THREE.BufferAttribute(this.nr.slice(0, n * 4), 4, true)); g.setAttribute('color', new THREE.BufferAttribute(this.c.slice(0, n * 4), 4, true)); g.setAttribute('uvl', new THREE.BufferAttribute(this.u.slice(0, n * 4), 4));
    g.setIndex(n > 65535 ? new THREE.BufferAttribute(new Uint32Array(this.i), 1) : new THREE.BufferAttribute(new Uint16Array(this.i), 1)); g.computeBoundingSphere(); if (dynamic) g.attributes.position.setUsage(THREE.DynamicDrawUsage); this.p = this.nr = this.c = this.u = null; return g;
  }
}
export const partsGeo = (parts) => new GeoBuf(1024).addAll(parts).build();
