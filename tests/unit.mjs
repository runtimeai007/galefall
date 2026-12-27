// Rules tests on the real island. Usage: node tests/unit.mjs
import { island, Match } from './lib.mjs'; import { WEAPONS, ITEMS, STORM, BUILD } from '../src/sim/config.js'; import { Store, xpFor, levelOf } from '../src/progress.js';
const env = island(); let pass = 0, fail = 0; const DT = 1 / 60;
const ok = (n, c, x = '') => { if (c) pass++; else { fail++; console.log('FAIL', n, x); } };
const mk = (bots = 1, seed = 5) => { const m = new Match(env, { bots, seed, player: { name: 'T' } }), p = m.player; m.ship.active = false; for (const b of m.bots) b.update = () => {}; for (const c of m.chars) { c.mode = 'ground'; } place(m, p, 140, -20); m.bots.forEach((b, i) => place(m, b.c, 140 + i * 3, -44)); return m; };
const place = (m, c, x, z) => { c.x = x; c.z = z; c.y = m.world.floorAt(x, z, 120, 0.3) + 0.02; c.vx = c.vy = c.vz = 0; c.mode = 'ground'; c.grounded = true; };
const run = (m, s, f) => { for (let i = 0; i < s / DT; i++) { f && f(i); m.tick(DT); if (!f) m.player.cmd.jump = false; } };
const give = (m, c, id, rar = 1) => { const w = WEAPONS[id]; m.loot.take(c, m.loot.spawn({ kind: 'weapon', id, rar, mag: w.mag }, c.x, c.y, c.z)); c.ammo[w.ammo] = 200; };
const aimAt = (m, p, t, h = 1.1) => { p.cmd.aim = { x: t.x, y: t.y + h, z: t.z }; p.cmd.yaw = Math.atan2(-(t.x - p.x), -(t.z - p.z)); };

{ // movement
  const m = mk(), p = m.player; let z = p.z; p.cmd.mz = 1; p.cmd.yaw = 0; run(m, 1); const walk = z - p.z; ok('walks forward', walk > 2, walk); z = p.z; p.cmd.sprint = true; run(m, 1); ok('sprint is faster', z - p.z > walk * 1.15, z - p.z); p.cmd.sprint = false; p.cmd.crouch = true; run(m, 0.6); z = p.z; run(m, 1); ok('crouch is slower and lower', z - p.z < walk && p.h < 1.7, [z - p.z, p.h]); p.cmd.crouch = false; p.cmd.mz = 0; run(m, 0.5);
  const y = p.y; let top = y; p.cmd.jump = true; m.tick(DT); p.cmd.jump = false; run(m, 1.2, () => (top = Math.max(top, p.y))); ok('jump rises and lands', top - y > 0.8 && p.grounded, top - y); m.dispose(); }

for (const id in WEAPONS) { // every weapon can defeat a stationary opponent
  const w = WEAPONS[id], m = mk(), p = m.player, t = m.bots[0].c; place(m, t, 140, w.projectile ? -34 : -28); t.sh = 0; give(m, p, id, 2); run(m, 0.9); p.cmd.ads = true; const mag = p.held.mag; let i = 0; while (t.alive && i++ < 60 * 25) { aimAt(m, p, t); p.cmd.fire = i % 8 < 4 || w.auto; p.cmd.fireP = i % 8 === 0; m.tick(DT); }
  ok(`${id} defeats an opponent`, !t.alive && m.over && m.winner === p, `hp ${t.hp} mag ${mag}`); p.cmd.fire = false; m.dispose(); }

{ // reload and recoil
  const m = mk(), p = m.player; give(m, p, 'kestrel', 1); run(m, 0.8); p.held.mag = 3; const r = p.ammo.medium; p.cmd.reload = true; m.tick(DT); p.cmd.reload = false; ok('reload starts', p.reloadT > 0); run(m, 3); ok('reload fills from reserve', p.held.mag === WEAPONS.kestrel.mag && p.ammo.medium === r - (WEAPONS.kestrel.mag - 3), [p.held.mag, p.ammo.medium]); m.dispose(); }

{ // shields, healing, inventory
  const m = mk(), p = m.player; p.sh = 50; m.damage(p, 30, null, {}); ok('shield absorbs first', p.sh === 20 && p.hp === 100); m.damage(p, 60, null, {}); ok('overflow reaches health', p.sh === 0 && p.hp === 60, [p.sh, p.hp]);
  for (const [id, it] of Object.entries(ITEMS)) if (it.kind === 'heal') { p.hp = 30; p.sh = 0; p.slots.fill(null); m.loot.take(p, m.loot.spawn({ kind: 'item', id, n: 1 }, p.x, p.y, p.z)); p.cmd.sel = 0; run(m, 0.5); p.cmd.fireP = true; run(m, it.time + 0.6); ok(`${id} restores`, p.hp + p.sh > 30, [p.hp, p.sh]); run(m, 8); }
  p.slots.fill(null); for (const id of ['kestrel', 'thumper', 'wasp', 'longwatch', 'sidekick']) give(m, p, id); ok('five slots fill', p.slots.every(Boolean)); p.cmd.sel = 2; run(m, 0.5); const n = m.loot.items.length; m.loot.drop(p, 2); ok('drop leaves ground loot', p.slots[2] === null && m.loot.items.length === n + 1); m.dispose(); }

