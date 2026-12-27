// Renders real in-game models into small images for the interface.
import * as THREE from 'three';
import { weaponGeo, itemGeo, ammoGeo, matGeo, toolGeo, gliderGeo } from './models.js';
import { CharView } from './characters.js';

const cache = new Map(); let lut = null;
export class Icons {
  constructor(r, mat, q) { this.r = r; this.mat = mat; this.q = q; this.sc = new THREE.Scene(); this.sun = new THREE.DirectionalLight(0xfff2dc, 2.6); this.sun.position.set(2, 4, 3); this.sc.add(this.sun, new THREE.HemisphereLight(0xe4f2f6, 0xa08a70, 2.2)); this.mesh = new THREE.Mesh(new THREE.BufferGeometry(), mat); this.sc.add(this.mesh); this.o = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 40); }
  snap(w, h, cam) {
    if (!lut) { lut = new Uint8Array(4096); for (let i = 0; i < 4096; i++) lut[i] = Math.min(255, 255 * Math.pow(i / 4095, 1 / 2.2)); }
    const r = this.r, rt = new THREE.WebGLRenderTarget(w, h, { samples: 4, type: THREE.HalfFloatType }), old = r.getRenderTarget(), cc = r.getClearColor(new THREE.Color()), ca = r.getClearAlpha(); r.setRenderTarget(rt); r.setClearColor(0, 0); r.clear(); r.render(this.sc, cam); const px = new Uint16Array(w * h * 4); r.readRenderTargetPixels(rt, 0, 0, w, h, px); r.setRenderTarget(old); r.setClearColor(cc, ca); rt.dispose();
    const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'), im = g.createImageData(w, h), f = THREE.DataUtils.fromHalfFloat; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const s = ((h - 1 - y) * w + x) * 4, d = (y * w + x) * 4, a = Math.min(1, f(px[s + 3])); if (a > 0.003) { for (let k = 0; k < 3; k++) { const v = f(px[s + k]) / a; im.data[d + k] = lut[Math.min(4095, Math.max(0, ((v * 0.95) / (1 + v * 0.12)) * 4095)) | 0]; } im.data[d + 3] = a * 255; } } g.putImageData(im, 0, 0); return c.toDataURL('image/png');
  }
  get(kind, id, rar = 0) {
    const key = `${kind}:${id}:${rar}`; if (cache.has(key)) return cache.get(key); const wide = kind === 'weapon', g = kind === 'weapon' ? weaponGeo(id, rar) : kind === 'item' ? itemGeo(id) : kind === 'ammo' ? ammoGeo(id) : kind === 'mat' ? matGeo(id) : kind === 'glider' ? gliderGeo(id) : toolGeo(id); this.mesh.visible = true; this.mesh.geometry = g; this.mesh.rotation.set(0, 0, 0); g.computeBoundingBox(); const b = g.boundingBox, ct = b.getCenter(new THREE.Vector3()), W = wide ? 192 : 128, H = wide ? 96 : 128; this.mesh.position.copy(ct).multiplyScalar(-1);
    const cam = this.o, dir = wide ? new THREE.Vector3(4, 0.9, 0.7) : kind === 'glider' ? new THREE.Vector3(1.2, 1.5, 3) : kind === 'tool' ? new THREE.Vector3(4, 0.4, 1) : new THREE.Vector3(2, 1.6, 3); cam.position.copy(dir.normalize().multiplyScalar(10)); cam.up.set(0, 1, 0); if (kind === 'tool') cam.up.set(0, 1, 0.55); cam.lookAt(0, 0, 0); cam.updateMatrixWorld(); const e = new THREE.Vector3(); let ex = 0, ey = 0; for (let i = 0; i < 8; i++) { e.set(i & 1 ? b.max.x : b.min.x, i & 2 ? b.max.y : b.min.y, i & 4 ? b.max.z : b.min.z).sub(ct).applyQuaternion(cam.quaternion.clone().invert()); ex = Math.max(ex, Math.abs(e.x)); ey = Math.max(ey, Math.abs(e.y)); }
    const s = Math.max(ex / (W / H), ey) * 1.06; cam.left = (-s * W) / H; cam.right = (s * W) / H; cam.top = s; cam.bottom = -s; cam.updateProjectionMatrix(); const u = this.snap(W, H, cam); cache.set(key, u); return u;
  }
  portrait(i) {
    const key = 'p' + i; if (cache.has(key)) return cache.get(key); this.mesh.visible = false; const cv = new CharView(i, { ...this.q, shadow: 0 }, this.mat, {}); this.sc.add(cv.g); const c = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, yaw: 0, pitch: 0, moveSpeed: 0, grounded: true, mode: 'swim', slots: [], held: null, sel: -1, h: 1.8, reloadT: 0, swapT: 0, useT: 0, swingT: 0 }; for (let k = 0; k < 12; k++) cv.update(c, 0.05, 1); cv.held.visible = false; const cam = new THREE.PerspectiveCamera(24, 0.8, 0.1, 20); cam.position.set(-0.75, 1.62, -1.75); cam.lookAt(0, 1.5, 0); cam.updateMatrixWorld(); cv.g.updateMatrixWorld(true); const u = this.snap(160, 200, cam); cv.dispose(); cache.set(key, u); return u;
  }
}
