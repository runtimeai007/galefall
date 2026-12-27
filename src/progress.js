// Saved profile: settings, XP, unlocks, lifetime stats, contracts and match history.
import { OUTFITS, GLIDERS, TOOLS } from './view/outfits.js';
import { defaultBinds, ACTIONS } from './input.js';

const KEY = 'galefall.v1';
export const defaultSettings = () => ({
  mode: null, quality: 'high', scale: 1, adaptive: true, targetFps: 60, fov: 80, uiScale: 1, showFps: false, reduceMotion: false, shake: 1, colorHelp: false, soundCues: true, damageNumbers: true,
  mouseSens: 1, adsSens: 0.8, rawMouse: false, invertY: false, padSensX: 1, padSensY: 1, curve: 1.6, deadzone: 0.13, aimAssist: 0.6, rumble: true, sprintMode: 'hold', crouchMode: 'toggle', adsMode: 'hold',
  volMaster: 0.8, volSfx: 0.9, volMusic: 0.55, volAmbient: 0.8, volUi: 0.8, binds: defaultBinds(),
});
export const defaultProfile = () => ({ v: 1, name: 'Drifter', xp: 0, outfit: 0, glider: 0, tool: 0, seen: 1, match: { difficulty: 'standard', players: 40, pace: 'full' }, life: { matches: 0, wins: 0, top10: 0, elims: 0, dmg: 0, shots: 0, hits: 0, heads: 0, built: 0, harvested: 0, opened: 0, healed: 0, dist: 0, longest: 0, time: 0, best: 0, most: 0 }, history: [], contracts: [], done: 0, seed: (Math.random() * 1e9) | 0, tips: {} });

/** XP needed to go from level n to n+1. */
export const xpFor = (n) => 300 + 40 * n;
export function levelOf(xp) { let l = 1; while (l < 60 && xp >= xpFor(l)) { xp -= xpFor(l); l++; } return { level: l, into: xp, need: xpFor(l) }; }

