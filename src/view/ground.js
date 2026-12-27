// Terrain mesh, painted ground map, water, and wind-blown grass.
import * as THREE from 'three';
import { N, CELL, RN, BIOME, POIS } from '../sim/terrain.js';
import { HALF, WORLD } from '../sim/config.js';
import { G } from './materials.js';
import { clamp, clamp01, fbm, vnoise, hash2, lerp } from '../core/util.js';

const PAL = { [BIOME.GRASS]: [126, 160, 74], [BIOME.FOREST]: [92, 126, 62], [BIOME.FIELD]: [186, 170, 84], [BIOME.SAND]: [236, 214, 164], [BIOME.ROCK]: [164, 152, 134], [BIOME.SNOW]: [240, 243, 242], [BIOME.MOOR]: [150, 148, 92] };

/** Paint the whole island top-down. Used as terrain albedo and as the map image. */
export function paintGround(T, size) {
  const n = 512, base = document.createElement('canvas'); base.width = base.height = n; const bx = base.getContext('2d'), im = bx.createImageData(n, n), d = im.data;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const x = (i + 0.5) * 2 - HALF, z = (j + 0.5) * 2 - HALF, h = T.height(x, z), jx = (hash2(i, j, 1) - 0.5) * 9, jz = (hash2(i, j, 2) - 0.5) * 9, a = PAL[T.biomeAt(x + jx, z + jz)], b = PAL[T.biomeAt(x - jz, z + jx)], v = 0.86 + fbm(x * 0.03, z * 0.03, 3, 61) * 0.3 + (hash2(i, j, 3) - 0.5) * 0.05, q = (j * n + i) * 4, wet = clamp01((0.9 - h) / 1.2) * 0.35, hi = clamp01((h - 14) / 60) * 0.1;
    for (let k = 0; k < 3; k++) d[q + k] = clamp(((a[k] + b[k]) / 2) * v * (1 - wet) * (1 + hi * (k === 2 ? 1 : 0.4)), 0, 255); d[q + 3] = 255;
  }
  bx.putImageData(im, 0, 0); const c = document.createElement('canvas'); c.width = c.height = size; const g = c.getContext('2d'); g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high'; g.drawImage(base, 0, 0, size, size);
  const s = size / WORLD; g.setTransform(s, 0, 0, s, HALF * s, HALF * s); g.lineCap = g.lineJoin = 'round';
  const path = (r) => { g.beginPath(); r.pts.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]))); }, line = (r, w, col, dash) => { g.setLineDash(dash || []); g.lineWidth = w; g.strokeStyle = col; path(r); g.stroke(); g.setLineDash([]); };
  for (const r of T.roads) if (r.t) { line(r, r.w * 2 + 2.5, 'rgba(150,124,84,.35)'); line(r, r.w * 2 - 0.6, 'rgba(172,142,98,.85)'); line(r, r.w * 0.5, 'rgba(196,166,118,.6)'); }
  for (const r of T.roads) if (!r.t) { line(r, r.w * 2 + 3, 'rgba(168,150,116,.75)'); line(r, r.w * 2, '#5d6163'); } for (const r of T.roads) if (!r.t) { line(r, r.w * 2 - 0.9, '#cfc9b6'); line(r, r.w * 2 - 1.5, '#5d6163'); line(r, 0.34, '#e6b84c', [3, 3]); }
  const rect = (p, col, grow = 0) => { g.fillStyle = col; g.fillRect(p.x0 - grow, p.z0 - grow, p.x1 - p.x0 + grow * 2, p.z1 - p.z0 + grow * 2); };
  for (const p of T.paints) if (p.type === 'street') rect(p, '#c8c0ac', 2); for (const p of T.paints) {
    if (p.type === 'street') { rect(p, '#54585b'); const h = p.x1 - p.x0 > p.z1 - p.z0; g.fillStyle = '#e6b84c'; if (h) for (let x = p.x0 + 2; x < p.x1 - 2; x += 6) g.fillRect(x, (p.z0 + p.z1) / 2 - 0.15, 3, 0.3); else for (let z = p.z0 + 2; z < p.z1 - 2; z += 6) g.fillRect((p.x0 + p.x1) / 2 - 0.15, z, 0.3, 3); }
    else if (p.type === 'pave') { rect(p, '#cbbfa6'); g.strokeStyle = 'rgba(120,108,86,.35)'; g.lineWidth = 0.14; g.beginPath(); for (let x = p.x0; x <= p.x1; x += 2) { g.moveTo(x, p.z0); g.lineTo(x, p.z1); } for (let z = p.z0; z <= p.z1; z += 2) { g.moveTo(p.x0, z); g.lineTo(p.x1, z); } g.stroke(); }
    else if (p.type === 'plaza') { rect(p, '#e4d3b2'); g.save(); g.translate(28, 32); for (const [r, c2] of [[15, '#d1795a'], [13.6, '#f0e2c8'], [10.5, '#3f7f86'], [9.6, '#f0e2c8']]) { g.fillStyle = c2; g.beginPath(); g.arc(0, 0, r, 0, 7); g.fill(); } g.restore(); }
    else if (p.type === 'concrete') { rect(p, '#aaa596'); g.strokeStyle = 'rgba(90,86,76,.35)'; g.lineWidth = 0.18; g.beginPath(); for (let x = p.x0; x <= p.x1; x += 6) { g.moveTo(x, p.z0); g.lineTo(x, p.z1); } for (let z = p.z0; z <= p.z1; z += 6) { g.moveTo(p.x0, z); g.lineTo(p.x1, z); } g.stroke(); }
    else if (p.type === 'crop') { g.fillStyle = '#8f7347'; g.fillRect(p.x0, p.z0, p.x1 - p.x0, p.z1 - p.z0); g.fillStyle = 'rgba(70,52,28,.35)'; for (let z = p.z0; z < p.z1; z += 2) g.fillRect(p.x0, z, p.x1 - p.x0, 0.8); }
    else if (p.type === 'dirt' || p.type === 'gravel' || p.type === 'rubble') { const col = { dirt: '168,136,92', gravel: '190,176,148', rubble: '160,150,124' }[p.type], cx = (p.x0 + p.x1) / 2, cz = (p.z0 + p.z1) / 2, R = Math.max(p.x1 - p.x0, p.z1 - p.z0) / 2, gr = g.createRadialGradient(cx, cz, R * 0.5, cx, cz, R * 1.15); gr.addColorStop(0, `rgba(${col},.9)`); gr.addColorStop(1, `rgba(${col},0)`); g.fillStyle = gr; g.fillRect(cx - R * 1.2, cz - R * 1.2, R * 2.4, R * 2.4); }
  }
  // Crosswalks at the city crossings
  g.fillStyle = 'rgba(240,234,218,.85)'; for (const x of [-42, 4, 50]) for (const z of [-38, 8, 54]) for (let i = -4; i <= 4; i += 1.6) { g.fillRect(x + i - 0.4, z - 8.4, 0.8, 2.6); g.fillRect(x + i - 0.4, z + 5.8, 0.8, 2.6); g.fillRect(x - 8.4, z + i - 0.4, 2.6, 0.8); g.fillRect(x + 5.8, z + i - 0.4, 2.6, 0.8); }
  g.setTransform(1, 0, 0, 1, 0, 0); return c;
}

