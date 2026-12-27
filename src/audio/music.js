// Generative score. Each track is a small arrangement in D, scheduled a few steps ahead of the clock.
const N = (s) => 146.832 * Math.pow(2, s / 12); // semitones from D3
const TRACKS = {
  menu: { bpm: 78, prog: [[0, 7, 12, 16], [-4, 3, 8, 15], [-7, 5, 9, 12], [-2, 5, 10, 14]], pad: 0.5, pluck: 0.55, bass: 0.5, perc: 0.12, arp: [0, 2, 1, 3, 2, 1, 3, 2], den: 0.62 },
  flight: { bpm: 112, prog: [[0, 7, 12, 16], [5, 9, 12, 17], [-2, 5, 10, 14], [0, 7, 14, 16]], pad: 0.45, pluck: 0.6, bass: 0.7, perc: 0.65, arp: [0, 1, 2, 3, 2, 3, 1, 2], den: 0.95 },
  match: { bpm: 92, prog: [[0, 7, 10, 15], [-4, 3, 8, 12], [-2, 5, 10, 13], [0, 7, 12, 15]], pad: 0.32, pluck: 0.22, bass: 0.35, perc: 0.3, arp: [0, 3, 1, 2, 0, 3, 2, 1], den: 0.35, reactive: true },
  victory: { bpm: 120, prog: [[0, 7, 12, 16], [5, 12, 17, 21], [7, 14, 19, 23], [12, 16, 19, 24]], pad: 0.7, pluck: 0.8, bass: 0.8, perc: 0.7, arp: [0, 1, 2, 3, 3, 2, 3, 1], den: 1 },
  defeat: { bpm: 62, prog: [[0, 7, 10, 15], [-4, 3, 8, 12], [-7, 0, 5, 8], [-5, 2, 7, 11]], pad: 0.6, pluck: 0.35, bass: 0.4, perc: 0, arp: [3, 2, 1, 0, 2, 1, 0, 1], den: 0.5 },
};
export class Music {
  constructor(a) { this.a = a; this.c = a.ctx; this.heat = 0; this.h = 0; this.cur = null; }
  play(name) {
    if (this.cur && this.cur.name === name) return; const c = this.c, t = c.currentTime; if (this.cur) { const o = this.cur.g; o.gain.cancelScheduledValues(t); o.gain.setTargetAtTime(0, t, 0.5); setTimeout(() => o.disconnect(), 4000); } this.cur = null; if (!name || !TRACKS[name]) return;
    const g = c.createGain(); g.gain.value = 0; g.gain.setTargetAtTime(0.85, t + 0.05, name === 'victory' ? 0.05 : 0.9); g.connect(this.a.mus); const w = c.createGain(); w.gain.value = 0.3; g.connect(w); w.connect(this.a.verb); this.cur = { name, g, T: TRACKS[name], step: 0, next: t + 0.12 };
  }
  voice(f, t, d, v, type, lp, att = 0.005) { const c = this.c, o = c.createOscillator(), g = c.createGain(), l = c.createBiquadFilter(); o.type = type; o.frequency.value = f; l.type = 'lowpass'; l.frequency.setValueAtTime(lp, t); l.frequency.exponentialRampToValueAtTime(Math.max(120, lp * 0.35), t + d); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + att); g.gain.exponentialRampToValueAtTime(0.0006, t + att + d); o.connect(l); l.connect(g); g.connect(this.cur.g); o.start(t); o.stop(t + att + d + 0.05); }
  drum(t, kind, v) { const c = this.c, g = c.createGain(); g.connect(this.cur.g); if (kind === 'k') { const o = c.createOscillator(); o.frequency.setValueAtTime(120, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.14); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.22); o.connect(g); o.start(t); o.stop(t + 0.25); return; } const s = c.createBufferSource(), f = c.createBiquadFilter(), d = kind === 'h' ? 0.035 : 0.13; s.buffer = this.a.white; f.type = kind === 'h' ? 'highpass' : 'bandpass'; f.frequency.value = kind === 'h' ? 7000 : 1500; g.gain.setValueAtTime(v * (kind === 'h' ? 0.3 : 0.6), t); g.gain.exponentialRampToValueAtTime(0.001, t + d); s.connect(f); f.connect(g); s.start(t, Math.random()); s.stop(t + d + 0.02); }
  update(dt) {
    this.h += (this.heat - this.h) * Math.min(1, dt * 0.6); const q = this.cur; if (!q) return; const c = this.c, T = q.T, st = 60 / T.bpm / 4; if (q.next < c.currentTime - 0.3) q.next = c.currentTime + 0.05; let guard = 0;
    while (q.next < c.currentTime + 0.22 && guard++ < 16) {
      const t = q.next, s = q.step, bar = Math.floor(s / 16), k = s % 16, ch = T.prog[bar % T.prog.length], h = T.reactive ? this.h : 1, quiet = T.reactive ? 0.35 + h * 0.65 : 1, R = Math.random;
      if (k === 0) { for (const [i, n] of ch.entries()) this.voice(N(n) * (i === 0 ? 1 : 1.002), t, st * 17, 0.055 * T.pad * quiet, i % 2 ? 'sawtooth' : 'triangle', 700 + h * 500, st * 3); }
      if (k % 2 === 0) { const i = T.arp[(k / 2) % 8]; if (R() < T.den * (T.reactive ? 0.35 + h * 0.9 : 1)) this.voice(N(ch[i] + 12), t, 0.42, 0.075 * T.pluck * (k % 4 === 0 ? 1.15 : 0.8), 'triangle', 2600); if (R() < 0.13 * T.den) this.voice(N(ch[(i + 2) % 4] + 24), t + st * 0.5, 0.6, 0.03 * T.pluck, 'sine', 5000); }
      if (k === 0 || k === 10 || (k === 6 && h > 0.5)) this.voice(N(ch[0] - 12), t, st * 4.5, 0.17 * T.bass * quiet, 'triangle', 420, 0.012);
      const p = T.perc * (T.reactive ? h * 1.7 : 1); if (p > 0.03) { if (k === 0 || k === 8 || (k === 11 && R() < 0.5)) this.drum(t, 'k', 0.32 * p); if (k === 4 || k === 12) this.drum(t, 's', 0.13 * p); if (k % 2 === 0) this.drum(t, 'h', 0.1 * p * (k % 4 === 2 ? 1 : 0.6)); if (T.reactive && h > 0.55 && k % 4 === 3) this.drum(t, 'k', 0.12 * p); }
      q.next += st; q.step++;
    }
  }
}
