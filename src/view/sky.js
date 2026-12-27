// Sky dome, clouds, sun, time of day, weather and lighting.
import * as THREE from 'three';
import { G } from './materials.js';
import { clamp01, lerp, smooth, damp } from '../core/util.js';

const C = (h) => new THREE.Color(h);
const KEYS = [ // sun elevation keyed palettes
  { e: -0.05, top: C(0x27405f), hor: C(0xf08a5a), sun: C(0xff8a4a), si: 1.1, amb: C(0x8091b4), gnd: C(0x6a5a50), ai: 0.95, night: 0.9 },
  { e: 0.12, top: C(0x3a78a8), hor: C(0xffc48a), sun: C(0xffb063), si: 2.6, amb: C(0xa9bcd2), gnd: C(0x8a745c), ai: 1.05, night: 0.55 },
  { e: 0.35, top: C(0x3d92c8), hor: C(0xd8e6dc), sun: C(0xffe0ae), si: 3.3, amb: C(0xbcd6e6), gnd: C(0x97886a), ai: 1.15, night: 0.15 },
  { e: 0.9, top: C(0x2f86c6), hor: C(0xbfe0e8), sun: C(0xfff2d8), si: 3.5, amb: C(0xc4dcea), gnd: C(0x9c8f70), ai: 1.2, night: 0.08 },
];
export const WEATHERS = ['clear', 'golden', 'overcast', 'rain', 'mist', 'dawn'];

