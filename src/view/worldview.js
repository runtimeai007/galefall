// Static island geometry in streamed tiles, with per-object destruction, plus moving landmarks.
import * as THREE from 'three';
import { GeoBuf, partsGeo } from './geo.js';
import { kitMaterial, G } from './materials.js';
import { HALF, WORLD, BUILD, MATS } from '../sim/config.js';
import { L, pb, pc } from '../sim/builder.js';

const TS = 64, TN = WORLD / TS;
export class WorldView {
  constructor(world, map, q) {
    this.group = new THREE.Group(); this.q = q; this.mat = kitMaterial({ lite: q.lite }); this.glass = kitMaterial({ lite: q.lite, glass: true }); this.tiles = []; const T = new Map();
    const tile = (x, z) => { const k = Math.floor((z + HALF) / TS) * TN + Math.floor((x + HALF) / TS); let t = T.get(k); if (!t) T.set(k, (t = { b: new GeoBuf(8192), d: new GeoBuf(8192), g: new GeoBuf(256), x: 0, z: 0 })); return t; };
    for (const o of map.objList) { if (!o.vis || !o.vis.length) continue; const f = o.vis[0], t = tile(f.x ?? f.x0, f.z ?? f.z0), rec = []; for (const kind of ['b', 'd', 'g']) { const B = t[kind], s = B.n; for (const p of o.vis) { const dst = o.kind === 'glass' ? 'g' : p.d ? 'd' : 'b'; if (dst === kind) B.add(p); } if (B.n > s) rec.push({ t, kind, s, n: B.n - s }); } o.vr = rec; }
    for (const [k, t] of T) { t.x = (k % TN) * TS + TS / 2 - HALF; t.z = Math.floor(k / TN) * TS + TS / 2 - HALF; t.m = {}; for (const kind of ['b', 'd', 'g']) { const B = t[kind]; t[kind] = null; if (!B.n) continue; const m = (t.m[kind] = new THREE.Mesh(B.build(true), kind === 'g' ? this.glass : this.mat)); m.matrixAutoUpdate = false; m.castShadow = kind === 'b'; m.receiveShadow = kind !== 'g'; if (kind === 'g') m.renderOrder = 3; this.group.add(m); } this.tiles.push(t); }
    // Landmarks with motion
    this.anim = map.animated.map((a) => { const g = new THREE.Group(); g.position.set(a.x, a.y, a.z); if (a.parts.length) { const m = new THREE.Mesh(partsGeo(a.parts), this.mat); m.castShadow = true; g.add(m); } if (a.beam) { const bm = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 9, 120, 14, 1, true).rotateZ(Math.PI / 2).translate(60, 0, 0), new THREE.MeshBasicMaterial({ color: 0xffe6b0, transparent: true, opacity: 0.09, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false })); bm.scale.x = -1; g.add(bm); this.beam = bm; } this.group.add(g); return { a, g }; });
    // Updraft vents
    const vg = new THREE.CylinderGeometry(1.5, 1.9, 16, 20, 1, true).translate(0, 8, 0); this.ventM = new THREE.ShaderMaterial({ uniforms: { uTime: G.uTime, uNoise: G.uNoise }, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, vertexShader: 'varying vec2 u; void main(){ u=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: 'uniform float uTime; uniform sampler2D uNoise; varying vec2 u; void main(){ float n=texture2D(uNoise,vec2(u.x*2.+u.y*0.3,u.y*0.5-uTime*0.9)).g; float a=smoothstep(0.5,0.75,n)*(1.-u.y)*0.75; gl_FragColor=vec4(0.65,0.95,0.92,a); }' });
    const base = []; for (const v of map.vents) { base.push({ k: 'c', x: v.x, y: v.y + 0.05, z: v.z, r0: 2.3, r1: 2, sy: 0.35, n: 20, l: L.panel, c: 0xe9b44c }, { k: 'c', x: v.x, y: v.y + 0.08, z: v.z, r0: 1.7, r1: 1.7, sy: 0.36, n: 20, l: L.corrugated, c: 0x2c3f45 }); const m = new THREE.Mesh(vg, this.ventM); m.position.set(v.x, v.y, v.z); m.renderOrder = 5; this.group.add(m); } const bm = new THREE.Mesh(partsGeo(base), this.mat); bm.receiveShadow = true; this.group.add(bm);
    this.pend = [];
  }
  destroy(o) { if (!o.vr) return; for (const r of o.vr) { const m = r.t.m[r.kind], a = m.geometry.attributes.position; r.save = a.array.slice(r.s * 3, (r.s + r.n) * 3); a.array.fill(-9999, r.s * 3, (r.s + r.n) * 3); a.addUpdateRange(r.s * 3, r.n * 3); a.needsUpdate = true; } }
  restore(o) { if (!o.vr) return; for (const r of o.vr) if (r.save) { const a = r.t.m[r.kind].geometry.attributes.position; a.array.set(r.save, r.s * 3); r.save = null; a.addUpdateRange(r.s * 3, r.n * 3); a.needsUpdate = true; } }
  /** Average tint of an object, for debris. */
  color(o) { return o.vis && o.vis[0] ? o.vis[0].c : 0x9a8a72; }
  update(cam, dt, t) {
    const p = cam.position, z = Math.min(2.2, 75 / cam.fov), D = this.q.detail * z, R = this.q.far * z; for (const q of this.tiles) { const d = Math.hypot(q.x - p.x, q.z - p.z); if (q.m.b) q.m.b.visible = d < R; if (q.m.d) q.m.d.visible = d < D + 32 && p.y < 190; if (q.m.g) q.m.g.visible = d < D * 2 + 32; }
    for (const { a, g } of this.anim) if (a.sway) g.rotation.y = a.phase + Math.sin(t * a.speed) * a.sway; else g.rotation[a.axis] += a.speed * dt * (a.beam ? 1 : G.uWind.value); if (this.beam) this.beam.material.opacity = 0.03 + G.uNight.value * 0.14;
  }
}