{ // building: place, cost, limits, support, collapse, damage
  const m = mk(), p = m.player; run(m, 0.3); p.mats.timber = 500; p.buildMat = 'timber'; const before = p.mats.timber; p.cmd.pitch = -0.1; const types = {}; for (const [type, yaw] of [['wall', 0], ['wall', 1.57], ['ramp', 3.14], ['floor', -1.57], ['roof', -1.57]]) { const r = m.build.place(p, type, yaw, -0.1); if (r) types[type] = 1; run(m, 0.2); }
  ok('all four piece types place', Object.keys(types).length === 4, Object.keys(types).join()); ok('pieces cost material', p.mats.timber === before - m.build.pieces.length * BUILD.cost, p.mats.timber); run(m, 6); const w = m.build.pieces.find((o) => o.build.type === 'wall'); ok('pieces harden', w.hp > 60, w.hp); m.combat.damageObj(w, 9999, p); ok('pieces can be destroyed', !w.alive && !m.build.pieces.includes(w)); m.dispose();
  const m2 = mk(), q = m2.player; q.mats.timber = 500; const base = m2.build.place(q, 'wall', 0, 0); run(m2, 0.5); const s = m2.build.pieces[0]; ok('wall on ground is supported', !!base && s.build.gr); q.cmd.yaw = 0; q.y += 0; const y0 = q.y; q.y = s.build.y + 3.4; q.vy = 0; const up = m2.build.place(q, 'wall', 0, 0); q.y = y0; ok('second storey attaches', !!up && m2.build.pieces.length === 2, m2.build.pieces.length); m2.combat.damageObj(s, 9999, q); run(m2, 1.5); ok('unsupported pieces collapse', m2.build.pieces.length === 0, m2.build.pieces.length); q.mats.timber = 5; ok('refuses without material', !m2.build.place(q, 'wall', 1.57, 0)); m2.dispose(); }

{ // harvesting and destructible world
  const m = mk(), p = m.player, tree = m.map.objList.find((o) => o.kind === 'tree' && o.alive && o.solids[0]), b = tree.solids[0]; const bx = b.x0 !== undefined ? (b.x0 + b.x1) / 2 : b.x ?? 0; if (Number.isFinite(bx)) { const n = p.matCount(); m.combat.damageObj(tree, 9999, p); ok('trees can be felled', !tree.alive); ok('dispose restores the island', (m.dispose(), tree.alive)); } else m.dispose();
  const m2 = mk(), h = m2.loot.chests.find((c) => c.type === 'chest'); const k = m2.loot.items.length; m2.loot.open(m2.player, h); ok('cache spills loot', h.open && m2.loot.items.length > k); m2.dispose(); }

{ // storm: all phases, damage, final zone
  const m = mk(3, 9), p = m.player; for (const c of m.chars) c.god = true; m.storm.start(); const seen = new Set(), rs = []; let last = 1e9, mono = true, inside = true; for (let i = 0; i < 700 * 10 && !(m.storm.state === 'final'); i++) { m.tick(0.1); seen.add(m.storm.phase); if (m.storm.r > last + 1e-6) mono = false; last = m.storm.r; if (m.storm.nr !== undefined && Math.hypot(m.storm.nx - m.storm.x, m.storm.nz - m.storm.z) > m.storm.r - m.storm.nr + 0.5) inside = false; }
  ok('storm runs every phase', seen.size >= STORM.length, [...seen].join()); ok('zone only shrinks', mono); ok('next zone is inside the current one', inside); ok('ends in a final small zone', m.storm.state === 'final' && m.storm.r < 30, m.storm.r); p.god = false; p.hp = 100; place(m, p, m.storm.x + m.storm.r + 60, m.storm.z); const hp = p.hp; run(m, 3); ok('storm hurts outside', p.hp < hp, p.hp); m.dispose(); }

{ // placement
  const m = mk(4), p = m.player; m.damage(m.bots[0].c, 999, p, {}); ok('elimination credited', p.stats.elims === 1 && m.bots[0].c.place === 5); m.damage(p, 999, m.bots[1].c, {}); ok('player placement', p.place === 4 && !p.alive); for (const b of m.bots.slice(2)) m.damage(b.c, 999, m.bots[1].c, {}); ok('last one standing wins', m.over && m.winner === m.bots[1].c); m.dispose(); }

{ // progression without storage available
  const s = new Store(); ok('store starts at level 1', s.level.level === 1 && s.contracts().length === 3); ok('level curve rises', xpFor(5) > xpFor(1)); ok('levels follow total xp', levelOf(xpFor(1) + xpFor(2)).level === 3); s.p.xp = -50; s.p.outfit = 99; s.settings.fov = 'x'; s.settings.mode = 'pc'; s.sanitize(); ok('repair keeps valid settings', s.settings.mode === 'pc'); ok('damaged saves are repaired', s.p.xp === 0 && s.p.outfit === 0 && Number.isFinite(+s.settings.fov), [s.p.xp, s.p.outfit, s.settings.fov]); }
console.log(`unit: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
