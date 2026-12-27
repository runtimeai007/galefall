// Randomised loot, containers, pickups and supply drops.
import { LOOT, WEAPONS, ITEMS, AMMO, MATS, MAT_KEYS, BUILD } from './config.js';
import { World } from './world.js';
import { d2 } from '../core/util.js';

let IID = 1;
export class Loot {
  constructor(m, map) { this.m = m; this.map = map; this.items = []; this.chests = []; this.drops = []; this.populate(); }
  weapon(table) { const r = this.m.rng, id = r.weighted(LOOT.weapons); let rar = r.weighted(table); const w = WEAPONS[id]; if (w.projectile && rar < 2) rar = 2; if (w.scope && rar < 1) rar = 1; return { kind: 'weapon', id, rar, mag: w.mag }; }
  item(id) { id = id ?? this.m.rng.weighted(LOOT.items); return { kind: 'item', id, n: ITEMS[id].give }; }
  ammo(id, k = 1) { id = id ?? this.m.rng.weighted([['light', 30], ['medium', 30], ['shells', 22], ['heavy', 14], ['rockets', 4]]); return { kind: 'ammo', id, n: Math.round(LOOT.ammoGive[id] * k) }; }
  spawn(data, x, y, z, pop = false) { const m = this.m, e = { ...data, uid: IID++, x, y, z, taken: false }; if (pop) { const a = m.rng.r(0, 6.28), d = m.rng.r(0.8, 1.8); let tx = x + Math.cos(a) * d, tz = z + Math.sin(a) * d; const l = m.world.los(x, y + 0.6, z, tx, y + 0.6, tz); if (!l) { tx = x; tz = z; } e.fx = x; e.fy = y + 0.7; e.fz = z; e.pt = m.time; e.x = tx; e.z = tz; e.y = m.world.floorAt(tx, tz, y + 1, 0.1) + 0.05; } this.items.push(e); m.emit('item', e); return e; }
  populate() {
    const m = this.m, r = m.rng;
    for (const p of this.map.loot) { if (!r.chance(0.74)) continue; const q = r.f(); if (q < 0.5) { const w = this.weapon(LOOT.floorRarity); this.spawn(w, p.x, p.y, p.z).src = p; this.spawn(this.ammo(WEAPONS[w.id].ammo), p.x + r.r(0.5, 0.8), p.y, p.z + r.r(-0.3, 0.3)).src = p; } else if (q < 0.77) this.spawn(this.item(), p.x, p.y, p.z).src = p; else if (q < 0.9) this.spawn(this.ammo(), p.x, p.y, p.z).src = p; else this.spawn({ kind: 'mat', id: r.pick(MAT_KEYS), n: 30 }, p.x, p.y, p.z).src = p; }
    const chest = (p, type) => { const o = m.world.add({ kind: type, mat: 'none', hp: Infinity, temp: true, solids: [World.box(p.x - (p.side === 'e' || p.side === 'w' ? 0.32 : 0.5), p.y, p.z - (p.side === 'e' || p.side === 'w' ? 0.5 : 0.32), p.x + (p.side === 'e' || p.side === 'w' ? 0.32 : 0.5), p.y + 0.62, p.z + (p.side === 'e' || p.side === 'w' ? 0.5 : 0.32))], vis: null }); this.chests.push({ type, x: p.x, y: p.y, z: p.z, side: p.side, up: p.up, b: p.b, open: false, o, hidden: p.hidden }); };
    for (const p of this.map.chests) if (p.hidden || r.chance(0.8)) chest(p, 'chest'); for (const p of this.map.ammo) if (r.chance(0.8)) chest(p, 'ammobox');
  }
  open(c, ch) {
    if (ch.open) return; ch.open = true; const m = this.m, r = m.rng, x = ch.x, y = ch.y, z = ch.z; c.stats.opened++;
    if (ch.type === 'drop') { for (let i = 0; i < 2; i++) { const w = this.weapon(LOOT.dropRarity); this.spawn(w, x, y, z, true); this.spawn(this.ammo(WEAPONS[w.id].ammo, 1.6), x, y, z, true); } this.spawn(this.item(r.pick(['tonic', 'medkit'])), x, y, z, true); this.spawn(this.item('battery'), x, y, z, true); this.spawn({ kind: 'mat', id: 'alloy', n: 80 }, x, y, z, true); }
    else if (ch.type === 'chest') { const w = this.weapon(LOOT.chestRarity); this.spawn(w, x, y, z, true); this.spawn(this.ammo(WEAPONS[w.id].ammo, 1.2), x, y, z, true); this.spawn(this.item(), x, y, z, true); if (r.chance(0.45)) this.spawn(this.item(r.pick(['cell', 'bandage'])), x, y, z, true); this.spawn({ kind: 'mat', id: r.pick(MAT_KEYS), n: 30 }, x, y, z, true); }
    else { this.spawn(this.ammo(), x, y, z, true); this.spawn(this.ammo(), x, y, z, true); this.spawn(this.ammo(undefined, 0.8), x, y, z, true); }
    m.emit('open', { c, ch }); m.noise(x, z, 22, c, 0.3);
  }
  remove(e) { e.taken = true; const i = this.items.indexOf(e); if (i >= 0) { this.items[i] = this.items[this.items.length - 1]; this.items.pop(); } this.m.emit('itemGone', e); }
  /** Give an entity to a character. Returns true if (partly) taken. */
  take(c, e, slot = null) {
    if (e.taken) return false; const m = this.m;
    if (e.kind === 'ammo' || e.kind === 'mat') { const bag = e.kind === 'ammo' ? c.ammo : c.mats, cap = e.kind === 'ammo' ? AMMO[e.id].max : BUILD.maxMat, n = Math.min(e.n, cap - bag[e.id]); if (n <= 0) return false; bag[e.id] += n; e.n -= n; m.emit('pickup', { c, e, n }); if (e.n <= 0) this.remove(e); return true; }
    if (e.kind === 'item') { const it = ITEMS[e.id]; for (const s of c.slots) if (s && s.id === e.id && s.n < it.stack) { const n = Math.min(e.n, it.stack - s.n); s.n += n; e.n -= n; m.emit('pickup', { c, e, n }); if (e.n <= 0) { this.remove(e); return true; } } }
    let i = slot ?? c.slots.findIndex((s) => !s); if (i < 0) i = c.sel >= 0 ? c.sel : 0; const old = c.slots[i]; c.slots[i] = e.kind === 'weapon' ? { kind: 'weapon', id: e.id, rar: e.rar, mag: e.mag } : { kind: 'item', id: e.id, n: e.n }; m.emit('pickup', { c, e, n: e.n }); this.remove(e);
    if (old) { this.spawn(old, c.x, c.y, c.z, true); if (i === c.sel) { c.reloadT = c.useT = 0; c.swapT = 0.3; m.emit('swap', c); } } else if (c.sel < 0 && e.kind === 'weapon' && !c.build && (c.isPlayer ? c.slots.filter((s) => s && s.kind === 'weapon').length === 1 : true)) { c.sel = i; c.swapT = 0.3; m.emit('swap', c); }
    return true;
  }
  drop(c, i) { const s = c.slots[i]; if (!s) return; c.slots[i] = null; this.spawn(s, c.x, c.y, c.z, true); if (c.sel === i) { c.sel = c.slots.findIndex((q) => q && q.kind === 'weapon'); c.reloadT = c.useT = 0; this.m.emit('swap', c); } }
  dropAll(c) { for (let i = 0; i < 5; i++) if (c.slots[i]) { this.spawn(c.slots[i], c.x, c.y, c.z, true); c.slots[i] = null; } for (const k in c.ammo) if (c.ammo[k] > 0) { this.spawn({ kind: 'ammo', id: k, n: c.ammo[k] }, c.x, c.y, c.z, true); c.ammo[k] = 0; } for (const k of MAT_KEYS) if (c.mats[k] > 0) { this.spawn({ kind: 'mat', id: k, n: Math.ceil(c.mats[k] * 0.7) }, c.x, c.y, c.z, true); c.mats[k] = 0; } }
  /** Best thing in reach for the interact prompt. */
  target(c) {
    let best = null, bs = 1e9; const fx = -Math.sin(c.yaw), fz = -Math.cos(c.yaw), test = (e, r, type) => { const dx = e.x - c.x, dz = e.z - c.z, d = Math.hypot(dx, dz); if (d > r || Math.abs(e.y - c.y) > 2) return; const s = d - ((dx * fx + dz * fz) / (d || 1)) * 0.9 + (type === 'chest' ? -0.8 : 0); if (s < bs) { bs = s; best = { type, e }; } };
    for (const e of this.items) if (e.kind === 'weapon' || e.kind === 'item') test(e, 2.3, 'item'); for (const h of this.chests) if (!h.open) test(h, 2.6, 'chest'); for (const h of this.drops) if (!h.open && h.landed) test(h, 3, 'chest'); return best;
  }
  callDrop(x, z) { const d = { type: 'drop', x, z, y: 150, ty: 0, side: 'n', up: 0, landed: false, open: false }; d.ty = this.m.world.floorAt(x, z, 200, 0.5); this.drops.push(d); this.m.emit('supply', d); }
  update(dt) {
    const m = this.m; for (const d of this.drops) if (!d.landed) { d.y -= (d.y - d.ty > 60 ? 16 : 5.5) * dt; if (d.y <= d.ty) { d.y = d.ty; d.landed = true; d.o = m.world.add({ kind: 'dropbox', mat: 'none', hp: Infinity, temp: true, solids: [World.box(d.x - 0.7, d.y, d.z - 0.7, d.x + 0.7, d.y + 1.2, d.z + 0.7)], vis: null }); m.emit('supplyLand', d); } }
    // Ammo and materials are collected by walking over them
    for (const c of m.chars) { if (!c.alive || c.mode !== 'ground') continue; for (let i = this.items.length - 1; i >= 0; i--) { const e = this.items[i]; if (!e) continue; const auto = e.kind === 'ammo' || e.kind === 'mat' || (c.isPlayer && e.kind === 'item' && m.time - (e.pt ?? -9) > 0.6 && c.slots.some((s) => s && s.id === e.id && s.n < ITEMS[e.id].stack)); if (auto && Math.abs(e.x - c.x) < 1.5 && Math.abs(e.z - c.z) < 1.5 && Math.abs(e.y - c.y) < 1.8 && m.time - (e.pt ?? -9) > 0.35) this.take(c, e); } }
  }
}
