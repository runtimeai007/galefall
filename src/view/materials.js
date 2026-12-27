// Procedural texture array + the shared "kit" material used by nearly all static geometry.
import * as THREE from 'three';
import { vnoise, fbm, hash2, clamp, clamp01 } from '../core/util.js';

export const G = { uTime: { value: 0 }, uNight: { value: 0.25 }, uTex: { value: null }, uNoise: { value: null }, uWind: { value: 1 }, uFlash: { value: 0 } };
/** Texture repeats per metre for each layer. */
export const SCALE = [0.5, 0.4, 0.5, 0.42, 0.33, 0.5, 0.45, 0.3, 0.4, 0.5, 0.28, 0.6, 0.25, 0.4, 0.8, 1];

/** Each layer: RGB = tint multiplier, A = height for bump mapping. */
export function buildTextures(S = 256, aniso = 4) {
  const data = new Uint8Array(S * S * 4 * 16); const smoothEdge = (v, a, b) => clamp01((v - a) / (b - a));
  const paint = (layer, fn) => { const o = layer * S * S * 4; for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const r = fn(x / S, y / S), i = o + (y * S + x) * 4; const c = r.length > 2 ? [r[0], r[1], r[2], r[3]] : [r[0], r[0], r[0], r[1]]; for (let k = 0; k < 4; k++) data[i + k] = clamp(c[k] * 255, 0, 255); } };
  const n = (u, v, f, s, o = 3) => fbm(u * f, v * f, o, s, f), edge = (t, w) => Math.min(smoothEdge(t, 0, w), smoothEdge(1 - t, 0, w));
  paint(0, (u, v) => { const a = 0.94 + n(u, v, 8, 1) * 0.1; return [a, 0.5]; });
  paint(1, (u, v) => { const a = n(u, v, 6, 2, 4), b = n(u, v, 40, 3, 2); return [0.86 + a * 0.16 + b * 0.05, 0.4 + b * 0.35]; });
  paint(2, (u, v) => { const row = Math.floor(v * 16), uu = u * 8 + (row % 2) * 0.5, c = Math.floor(uu) % 8, fx = uu - Math.floor(uu), fy = v * 16 - row, e = Math.min(edge(fx, 0.07), edge(fy, 0.13)), h = hash2(c, row, 5), g = n(u, v, 32, 6, 2); const br = 0.74 + h * 0.3 + g * 0.08; return [0.98 * (1 - e) + br * e, 0.96 * (1 - e) + br * 0.97 * e, 0.92 * (1 - e) + br * 0.95 * e, e * (0.7 + g * 0.3)]; });
  paint(3, (u, v) => { const q = v * 8, r = Math.floor(q), f = q - r, g = n(u * 0.25 + r * 0.37, v, 4, 8, 3) * 0.5 + fbm(u * 6 + r * 9, v * 64, 2, 9) * 0.5; return [(0.84 + g * 0.2) * (0.62 + 0.38 * smoothEdge(f, 0, 0.14)), f * 0.8]; });
  paint(4, (u, v) => { const a = n(u, v, 5, 11, 4), b = n(u, v, 64, 12, 1), j = Math.min(edge(u, 0.008), edge(v, 0.008)); return [(0.8 + a * 0.2 + b * 0.07) * (0.72 + 0.28 * j), (0.5 + b * 0.25) * j]; });
  paint(5, (u, v) => { const w = 0.5 + 0.5 * Math.sin(u * Math.PI * 2 * 14), a = n(u, v, 6, 14, 4), rust = smoothEdge(n(u, v, 4, 15, 4), 0.62, 0.78); const b = 0.72 + w * 0.26 + a * 0.08; return [b, b * (1 - rust * 0.22), b * (1 - rust * 0.38), w]; });
  paint(6, (u, v) => { const row = Math.floor(v * 10), uu = u * 10 + (row % 2) * 0.5, c = Math.floor(uu) % 10, fx = uu - Math.floor(uu), fy = v * 10 - row, h = hash2(c, row, 16), cv = 1 - Math.pow(Math.abs(fx - 0.5) * 2, 3) * 0.45; return [(0.72 + h * 0.3) * cv * (0.6 + 0.4 * smoothEdge(fy, 0, 0.25)), (0.3 + fy * 0.7) * cv]; });
  paint(7, (u, v) => { const s = smoothEdge(Math.sin((u + v) * 9 + n(u, v, 3, 18) * 3), 0.6, 0.95); return [0.86 + s * 0.14, 0.5]; });
  paint(8, (u, v) => { const q = v * 6, r = Math.floor(q), f = q - r, o = hash2(r, 3, 19), su = (u * 2 + o) % 1, g = fbm(u * 5 + r * 13, v * 60, 3, 20), h = hash2(r, Math.floor(u * 2 + o), 21), e = Math.min(edge(f, 0.06), edge(su, 0.012)); const b = (0.74 + h * 0.2 + g * 0.2) * (0.55 + 0.45 * e); return [b, b * 0.985, b * 0.96, e * (0.6 + g * 0.3)]; });
  paint(9, (u, v) => { const c = Math.floor(u * 6), r = Math.floor(v * 6), e = Math.min(edge(u * 6 - c, 0.04), edge(v * 6 - r, 0.04)), h = hash2(c, r, 22); return [(0.88 + h * 0.1) * (0.72 + 0.28 * e), e]; });
  paint(10, (u, v) => { const a = n(u, v, 5, 24, 5), b = 1 - Math.abs(n(u, v, 7, 25, 4) * 2 - 1), k = smoothEdge(b, 0.82, 0.97); return [0.7 + a * 0.36 - k * 0.16, 0.25 + a * 0.75 - k * 0.3]; });
  paint(11, (u, v) => { const a = fbm(u * 14, v * 3, 4, 26, 0), b = 0.5 + 0.5 * Math.sin((u * 12 + a * 2.2) * Math.PI * 2); return [0.66 + b * 0.3 + a * 0.1, b]; });
  paint(12, (u, v) => { const a = n(u, v, 6, 28, 3), b = hash2(u * S, v * S, 29); return [0.84 + a * 0.12 + b * 0.09, 0.5 + b * 0.2]; });
  paint(13, (u, v) => { const c = u * 2 % 1, r = v * 2 % 1, e = Math.min(edge(c, 0.018), edge(r, 0.018)), a = n(u, v, 10, 30, 3), rx = Math.abs(c - 0.5) - 0.44, ry = Math.abs(r - 0.5) - 0.44, rv = smoothEdge(0.018 - Math.hypot(rx, ry), 0, 0.01); return [(0.88 + a * 0.12) * (0.7 + 0.3 * e) + rv * 0.08, 0.5 * e + rv * 0.5]; });
  paint(14, (u, v) => { const a = 0.5 + 0.25 * Math.sin(u * 402) + 0.25 * Math.sin(v * 402), b = n(u, v, 5, 32, 3); return [0.84 + b * 0.14 + a * 0.06, a]; });
  paint(15, (u, v) => { const e = Math.min(u, v, 1 - u, 1 - v), fr = e < 0.11 ? 1 : 0, dg = Math.abs(u - v) < 0.075 ? 1 : 0, pl = (v * 5) % 1, g = fbm(u * 4, v * 40, 3, 34), b = (fr || dg ? 0.98 : 0.74 * (0.75 + 0.25 * smoothEdge(pl, 0, 0.12))) + g * 0.12 - (e > 0.11 && e < 0.135 ? 0.25 : 0); return [b, b * 0.98, b * 0.95, fr || dg ? 0.9 : 0.35 + g * 0.2]; });
  const t = new THREE.DataArrayTexture(data, S, S, 16); t.format = THREE.RGBAFormat; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = aniso; t.needsUpdate = true; G.uTex.value = t;
  // Tileable RGBA noise used by water, clouds, storm and terrain detail
  const N = 256, nd = new Uint8Array(N * N * 4); for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const u = x / N, v = y / N, i = (y * N + x) * 4; nd[i] = fbm(u * 6, v * 6, 5, 41, 6) * 255; nd[i + 1] = fbm(u * 12, v * 12, 4, 42, 12) * 255; nd[i + 2] = fbm(u * 32, v * 32, 3, 43, 32) * 255; nd[i + 3] = vnoise(u * 128, v * 128, 44, 128) * 255; }
  const nt = new THREE.DataTexture(nd, N, N); nt.wrapS = nt.wrapT = THREE.RepeatWrapping; nt.minFilter = THREE.LinearMipmapLinearFilter; nt.magFilter = THREE.LinearFilter; nt.generateMipmaps = true; nt.anisotropy = aniso; nt.needsUpdate = true; G.uNoise.value = nt;
}