export class Ground {
  constructor(T, q, buildings = []) {
    this.T = T; this.group = new THREE.Group(); this.canvas = paintGround(T, q.groundMap); const tex = (this.map = new THREE.CanvasTexture(this.canvas)); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = q.aniso; tex.flipY = false;
    // Height + grass-density texture for water, grass and effects
    const hd = new Float32Array(N * N * 4); for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const k = j * N + i, x = i * CELL - HALF, z = j * CELL - HALF, b = T.biomeAt(x, z); const p = POIS.find((p) => Math.hypot(p.x - x, p.z - z) < p.r * 0.9); hd[k * 4] = T.h[k]; hd[k * 4 + 1] = (b === 0 || b === 1 || b === 2 || b === 6) && T.slope(x, z) < 0.6 && T.roadDist(x, z) > 2 ? (p ? (p.id === 'city' || p.id === 'factory' || p.id === 'port' || p.id === 'array' || p.id === 'quarry' ? 0 : 0.25) : b === 2 ? 1.25 : 1) : 0; if (hd[k * 4 + 1] && T.surface(x, z) !== 'grass') hd[k * 4 + 1] = 0; hd[k * 4 + 3] = 1; }
    const clear = (x0, z0, x1, z1, pad) => { for (let j = Math.max(0, Math.ceil((z0 - pad + HALF) / CELL)); j <= Math.min(N - 1, (z1 + pad + HALF) / CELL); j++) for (let i = Math.max(0, Math.ceil((x0 - pad + HALF) / CELL)); i <= Math.min(N - 1, (x1 + pad + HALF) / CELL); i++) hd[(j * N + i) * 4 + 1] = 0; };
    for (const b of buildings) clear(b.x0, b.z0, b.x1, b.z1, 0.3); for (const p of T.paints) if (p.type !== 'crop' && p.x1 !== undefined) clear(p.x0, p.z0, p.x1, p.z1, 0); else if (p.type === 'crop') clear(p.x0, p.z0, p.x1, p.z1, 0);
    this.hTex = new THREE.DataTexture(hd, N, N, THREE.RGBAFormat, THREE.FloatType); this.hTex.minFilter = this.hTex.magFilter = THREE.NearestFilter; this.hTex.needsUpdate = true;
    const mat = (this.mat = q.lite ? new THREE.MeshLambertMaterial({ map: tex }) : new THREE.MeshStandardMaterial({ map: tex, roughness: 0.96, metalness: 0, envMapIntensity: 0.35 })); mat.onBeforeCompile = (s) => {
      s.uniforms.uTex = G.uTex; s.uniforms.uNoise = G.uNoise; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW; varying vec3 vWN;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW=position; vWN=normal;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform highp sampler2DArray uTex; uniform sampler2D uNoise; varying vec3 vW; varying vec3 vWN;').replace('#include <map_fragment>', `
        #include <map_fragment>
        float dist=length(vViewPosition); vec4 n1=texture2D(uNoise,vW.xz*0.021), n2=texture2D(uNoise,vW.xz*0.17); vec3 wn=normalize(vWN);
        float near=1.-smoothstep(12.,70.,dist); diffuseColor.rgb*=0.84+0.3*n1.r+(n2.b-0.5)*0.34*near+(n2.g-0.5)*0.2;
        float steep=smoothstep(0.80,0.66,wn.y+(n1.g-0.5)*0.16); if(steep>0.01){ vec3 aw=abs(wn); vec3 rk=(texture(uTex,vec3(vW.zy*0.13,10.)).rgb*aw.x+texture(uTex,vec3(vW.xy*0.13,10.)).rgb*aw.z)/(aw.x+aw.z+1e-4); diffuseColor.rgb=mix(diffuseColor.rgb, rk*vec3(0.40,0.35,0.29)*(0.8+n1.r*0.5), steep*(1.-smoothstep(64.,92.,vW.y)*0.4)); }`); };
    this.meshes = []; const C = 32; for (let cj = 0; cj < (N - 1) / C; cj++) for (let ci = 0; ci < (N - 1) / C; ci++) {
      const pos = [], nor = [], uv = [], idx = []; let mx = -99; const nn = {}; for (let j = 0; j <= C; j++) for (let i = 0; i <= C; i++) { const x = (ci * C + i) * CELL - HALF, z = (cj * C + j) * CELL - HALF, h = T.h[(cj * C + j) * N + ci * C + i]; mx = Math.max(mx, h); pos.push(x, h, z); const e = CELL, dx = T.height(x - e, z) - T.height(x + e, z), dz = T.height(x, z - e) - T.height(x, z + e), l = Math.hypot(dx, 2 * e, dz); nor.push(dx / l, (2 * e) / l, dz / l); uv.push((x + HALF) / WORLD, (z + HALF) / WORLD); } if (mx < -9) continue;
      for (let j = 0; j < C; j++) for (let i = 0; i < C; i++) { const a = j * (C + 1) + i, b = a + 1, c = a + C + 1, d = c + 1; idx.push(a, c, b, b, c, d); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeBoundingSphere(); const m = new THREE.Mesh(g, mat); m.receiveShadow = true; m.castShadow = false; m.matrixAutoUpdate = false; this.meshes.push(m); this.group.add(m); }
    this.mapCanvas = this.chart(); this.water(q); if (q.grass) this.grass(q);
  }
  /** Map artwork: the painted island with sea, depth contours and relief shading. */
  chart() {
    const T = this.T, n = 512, S = 1024, c = document.createElement('canvas'), o = document.createElement('canvas'); c.width = c.height = S; o.width = o.height = n; const g = c.getContext('2d'), k = o.getContext('2d'), im = k.createImageData(n, n), d = im.data; g.drawImage(this.canvas, 0, 0, S, S);
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const x = (i + 0.5) * 2 - HALF, z = (j + 0.5) * 2 - HALF, h = T.height(x, z), q = (j * n + i) * 4; if (h < 0) { const t = clamp01(-h / 9), b = t < 0.12 ? 0 : t < 0.4 ? 1 : t < 0.95 ? 2 : 3; d.set([[126, 200, 188, 225], [70, 152, 158, 255], [42, 116, 130, 255], [30, 92, 108, 255]][b], q); } else { const s = (T.height(x - 3, z - 3) - T.height(x + 3, z + 3)) * -16, v = clamp(Math.abs(s), 0, 110); d.set(s > 0 ? [255, 246, 220, v] : [20, 34, 40, v], q); } }
    k.putImageData(im, 0, 0); g.drawImage(o, 0, 0, S, S); return c;
  }
  water(q) {
    this.waterU = { uTime: G.uTime, uNoise: G.uNoise, uH: { value: this.hTex }, uSun: { value: new THREE.Vector3(0, 1, 0) }, uSunC: { value: new THREE.Color() }, uSky: { value: new THREE.Color() }, uHor: { value: new THREE.Color() }, uFog: { value: new THREE.Color() }, uFogD: { value: 0.0014 }, uLight: { value: 1 } };
    const m = new THREE.ShaderMaterial({ uniforms: this.waterU, transparent: true, depthWrite: false, vertexShader: 'varying vec3 vW; void main(){ vW=(modelMatrix*vec4(position,1.)).xyz; gl_Position=projectionMatrix*viewMatrix*vec4(vW,1.); }', fragmentShader: `
      uniform float uTime,uFogD,uLight; uniform sampler2D uNoise,uH; uniform vec3 uSun,uSunC,uSky,uHor,uFog; varying vec3 vW;
      float hAt(vec2 p){ vec2 q=clamp((p+512.)/4.,0.,255.99); vec2 f=fract(q); ivec2 i=ivec2(q); float a=texelFetch(uH,i,0).r,b=texelFetch(uH,i+ivec2(1,0),0).r,c=texelFetch(uH,i+ivec2(0,1),0).r,d=texelFetch(uH,i+ivec2(1,1),0).r; return mix(mix(a,b,f.x),mix(c,d,f.x),f.y); }
      void main(){ vec3 V=normalize(cameraPosition-vW); float dist=length(cameraPosition-vW); vec2 p=vW.xz; float depth=(abs(p.x)<511.&&abs(p.y)<511.)?-hAt(p):14.;
        vec3 a=texture2D(uNoise,p*0.012+uTime*vec2(0.006,0.004)).rgb,b=texture2D(uNoise,p*0.043-uTime*vec2(0.011,0.007)).rgb; float k=1./(1.+dist*0.006); vec3 N=normalize(vec3((a.r-0.5+(b.g-0.5)*0.8)*0.75*k,1.,(a.g-0.5+(b.r-0.5)*0.8)*0.75*k));
        float fr=0.03+0.97*pow(1.-max(dot(N,V),0.),5.); vec3 shallow=vec3(0.20,0.62,0.58),deep=vec3(0.015,0.16,0.24); vec3 col=mix(shallow,deep,smoothstep(0.2,9.,depth))*uLight; vec3 R=reflect(-V,N); vec3 sky=mix(uHor,uSky,clamp(R.y*1.6,0.,1.)); col=mix(col,sky,fr*0.85);
        float sp=pow(max(dot(R,uSun),0.),180.); col+=uSunC*sp*1.6; float w=sin(depth*3.4-uTime*1.1+b.r*5.)*0.5+0.5; float foam=smoothstep(1.5,0.05,depth)*smoothstep(0.52,0.8,b.b*0.55+w*0.5)+smoothstep(0.3,0.,depth)*0.7; foam=max(foam,smoothstep(0.74,0.8,a.g*0.6+b.g*0.5)*0.25*k); col=mix(col,vec3(0.96,0.98,0.95)*uLight,clamp(foam,0.,1.)*0.8);
        float al=clamp(smoothstep(-0.05,2.6,depth)*0.62+0.34+fr*0.4+foam*0.4,0.,0.98); float f=1.-exp(-dist*dist*uFogD*uFogD); gl_FragColor=vec4(mix(col,uFog,f),mix(al,1.,f)); #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` }); m.fragmentShader = m.fragmentShader.replace('; #include <tonemapping_fragment>', ';\n#include <tonemapping_fragment>');
    this.waterMesh = new THREE.Mesh(new THREE.PlaneGeometry(5200, 5200, 1, 1).rotateX(-Math.PI / 2), m); this.waterMesh.renderOrder = 2; this.group.add(this.waterMesh);
  }
  /** Instanced tufts that wrap around the camera; placement resolved in the vertex shader. */
  grass(q) {
    const R = q.grassR, n = q.grass, g = new THREE.InstancedBufferGeometry(), pos = [], idx = []; for (let b = 0; b < 5; b++) { const a = b * 1.256 + 0.3, r = 0.12 + (b % 3) * 0.06, x = Math.cos(a) * r, z = Math.sin(a) * r, h = 0.36 + ((b * 7) % 5) * 0.06, w = 0.045, cx = Math.cos(a * 2.1) * w, cz = Math.sin(a * 2.1) * w, o = pos.length / 3; pos.push(x - cx, 0, z - cz, x + cx, 0, z + cz, x - cx * 0.6 + x * 0.3, h * 0.6, z - cz * 0.6 + z * 0.3, x + cx * 0.6 + x * 0.3, h * 0.6, z + cz * 0.6 + z * 0.3, x * 2.1, h, z * 2.1); idx.push(o, o + 1, o + 2, o + 1, o + 3, o + 2, o + 2, o + 3, o + 4); }
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); const off = new Float32Array(n * 4); for (let i = 0; i < n; i++) { off[i * 4] = Math.random() * 2 * R; off[i * 4 + 1] = Math.random() * 2 * R; off[i * 4 + 2] = Math.random(); off[i * 4 + 3] = Math.random(); } g.setAttribute('off', new THREE.InstancedBufferAttribute(off, 4)); g.instanceCount = n;
    this.grassU = { uTime: G.uTime, uCam: { value: new THREE.Vector3() }, uR: { value: R }, uH: { value: this.hTex }, uMap: { value: this.map }, uNoise: G.uNoise, uSunC: { value: new THREE.Color() }, uAmb: { value: new THREE.Color() }, uFog: this.waterU.uFog, uFogD: this.waterU.uFogD, uWind: G.uWind };
    const m = new THREE.ShaderMaterial({ uniforms: this.grassU, side: THREE.DoubleSide, vertexShader: `
      attribute vec4 off; uniform vec3 uCam; uniform float uR,uTime,uWind; uniform sampler2D uH,uMap,uNoise; varying vec3 vC; varying float vT; varying float vD;
      void main(){ vec2 p=mod(off.xy-uCam.xz,2.*uR)-uR+uCam.xz; vec2 q=clamp((p+512.)/4.,0.,255.99),f=fract(q); ivec2 i=ivec2(q); vec4 a=texelFetch(uH,i,0),b=texelFetch(uH,i+ivec2(1,0),0),c=texelFetch(uH,i+ivec2(0,1),0),d=texelFetch(uH,i+ivec2(1,1),0);
        float h=(f.x+f.y<1.)?a.r+(b.r-a.r)*f.x+(c.r-a.r)*f.y:d.r+(c.r-d.r)*(1.-f.x)+(b.r-d.r)*(1.-f.y); float den=min(min(a.g,b.g),min(c.g,d.g)); float dist=length(p-uCam.xz); vec4 nz=textureLod(uNoise,p*0.02,0.); float s=step(off.z*1.05,den*smoothstep(0.28,0.55,nz.r)+den*0.25)*(1.-smoothstep(uR*0.6,uR,dist))*(0.7+off.w*0.9)*(den>1.1?1.5:1.);
        float ang=off.w*6.28; vec3 v=position; v.xz=mat2(cos(ang),-sin(ang),sin(ang),cos(ang))*v.xz; v*=s; float t=position.y/0.6; float w=sin(uTime*1.7+p.x*0.35+p.y*0.22)*0.5+(textureLod(uNoise,p*0.008+uTime*0.03,0.).r-0.4)*2.4; v.x+=w*0.12*t*t*uWind*s; v.z+=w*0.07*t*t*uWind*s; vec3 W=vec3(p.x+v.x,h+v.y-0.02,p.y+v.z);
        vC=textureLod(uMap,(p+512.)/1024.,2.).rgb; vT=t; vec4 mv=viewMatrix*vec4(W,1.); vD=length(mv.xyz); gl_Position=s<0.01?vec4(0.,0.,2.,1.):projectionMatrix*mv; }`, fragmentShader: `uniform vec3 uSunC,uAmb,uFog; uniform float uFogD; varying vec3 vC; varying float vT,vD; void main(){ vec3 c=vC*mix(0.8,1.85,vT)*(uAmb+uSunC*(0.42+0.3*vT)); float f=1.-exp(-vD*vD*uFogD*uFogD); gl_FragColor=vec4(mix(c,uFog,f),1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` });
    this.grassMesh = new THREE.Mesh(g, m); this.grassMesh.frustumCulled = false; this.group.add(this.grassMesh);
  }
  update(cam) { if (this.grassU) { this.grassU.uCam.value.copy(cam.position); this.grassMesh.visible = cam.position.y - Math.max(0, this.T.height(cam.position.x, cam.position.z)) < 45; } this.waterMesh.position.set(cam.position.x, 0, cam.position.z); }
}