/** Instanced rendering of player-built pieces. */
export class BuildView {
  constructor(mat, cap = 700) {
    this.group = new THREE.Group(); this.sets = {}; this.map = new Map(); this.grow = new Set(); this.m = new THREE.Matrix4(); this.col = new THREE.Color(); const C = 4, H = BUILD.h;
    const sty = { timber: { l: L.boards, c: 0xd09a60, f: 0x9a6b3e, fl: L.bark }, stone: { l: L.brick, c: 0xb9b6ab, f: 0x8f8c84, fl: L.concrete }, alloy: { l: L.panel, c: 0x9fbcc6, f: 0x52717c, fl: L.panel } };
    const parts = { // authored in cell-local space: x 0..4, z 0..4, y 0..H
      wall0: (s) => [pb(0.12, -1.2, -0.07, 3.88, H - 0.1, 0.07, s.l, s.c), ...frame(s), { k: 'b', x: 2, y: H / 2, z: 0, sx: 4.7, sy: 0.2, sz: 0.2, rz: 0.66, l: s.fl, c: s.f }],
      wall1: (s) => [pb(0.12, -1.2, -0.07, 1.1, H - 0.1, 0.07, s.l, s.c), pb(2.9, -1.2, -0.07, 3.88, H - 0.1, 0.07, s.l, s.c), pb(1.1, 2.4, -0.07, 2.9, H - 0.1, 0.07, s.l, s.c), ...frame(s, true), pb(1, 0, -0.12, 1.12, 2.5, 0.12, s.fl, s.f), pb(2.88, 0, -0.12, 3, 2.5, 0.12, s.fl, s.f), pb(1, 2.4, -0.12, 3, 2.52, 0.12, s.fl, s.f)],
      wall2: (s) => [pb(0.12, -1.2, -0.07, 3.88, 1, 0.07, s.l, s.c), pb(0.12, 2.2, -0.07, 3.88, H - 0.1, 0.07, s.l, s.c), pb(0.12, 1, -0.07, 1.2, 2.2, 0.07, s.l, s.c), pb(2.8, 1, -0.07, 3.88, 2.2, 0.07, s.l, s.c), ...frame(s), pb(1.1, 0.9, -0.12, 2.9, 1.02, 0.12, s.fl, s.f), pb(1.1, 2.18, -0.12, 2.9, 2.3, 0.12, s.fl, s.f)],
      floor: (s) => [pb(0.08, -0.14, 0.08, 3.92, 0.02, 3.92, s.l, s.c), pb(0, -0.2, 0, 4, 0.015, 0.14, s.fl, s.f), pb(0, -0.2, 3.86, 4, 0.015, 4, s.fl, s.f), pb(0, -0.2, 0, 0.14, 0.015, 4, s.fl, s.f), pb(3.86, -0.2, 0, 4, 0.015, 4, s.fl, s.f), pb(0.1, -0.24, 1.9, 3.9, -0.14, 2.1, s.fl, s.f)],
      ramp: (s) => { const v = [{ k: 'r', x0: 0.1, y0: 0, z0: 0, x1: 3.9, y1: H, z1: 4, dir: 1, l: s.l, c: s.c, th: 0.12 }]; for (const x of [0.02, 3.84]) v.push({ k: 'r', x0: x, y0: 0.05, z0: 0, x1: x + 0.14, y1: H + 0.05, z1: 4, dir: 1, l: s.fl, c: s.f, th: 0.3 }); for (let i = 1; i < 8; i++) v.push(pb(0.15, (H * i) / 8 - 0.05, i * 0.5 - 0.05, 3.85, (H * i) / 8 + 0.04, i * 0.5 + 0.05, s.fl, s.f)); return v; },
      roof: (s) => [{ k: 'p', x: 2, y: 0, z: 2, sx: 4, sy: 2.1, sz: 4, l: s.l, c: s.c }, pb(0, -0.12, 0, 4, 0.04, 0.14, s.fl, s.f), pb(0, -0.12, 3.86, 4, 0.04, 4, s.fl, s.f), pb(0, -0.12, 0, 0.14, 0.04, 4, s.fl, s.f), pb(3.86, -0.12, 0, 4, 0.04, 4, s.fl, s.f)],
    };
    function frame(s, door) { const v = [pb(0, -1.2, -0.11, 0.14, H, 0.11, s.fl, s.f), pb(3.86, -1.2, -0.11, 4, H, 0.11, s.fl, s.f), pb(0.14, H - 0.14, -0.11, 3.86, H, 0.11, s.fl, s.f)]; if (!door) v.push(pb(0.14, -0.02, -0.11, 3.86, 0.12, 0.11, s.fl, s.f)); return v; }
    this.geos = {}; for (const mt in sty) for (const p in parts) { const g = partsGeo(parts[p](sty[mt])); this.geos[p + mt] = g; const im = new THREE.InstancedMesh(g, mat, p.startsWith('wall') && p !== 'wall0' ? 160 : cap); im.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(im.instanceMatrix.count * 3).fill(1), 3); im.count = 0; im.frustumCulled = false; im.castShadow = im.receiveShadow = true; im.visible = false; this.group.add(im); this.sets[p + mt] = { im, list: [] }; }
    this.ghostM = new THREE.MeshBasicMaterial({ color: 0x6fd6d0, transparent: true, opacity: 0.42, depthWrite: false }); this.ghost = new THREE.Mesh(this.geos.wall0timber, this.ghostM); this.ghost.visible = false; this.ghost.renderOrder = 7; this.group.add(this.ghost);
  }
  matrix(b, m, k = 1) { const x = b.gx * 4, z = b.gz * 4, y = b.y; if (b.type === 'wall') { if (b.axis) m.makeRotationY(-Math.PI / 2).setPosition(x, y, z); else m.makeTranslation(x, y, z); } else if (b.type === 'ramp') { const a = [-1.5708 + Math.PI, 0, -1.5708, Math.PI][b.dir]; m.makeRotationY(a); const c = Math.cos(a), s = Math.sin(a); m.setPosition(x + 2 - (2 * c + 2 * s), y, z + 2 - (-2 * s + 2 * c)); } else m.makeTranslation(x, y, z); if (k < 1) { const e = m.elements; for (let i = 4; i < 7; i++) e[i] *= k; } return m; }
  key(o) { const b = o.build; return (b.type === 'wall' ? 'wall' + b.variant : b.type) + o.mat; }
  add(o) { const k = this.key(o), s = this.sets[k]; if (s.list.length >= s.im.instanceMatrix.count) return; o._s = s; o._i = s.list.length; s.list.push(o); s.im.count = s.list.length; s.im.visible = true; o._t = 0; this.grow.add(o); this.write(o, 0.2); }
  write(o, k) { const im = o._s.im; im.setMatrixAt(o._i, this.matrix(o.build, this.m, k)); const h = 0.5 + 0.5 * Math.min(1, o.hp / o.maxHp); im.instanceColor.setXYZ(o._i, h, h, h); im.instanceMatrix.needsUpdate = im.instanceColor.needsUpdate = true; }
  tint(o) { if (o._s) this.write(o, Math.min(1, o._t ?? 1)); }
  remove(o) { const s = o._s; if (!s) return; const l = s.list.pop(); if (l !== o) { s.list[o._i] = l; l._i = o._i; this.write(l, Math.min(1, l._t)); } s.im.count = s.list.length; s.im.visible = s.list.length > 0; o._s = null; this.grow.delete(o); }
  change(o) { this.remove(o); this.add(o); }
  clear() { for (const k in this.sets) { const s = this.sets[k]; s.list.length = 0; s.im.count = 0; s.im.visible = false; } this.grow.clear(); }
  showGhost(p) { this.ghost.visible = !!p; if (!p) return; const g = this.geos[(p.type === 'wall' ? 'wall0' : p.type) + p.mat]; if (this.ghost.geometry !== g) this.ghost.geometry = g; this.ghost.matrixAutoUpdate = false; this.matrix(p, this.ghost.matrix); this.ghostM.color.set(p.ok ? 0x6fd6d0 : 0xe2543c); this.ghostM.opacity = p.ok ? 0.42 : 0.24; }
  update(dt) { for (const o of this.grow) { o._t += dt * 5; const t = Math.min(1, o._t), k = t < 1 ? 1 + 2.2 * Math.pow(t - 1, 3) + 1.2 * Math.pow(t - 1, 2) : 1; this.write(o, Math.max(0.15, k)); if (t >= 1 && o.hp >= o.maxHp * 0.98) this.grow.delete(o); } }
}