const WIND = `
#ifdef USE_INSTANCING
 float wy=max(position.y-0.8,0.); vec3 ip=instanceMatrix[3].xyz; float wp=uTime*1.25+ip.x*0.13+ip.z*0.09; transformed.x+=(sin(wp)+0.45*sin(uTime*3.1+position.z*1.7+ip.x))*wy*0.013*uWind; transformed.z+=(cos(wp*0.83)+0.35*sin(uTime*2.7+position.x*1.9))*wy*0.010*uWind;
#endif`;
const BUMP = `
vec3 kitBump(vec3 N, float h, vec3 p, float k){ vec3 dx=dFdx(p),dy=dFdy(p); vec3 r1=cross(dy,N), r2=cross(N,dx); float d=dot(dx,r1); vec3 g=sign(d)*(dFdx(h)*r1+dFdy(h)*r2); return normalize(abs(d)*N - k*g); }`;

/** Material for geometry built by GeoBuf. opts: lite (Lambert, no bump), glass, wind */
export function kitMaterial(o = {}) {
  const m = o.lite ? new THREE.MeshLambertMaterial({ vertexColors: true }) : new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, metalness: 0, envMapIntensity: 0.55 });
  if (o.glass) { m.transparent = true; m.opacity = 0.34; m.depthWrite = false; m.side = THREE.DoubleSide; if (!o.lite) { m.roughness = 0.08; m.metalness = 0.3; m.envMapIntensity = 1.2; } }
  if (o.double) m.side = THREE.DoubleSide;
  m.onBeforeCompile = (s) => {
    s.uniforms.uTex = G.uTex; s.uniforms.uNight = G.uNight; s.uniforms.uTime = G.uTime;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 uvl; varying vec4 vUvl;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvUvl=uvl;' + (o.wind ? WIND : ''));
    if (o.wind) { s.uniforms.uWind = G.uWind; s.vertexShader = s.vertexShader.replace('varying vec4 vUvl;', 'varying vec4 vUvl; uniform float uTime,uWind;'); }
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nuniform highp sampler2DArray uTex; uniform float uNight; varying vec4 vUvl; ${o.lite ? '' : BUMP}`)
      .replace('#include <map_fragment>', 'float kl=floor(vUvl.z+0.5); vec4 ktx=texture(uTex,vec3(vUvl.xy,kl)); diffuseColor.rgb*=ktx.rgb;')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += diffuseColor.rgb*vUvl.w*(0.35+uNight*1.6);');
    if (o.double) s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', 'float faceDirection=1.0; vec3 normal=normalize(vNormal); vec3 nonPerturbedNormal=normal;');
    if (!o.lite) s.fragmentShader = s.fragmentShader.replace('#include <roughnessmap_fragment>', 'float roughnessFactor=roughness; if(kl==7.) roughnessFactor=0.12; else if(kl==13.) roughnessFactor=0.5; else if(kl==5.) roughnessFactor=0.55; else if(kl==9.) roughnessFactor=0.35;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor=metalness; if(kl==5.||kl==13.) metalnessFactor=0.25;')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n float kd=1.-smoothstep(20.,70.,length(vViewPosition)); if(kd>0.) normal=kitBump(normal, ktx.a, -vViewPosition, 0.028*kd);');
  };
  m.customProgramCacheKey = () => 'kit' + (o.lite ? 1 : 0) + (o.glass ? 1 : 0) + (o.wind ? 1 : 0); return m;
}