const POOL = [
  { k: 'elims', n: 3, t: 'Eliminate 3 opponents', xp: 180 }, { k: 'elims', n: 8, t: 'Eliminate 8 opponents', xp: 320 }, { k: 'opened', n: 6, t: 'Open 6 containers', xp: 160 }, { k: 'opened', n: 15, t: 'Open 15 containers', xp: 280 }, { k: 'dmg', n: 600, t: 'Deal 600 damage', xp: 220 }, { k: 'dmg', n: 1500, t: 'Deal 1,500 damage', xp: 340 }, { k: 'built', n: 25, t: 'Place 25 build pieces', xp: 170 }, { k: 'harvested', n: 500, t: 'Harvest 500 materials', xp: 180 },
  { k: 'top10', n: 1, t: 'Finish in the top 10', xp: 200 }, { k: 'top10', n: 3, t: 'Finish in the top 10 three times', xp: 360 }, { k: 'heads', n: 5, t: 'Land 5 headshots', xp: 220 }, { k: 'healed', n: 250, t: 'Restore 250 health or shield', xp: 160 }, { k: 'dist', n: 2500, t: 'Travel 2,500 metres on foot', xp: 150 }, { k: 'matches', n: 3, t: 'Complete 3 matches', xp: 200 }, { k: 'wins', n: 1, t: 'Outlast the Gale: win a match', xp: 500 },
];
export class Store {
  constructor() { this.ok = true; this.settings = defaultSettings(); this.p = defaultProfile(); this.load(); this.fillContracts(); }
  load() {
    let raw = null; try { raw = localStorage.getItem(KEY); localStorage.setItem(KEY + '.t', '1'); localStorage.removeItem(KEY + '.t'); } catch { this.ok = false; } if (!raw) return; try { const d = JSON.parse(raw); this.settings = merge(this.settings, d.settings || {}); this.p = merge(this.p, d.profile || {}); this.sanitize(); } catch { this.corrupt = true; try { localStorage.setItem(KEY + '.bad', raw); } catch { /* storage full */ } }
  }
  sanitize() {
    // A value of the wrong type falls back to its default
    const fix = (o, d) => { for (const k in d) if (k !== 'binds' && d[k] !== null && (typeof o[k] !== typeof d[k] || (typeof d[k] === 'number' && !Number.isFinite(o[k])))) o[k] = d[k]; }; fix(this.settings, defaultSettings()); fix(this.p, defaultProfile()); if (!['pc', 'chromebook'].includes(this.settings.mode)) this.settings.mode = null; if (!this.settings.binds || !this.settings.binds.key || !this.settings.binds.pad) this.settings.binds = defaultSettings().binds; fix(this.p.life = this.p.life || {}, defaultProfile().life);
    const s = this.settings, p = this.p, L = this.level.level; p.xp = Math.max(0, +p.xp || 0); if (!OUTFITS[p.outfit] || OUTFITS[p.outfit].lvl > L) p.outfit = 0; if (!GLIDERS[p.glider] || GLIDERS[p.glider].lvl > L) p.glider = 0; if (!TOOLS[p.tool] || TOOLS[p.tool].lvl > L) p.tool = 0; p.name = String(p.name || 'Drifter').slice(0, 16); if (!Array.isArray(p.history)) p.history = []; p.contracts = (Array.isArray(p.contracts) ? p.contracts : []).filter((c) => c && POOL[c.i]); for (const a of ACTIONS) { if (s.binds.key[a.id] === undefined) s.binds.key[a.id] = a.key; if (a.pad !== undefined && s.binds.pad[a.id] === undefined) s.binds.pad[a.id] = a.pad; } }
  save() { try { localStorage.setItem(KEY, JSON.stringify({ settings: this.settings, profile: this.p })); this.ok = true; } catch { this.ok = false; } return this.ok; }
  reset() { this.p = defaultProfile(); this.fillContracts(); this.save(); }
  get level() { return levelOf(this.p.xp); }
  fillContracts() { const p = this.p; while (p.contracts.length < 3) { const free = POOL.map((_, i) => i).filter((i) => !p.contracts.some((c) => POOL[c.i].k === POOL[i].k) && i !== p.lastDone); p.seed = (p.seed * 1103515245 + 12345) & 0x7fffffff; p.contracts.push({ i: free[p.seed % free.length], v: 0 }); } }
  contracts() { return this.p.contracts.map((c) => ({ ...POOL[c.i], v: Math.min(c.v, POOL[c.i].n), c })); }
  /** Record a finished match. Returns the itemised XP and everything newly unlocked. */
  record(r) {
    const p = this.p, L = p.life, s = r.stats, before = this.level.level, items = []; const add = (t, x) => { x = Math.round(x); if (x > 0) items.push([t, x]); };
    add(`Placement #${r.place}`, ((r.total - r.place) / Math.max(1, r.total - 1)) * 220); if (r.win) add('Last one standing', 350); add(`Eliminations ×${s.elims}`, s.elims * 45); add('Damage dealt', Math.min(200, s.dmg / 8)); add('Time survived', Math.min(160, r.time / 3)); add('Containers opened', Math.min(100, s.opened * 10)); add('Pieces built', Math.min(60, s.built * 2)); const mul = { relaxed: 0.8, standard: 1, veteran: 1.3 }[r.difficulty] || 1; if (mul !== 1) { const sum = items.reduce((a, b) => a + b[1], 0); items.push([mul > 1 ? 'Veteran bonus' : 'Relaxed adjustment', Math.round(sum * (mul - 1))]); }
    const d = { elims: s.elims, dmg: s.dmg, shots: s.shots, hits: s.hits, heads: s.heads, built: s.built, harvested: s.harvested, opened: s.opened, healed: s.healed, dist: s.dist, time: r.time, matches: 1, wins: r.win ? 1 : 0, top10: r.place <= 10 ? 1 : 0 }; for (const k in d) L[k] += d[k]; L.longest = Math.max(L.longest, s.longest); L.most = Math.max(L.most, s.elims); L.best = L.best ? Math.min(L.best, r.place) : r.place;
    const finished = []; for (const c of p.contracts) { const q = POOL[c.i]; c.v += d[q.k] || 0; if (c.v >= q.n) finished.push(c); } for (const c of finished) { items.push([`Contract: ${POOL[c.i].t}`, POOL[c.i].xp]); p.contracts.splice(p.contracts.indexOf(c), 1); p.lastDone = c.i; p.done++; } this.fillContracts();
    const total = Math.max(10, items.reduce((a, b) => a + b[1], 0)), from = p.xp; p.xp += total; const after = this.level.level, unlocks = []; for (const [list, type] of [[OUTFITS, 'Character'], [GLIDERS, 'Glider'], [TOOLS, 'Breaker finish']]) for (const [i, o] of list.entries()) if (o.lvl > before && o.lvl <= after) unlocks.push({ type, i, name: o.name });
    p.history.unshift({ d: Date.now(), place: r.place, total: r.total, elims: s.elims, dmg: Math.round(s.dmg), time: Math.round(r.time), diff: r.difficulty, xp: total }); p.history.length = Math.min(p.history.length, 12); this.save(); return { items, total, from, before, after, unlocks };
  }
}
function merge(base, o) { for (const k in o) { if (!(k in base)) { if (/^\d+$/.test(k) || k === 'lastDone') base[k] = o[k]; continue; } const b = base[k], v = o[k]; if (b && typeof b === 'object' && !Array.isArray(b)) { if (v && typeof v === 'object') merge(b, v); } else if (b === null || v === null || typeof b === typeof v) base[k] = v; } return base; }