export class Sky {
  constructor(scene, renderer, q) {
    this.scene = scene; this.r = renderer; this.q = q; this.tod = 0.45; this.todT = 0.45; this.cloud = 0.35; this.cloudT = 0.35; this.rain = 0; this.rainT = 0; this.mist = 0; this.mistT = 0; this.storm = 0; this.t = 0; this.drift = 0;
    this.u = { uTop: { value: C(0) }, uHor: { value: C(0) }, uSun: { value: new THREE.Vector3(0, 1, 0) }, uSunC: { value: C(0xffffff) }, uCloud: { value: 0.3 }, uTime: G.uTime, uNoise: G.uNoise, uStorm: { value: 0 }, uGrey: { value: 0 }, uFlash: G.uFlash };
    this.dome = new THREE.Mesh(new THREE.SphereGeometry(2200, 32, 20), new THREE.ShaderMaterial({ uniforms: this.u, side: THREE.BackSide, depthWrite: false, fog: false, vertexShader: 'varying vec3 d; void main(){ d=position; vec4 p=projectionMatrix*mat4(mat3(viewMatrix))*vec4(position,1.); gl_Position=p.xyww; }', fragmentShader: `
      uniform vec3 uTop,uHor,uSun,uSunC; uniform float uCloud,uTime,uStorm,uGrey,uFlash; uniform sampler2D uNoise; varying vec3 d;
      void main(){ vec3 v=normalize(d); float h=max(v.y,0.); vec3 c=mix(uHor,uTop,pow(clamp(h*1.25,0.,1.),0.58)); float s=max(dot(v,uSun),0.); c+=uSunC*(pow(s,700.)*3.+pow(s,24.)*0.22+pow(s,5.)*0.10)*(1.-uGrey*0.85);
        if(v.y>0.01){ vec2 p=v.xz/(v.y+0.16)*0.085; float a=texture2D(uNoise,p+uTime*0.0011).r,b=texture2D(uNoise,p*2.7-uTime*0.0017).g; float n=a*0.72+b*0.34; float cv=smoothstep(0.66-uCloud*0.34,0.82-uCloud*0.22,n)*smoothstep(0.01,0.16,v.y); float lit=texture2D(uNoise,p+uSun.xz*0.02+uTime*0.0011).r; vec3 cc=mix(vec3(0.98,0.97,0.95),uHor*0.72,clamp((lit-0.35)*1.5+uGrey*0.45,0.,1.)); cc=mix(cc,cc*uSunC*1.05,0.28); cc+=uSunC*pow(s,8.)*0.25*(1.-uGrey); c=mix(c,cc,cv*(0.92-uGrey*0.1)); }
        c=mix(c,vec3(0.42,0.12,0.09)*(0.7+0.6*texture2D(uNoise,v.xz*0.4+uTime*0.01).r)+vec3(0.18,0.05,0.02)*(1.-h),uStorm); c+=uFlash*vec3(0.8,0.7,0.7); gl_FragColor=vec4(c,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` })); this.dome.frustumCulled = false; this.dome.renderOrder = -5; scene.add(this.dome);
    this.sun = new THREE.DirectionalLight(0xffffff, 3); this.hemi = new THREE.HemisphereLight(0xffffff, 0x888888, 1); scene.add(this.sun, this.sun.target, this.hemi); this.setShadow(q);
    scene.fog = new THREE.FogExp2(0xcfe0e4, 0.0014); if (q.env) { this.pm = new THREE.PMREMGenerator(renderer); } this.tmpA = {}; this.initRain(q); this.apply(0);
  }
  setShadow(q) { const s = this.sun; s.castShadow = q.shadow > 0; if (q.shadow) { s.shadow.mapSize.set(q.shadow, q.shadow); const d = (this.sd = q.shadowR), c = s.shadow.camera; c.left = c.bottom = -d; c.right = c.top = d; c.near = 10; c.far = 420; c.updateProjectionMatrix(); s.shadow.bias = -0.00035; s.shadow.normalBias = 0.06; if (s.shadow.map) { s.shadow.map.dispose(); s.shadow.map = null; } } }
  /** Choose a weather story for a match: start conditions and where they drift to. */
  story(rng) {
    const S = [{ n: 'Clear morning', a: [0.24, 0.3, 0, 0], b: [0.5, 0.45, 0, 0] }, { n: 'Bright noon', a: [0.42, 0.35, 0, 0], b: [0.8, 0.5, 0, 0] }, { n: 'Golden hour', a: [0.72, 0.4, 0, 0], b: [0.89, 0.55, 0, 0.1] }, { n: 'Passing rain', a: [0.4, 0.75, 0.15, 0.1], b: [0.62, 0.95, 1, 0.3] }, { n: 'Clearing skies', a: [0.3, 0.95, 0.8, 0.3], b: [0.55, 0.35, 0, 0] }, { n: 'Sea mist', a: [0.2, 0.6, 0, 1], b: [0.42, 0.4, 0, 0.2] }]; const s = rng.pick(S); this.set(...s.a); this.storyB = s.b; this.name = s.n; return s.n;
  }
  set(tod, cloud, rain, mist) { this.tod = this.todT = tod; this.cloud = this.cloudT = cloud; this.rain = this.rainT = rain; this.mist = this.mistT = mist; this.apply(0); this.bakeEnv(); }
  /** progress: 0..1 through the match */
  progress(p, a0) { if (!this.storyB) return; if (!this.s0) this.s0 = [this.tod, this.cloud, this.rain, this.mist]; const b = this.storyB, a = this.s0, k = smooth(0.05, 0.75, p); this.todT = lerp(a[0], b[0], p); this.cloudT = lerp(a[1], b[1], k); this.rainT = lerp(a[2], b[2], k); this.mistT = lerp(a[3], b[3], k); }
  reset() { this.s0 = null; this.storyB = null; }
  bakeEnv() { if (!this.pm) return; const s = new THREE.Scene(), d = this.dome.clone(); d.material = this.dome.material.clone(); d.material.uniforms = this.u; const st = this.u.uStorm.value; this.u.uStorm.value = 0; s.add(d); const o = this.env; const tm = this.r.toneMapping; this.r.toneMapping = THREE.NoToneMapping; this.env = this.pm.fromScene(s, 0.02, 1, 5000); this.r.toneMapping = tm; this.scene.environment = this.env.texture; if (o) o.dispose(); this.u.uStorm.value = st; this.bakedAt = this.tod; }
  apply() {
    const a = this.tod, el = Math.sin(clamp01(a) * Math.PI) * 1.0, elev = -0.02 + el * 1.05, az = lerp(-1.2, 2.0, a) + 0.6; const sd = this.u.uSun.value.set(Math.cos(az) * Math.cos(elev), Math.sin(elev), Math.sin(az) * Math.cos(elev)).normalize(); const y = sd.y;
    let i = 0; while (i < KEYS.length - 2 && y > KEYS[i + 1].e) i++; const A = KEYS[i], B = KEYS[i + 1], k = clamp01((y - A.e) / (B.e - A.e)), grey = clamp01((this.cloud - 0.55) * 1.9) * 0.9; this.grey = grey;
    const mixc = (n, o) => o.copy(A[n]).lerp(B[n], k); mixc('top', this.u.uTop.value); mixc('hor', this.u.uHor.value); const g = this.u.uHor.value, l = g.r * 0.3 + g.g * 0.5 + g.b * 0.2; this.gc = this.gc || C(0); this.gc.setRGB(l * 0.86, l * 0.92, l * 0.97); this.u.uHor.value.lerp(this.gc, grey * 0.85); this.gc.multiplyScalar(0.62); this.u.uTop.value.lerp(this.gc, grey * 0.9); mixc('sun', this.u.uSunC.value); this.u.uCloud.value = this.cloud; this.u.uGrey.value = grey; this.u.uStorm.value = this.storm * 0.9;
    this.sun.color.copy(this.u.uSunC.value); this.sun.intensity = lerp(A.si, B.si, k) * (1 - grey * 0.68) * (1 - this.storm * 0.45); mixc('amb', this.hemi.color); mixc('gnd', this.hemi.groundColor); if (!this.q.env) { const w = this.hemi.color, o = this.hemi.groundColor; o.lerp(w, 0.45).multiplyScalar(1.35); } this.hemi.color.lerp(new THREE.Color(0xe08a6a), this.storm * 0.6); this.hemi.intensity = lerp(A.ai, B.ai, k) * (this.q.env ? 0.85 : 1.5) * (1 + grey * 0.25); G.uNight.value = Math.max(lerp(A.night, B.night, k), grey * 0.4, this.storm * 0.6); G.uWind.value = 1 + this.rain * 1.4 + this.storm * 2;
    const f = this.scene.fog; f.color.copy(this.u.uHor.value); f.color.lerp(new THREE.Color(0x7a2c20), this.storm * 0.92); f.density = 0.00125 + this.mist * 0.0036 + this.rain * 0.0016 + this.storm * 0.011;
  }
  initRain(q) {
    const n = q.rain; const p = new Float32Array(n * 6), e = new Float32Array(n * 2); for (let i = 0; i < n; i++) { const x = Math.random() * 40, y = Math.random() * 24, z = Math.random() * 40; p.set([x, y, z, x, y, z], i * 6); e[i * 2 + 1] = 1; } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('e', new THREE.BufferAttribute(e, 1));
    this.ru = { uTime: G.uTime, uCam: { value: new THREE.Vector3() }, uA: { value: 0 }, uS: { value: 0 } }; this.rainMesh = new THREE.LineSegments(g, new THREE.ShaderMaterial({ uniforms: this.ru, transparent: true, depthWrite: false, vertexShader: 'attribute float e; uniform vec3 uCam; uniform float uTime,uS; varying float a; void main(){ vec3 vel=mix(vec3(1.5,-24.,0.6),vec3(26.,-3.,9.),uS); vec3 p=position+vel*uTime; vec3 b=vec3(40.,24.,40.); p=mod(p-uCam,b)-b*0.5+uCam; p-=vel*(uS>0.5?0.045:0.028)*e; a=1.-e; gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }', fragmentShader: 'uniform float uA,uS; varying float a; void main(){ gl_FragColor=vec4(mix(vec3(0.78,0.86,0.92),vec3(1.,0.62,0.42),uS),uA*a); }' })); this.rainMesh.frustumCulled = false; this.rainMesh.visible = false; this.rainMesh.renderOrder = 6; this.scene.add(this.rainMesh);
  }
  update(dt, cam, focus, inStorm) {
    this.t += dt; const k = 0.4; this.tod = damp(this.tod, this.todT, k, dt); this.cloud = damp(this.cloud, this.cloudT, k, dt); this.rain = damp(this.rain, this.rainT, k, dt); this.mist = damp(this.mist, this.mistT, k, dt); this.storm = damp(this.storm, inStorm ? 1 : 0, 2.2, dt);
    if (this.storm > 0.3 && Math.random() < dt * 0.35) { G.uFlash.value = 0.7; this.onThunder && this.onThunder(); } else if (this.rain > 0.7 && Math.random() < dt * 0.04) { G.uFlash.value = 0.5; this.onThunder && this.onThunder(); } G.uFlash.value = damp(G.uFlash.value, 0, 9, dt); this.apply(); if (this.pm && Math.abs(this.tod - this.bakedAt) > 0.13) this.bakeEnv();
    const s = this.sun, d = this.u.uSun.value; if (this.q.shadow) { const ts = (this.sd * 2) / this.q.shadow; // snap the shadow frustum to texels to avoid shimmer
      const v = (this.v = this.v || new THREE.Vector3()), r = (this.rv = this.rv || new THREE.Vector3()), up = (this.uv = this.uv || new THREE.Vector3()); v.copy(focus); r.set(-d.z, 0, d.x).normalize(); up.crossVectors(d, r).normalize(); const a = v.dot(r), b = v.dot(up); v.addScaledVector(r, Math.round(a / ts) * ts - a).addScaledVector(up, Math.round(b / ts) * ts - b); s.target.position.copy(v); s.position.copy(v).addScaledVector(d, 210); } else { s.target.position.set(0, 0, 0); s.position.copy(d).multiplyScalar(100); } s.target.updateMatrixWorld();
    const wet = Math.max(this.rain * 0.4, this.storm * 0.5); this.ru.uCam.value.copy(cam.position); this.ru.uA.value = wet; this.ru.uS.value = this.storm > 0.4 ? 1 : 0; this.rainMesh.visible = wet > 0.02;
  }
}
