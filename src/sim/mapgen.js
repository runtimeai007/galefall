// Handcrafted-by-code island: every location, prop, tree and loot spot.
import { World, F_NONAV } from './world.js';
import { Kit, L, FH, FACE, pb, pc } from './builder.js';
import { POIS, poi, BIOME } from './terrain.js';
import { RNG, vnoise, fbm } from '../core/util.js';
import { HALF } from './config.js';

const S = { // building styles
  cream: { wall: L.plaster, color: 0xefdcb8, trim: 0xfaf3e3, inner: 0xf0e6d2, roofC: 0xb9573c, roof: 'gable', mat: 'timber' },
  coral: { wall: L.plaster, color: 0xdf8a6b, trim: 0xfaf0dd, inner: 0xf0e2cc, roofC: 0x7f4636, roof: 'gable', mat: 'timber' },
  teal: { wall: L.siding, color: 0x5fa3a0, trim: 0xf5efe0, inner: 0xe3e6da, roofC: 0x46555c, roof: 'gable', mat: 'timber' },
  mustard: { wall: L.siding, color: 0xe0b257, trim: 0xfaf3e3, inner: 0xf2ead6, roofC: 0x6b4a3a, roof: 'gable', mat: 'timber' },
  white: { wall: L.siding, color: 0xf0ece0, trim: 0x3f7f86, inner: 0xe9e6da, roofC: 0x3f7f86, roof: 'gable', mat: 'timber' },
  brick: { wall: L.brick, color: 0xb5654a, trim: 0xefe3cb, inner: 0xe5d8c0, roofC: 0x55504b, roof: 'flat', mat: 'stone', hp: 260 },
  brick2: { wall: L.brick, color: 0x9c7a5e, trim: 0xe8dcc6, inner: 0xe5d8c0, roofC: 0x5a5650, roof: 'flat', mat: 'stone', hp: 260 },
  office: { wall: L.concrete, color: 0xd9d2c2, trim: 0x46565c, inner: 0xeeeae0, floor: L.ceramic, floorC: 0xb8b7ae, roofC: 0x8b8a84, roof: 'flat', mat: 'stone', hp: 280, glass: 0x7fb9c9, band: 0x3f7f86 },
  office2: { wall: L.concrete, color: 0xc98f6d, trim: 0x47423e, inner: 0xeee6da, floor: L.ceramic, floorC: 0xc2b39c, roofC: 0x8b8a84, roof: 'flat', mat: 'stone', hp: 280, glass: 0x9cc4c0, band: 0xf0e2c8 },
  office3: { wall: L.panel, color: 0x4f7f88, trim: 0xe8e2d2, inner: 0xe5eae6, floor: L.ceramic, floorC: 0x9fb0ae, roofC: 0x7c8584, roof: 'flat', mat: 'alloy', hp: 300, glass: 0xaedbe0, band: 0xe9b44c },
  ware: { wall: L.corrugated, color: 0x8fa5a2, trim: 0xd9822f, inner: 0xa9b3b0, innerL: L.corrugated, floor: L.concrete, floorC: 0x9b9a92, roofC: 0x66757a, roofL: L.corrugated, roof: 'gable', pitch: 0.3, mat: 'alloy', hp: 260, attic: false, door: 'garage', roofMat: 'alloy' },
  ware2: { wall: L.corrugated, color: 0xb8664a, trim: 0xe8dcc6, inner: 0xb0a89c, innerL: L.corrugated, floor: L.concrete, floorC: 0x9b9a92, roofC: 0x5c5f60, roofL: L.corrugated, roof: 'gable', pitch: 0.3, mat: 'alloy', hp: 260, attic: false, door: 'garage', roofMat: 'alloy' },
  barn: { wall: L.siding, color: 0xa8402f, trim: 0xf5efe0, inner: 0x9a6d45, innerL: L.boards, floor: L.boards, floorC: 0x9a7a55, roofC: 0x5c5653, roofL: L.corrugated, roof: 'gable', pitch: 0.85, mat: 'timber', door: 'garage' },
  cabin: { wall: L.boards, color: 0x8a5f3c, trim: 0xd9c39a, inner: 0xb58a5c, innerL: L.boards, roofC: 0x4d5a45, roof: 'gable', pitch: 0.8, mat: 'timber' },
  lab: { wall: L.panel, color: 0xe6e8e2, trim: 0xd9822f, inner: 0xdfe5e4, floor: L.ceramic, floorC: 0xa9b5b3, roofC: 0x9aa3a2, roof: 'flat', mat: 'alloy', hp: 300, glass: 0x7fc6cf },
  ruin: { wall: L.rock, color: 0xb3a78f, trim: 0x8d8573, inner: 0xa39880, innerL: L.rock, floor: L.rock, floorC: 0x9b9384, roof: 'none', mat: 'stone', hp: 320, ruin: 0.95, post: false },
  hut: { wall: L.siding, color: 0xf0d9a0, trim: 0xd1543d, inner: 0xe9dcc0, roofC: 0xd1543d, roof: 'hip', mat: 'timber' },
  bunker: { wall: L.concrete, color: 0x8c9186, trim: 0x55584f, inner: 0xa5a89c, innerL: L.concrete, floor: L.concrete, floorC: 0x85867c, roofC: 0x77796f, roof: 'flat', mat: 'stone', hp: 400 },
};
export const VENTS = [[-60, 96], [128, -112], [206, 62], [-262, 10], [-60, 262], [30, -286], [170, 262], [-296, -130], [330, -128]];

export function buildMap(world, seed = 20) {
  const k = new Kit(world, seed), T = world.t, rng = k.rng, paint = (type, x0, z0, x1, z1, c) => T.paints.push({ type, x0, z0, x1, z1, c });
  const house = (x, z, w, d, st, doors, o = {}) => k.building({ x, z, w, d, st, doors, ...o });

  // ---- MERIDIAN (city) -------------------------------------------------
  {
    const sx = [-42, 4, 50], sz = [-38, 8, 54];
    for (const x of sx) paint('street', x - 5, -84, x + 5, 100); for (const z of sz) paint('street', -88, z - 5, 92, z + 5);
    const bx = [[-79, -47], [-36, -4], [12, 44], [56, 88]], bz = [[-76, -44], [-32, 0], [16, 48], [60, 92]];
    for (const [a, b] of bx) for (const [c, d] of bz) paint('pave', a - 2, c - 2, b + 2, d + 2);
    const B = (i, j, dx, dz, w, d, f, st, doors, o = {}) => house(bx[i][0] + dx, bz[j][0] + dz, w, d, S[st], doors, { f, windows: ['office', 'office2', 'office3'].includes(st) ? 'office' : 'window', room: ['office', 'office2', 'office3'].includes(st) ? 'office' : 'home', base: 14.12, ...o });
    const shop = (st, c) => ({ st: { ...S[st], shop: true, color0: c } });
    B(0, 0, 4, 4, 4, 4, 2, 'brick', [['s', 1], ['e', 2]], { room: 'home' }); B(0, 0, 22, 12, 2, 4, 1, 'cream', [['e', 1], ['s', 0]], { room: 'shop' });
    B(1, 0, 2, 4, 4, 5, 4, 'office2', [['s', 1], ['e', 2], ['w', 3]], { roofAccess: true }); B(1, 0, 20, 8, 3, 4, 2, 'coral', [['e', 1], ['s', 1]], shop('coral', 0x3f7f86));
    B(2, 0, 2, 6, 5, 5, 3, 'brick2', [['s', 2], ['w', 1], ['n', 3]], { room: 'office', roofAccess: true });
    B(3, 0, 0, 8, 4, 4, 2, 'cream', [['w', 1], ['s', 2]], shop('cream', 0xd1743d)); B(3, 0, 18, 12, 3, 3, 1, 'mustard', [['s', 1]], { room: 'shop' });
    B(0, 1, 2, 2, 5, 4, 3, 'office', [['e', 1], ['s', 3]], { roofAccess: true }); B(0, 1, 6, 20, 5, 3, 1, 'brick', [['e', 1], ['s', 1]], { room: 'shop', st: { ...S.brick, shop: true } });
    B(1, 1, 2, 4, 6, 6, 6, 'office3', [['e', 2], ['s', 2], ['w', 4]], { roofAccess: true, density: 0.5 });
    B(2, 1, 4, 2, 5, 5, 5, 'office', [['w', 2], ['s', 2], ['e', 1]], { roofAccess: true, density: 0.5 });
    B(3, 1, 0, 2, 4, 5, 4, 'office2', [['w', 1], ['s', 1]], { roofAccess: true }); B(3, 1, 18, 6, 3, 4, 2, 'teal', [['s', 1], ['w', 2]]);
    B(0, 2, 0, 4, 5, 6, 2, 'brick2', [['e', 1], ['n', 2], ['s', 3]], { room: 'hall', st: { ...S.brick2, band: 0xefe3cb } });
    B(1, 2, 2, 0, 4, 4, 3, 'coral', [['n', 1], ['e', 2]], shop('coral', 0xe0b257)); B(1, 2, 20, 16, 3, 4, 2, 'white', [['e', 1], ['w', 2]]);
    B(3, 2, 0, 4, 4, 4, 3, 'office3', [['w', 1], ['n', 2]], { roofAccess: true }); B(3, 2, 18, 0, 3, 3, 2, 'coral', [['n', 1], ['w', 1]]);
    B(0, 3, 10, 0, 5, 4, 2, 'teal', [['n', 2], ['e', 1]], shop('teal', 0xefdcb8));
    B(1, 3, 0, 0, 4, 4, 2, 'mustard', [['n', 1], ['e', 2]], shop('mustard', 0x3f7f86)); B(1, 3, 20, 2, 3, 4, 3, 'brick', [['n', 1], ['e', 1]]);
    B(2, 3, 2, 2, 6, 5, 2, 'office', [['n', 2], ['w', 1], ['s', 3]], { room: 'lab' });
    B(3, 3, 0, 0, 4, 4, 2, 'cream', [['n', 1], ['w', 2]]);
    // Beacon plaza
    paint('plaza', 11, 15, 46, 49);
    house(22, 26, 3, 3, { ...S.ruin, ruin: undefined, wall: L.concrete, color: 0xf0e2c8, inner: 0xefe6d2, trim: 0xd9822f, hp: 400, roof: 'flat', post: true, roofC: 0xb9a88c, band: 0xd1543d }, [['n', 1], ['s', 1], ['w', 1], ['e', 1]], { f: 4, base: 14.12, roofAccess: true, room: 'lab', density: 0.35, name: 'Beacon' });
    const by = 14.12 + 4 * FH; // open steel spire on the roof
    k.obj('spire', 'alloy', Infinity, [World.cyl(28, 32, 0.8, by, by + 17)], [pc(28, by, 32, 1.6, 0.35, 17, L.panel, 0xefe6d2, { n: 8 }), pc(28, by + 4, 32, 2.6, 2.6, 0.35, L.panel, 0xd1543d, { n: 16 }), pc(28, by + 9, 32, 1.9, 1.9, 0.3, L.panel, 0xd1543d, { n: 16 }), pc(28, by + 17, 32, 0.6, 0.6, 1, L.plain, 0xffd08a, { n: 12, e: 2 })]);
    k.animated.push({ x: 28, y: by + 13, z: 32, axis: 'y', speed: 0.7, parts: [0, 1, 2, 3].map((i) => ({ k: 'b', x: Math.cos(i * 1.571) * 2.6, y: 0, z: Math.sin(i * 1.571) * 2.6, sx: 3.6, sy: 1.5, sz: 0.12, ry: -i * 1.571, l: L.panel, c: i % 2 ? 0xf0b44c : 0xd1543d })) });
    for (const [x, z] of [[15, 20], [42, 20], [15, 44], [42, 44]]) { k.prop('planter', 'stone', 120, x - 1.6, 14, z - 1.6, x + 1.6, 14.7, z + 1.6, [pb(x - 1.6, 14, z - 1.6, x + 1.6, 14.7, z + 1.6, L.concrete, 0xd8cdb5), pb(x - 1.4, 14.7, z - 1.4, x + 1.4, 14.74, z + 1.4, L.plain, 0x5b4632)]); trees.push([x, 14.7, z, 'maple', 0.75]); }
    for (const [x, z, a] of [[19, 22, 0], [36, 22, 0], [19, 42, 0], [36, 42, 0]]) k.bench(x, z, a);
    // Street dressing
    for (const x of sx) for (let z = -72; z < 96; z += 24) { if (sz.some((q) => Math.abs(q - z) < 7)) continue; k.lamp(x - 6.2, z, 1); if (rng.chance(0.5)) k.lamp(x + 6.2, z + 10, -1); if (rng.chance(0.62)) k.car(x + (rng.chance(0.5) ? 3 : -3), z + rng.r(2, 8), 1, undefined, rng.pick(['car', 'car', 'van', 'pickup'])); }
    for (const z of sz) for (let x = -78; x < 88; x += 26) { if (sx.some((q) => Math.abs(q - x) < 8)) continue; k.lamp(x, z - 6.2, 1); if (rng.chance(0.62)) k.car(x + rng.r(0, 5), z + (rng.chance(0.5) ? 3 : -3), 0, undefined, rng.pick(['car', 'car', 'van', 'pickup'])); }
    for (let i = 0; i < 26; i++) { const x = rng.r(-80, 88), z = rng.r(-76, 94), y = T.height(x, z); if (T.paints.some((p) => p.type === 'street' && x > p.x0 && x < p.x1 && z > p.z0 && z < p.z1)) continue; if (!world.free(x, y, z, 1.6, 2)) continue; rng.chance(0.5) ? k.stack(x, y, z) : rng.chance(0.4) ? k.barrel(x, y, z, undefined, rng.chance(0.4)) : dumpster(k, x, z); }
    for (let i = 0; i < 26; i++) { const x = rng.r(-84, 92), z = rng.r(-80, 98); if (world.free(x, 14.1, z, 1.2)) k.loot.push({ x, y: 14.05, z, up: 0 }); }
  }
  // ---- MILLBROOK --------------------------------------------------------
  {
    const p = poi('town'), X = p.x, Z = p.z, y = p.h + 0.12; paint('street', X - 4, Z - 46, X + 4, Z + 46); paint('street', X - 46, Z - 4, X + 46, Z + 4);
    house(X - 28, Z - 30, 4, 4, S.cream, [['e', 1], ['s', 2]], { f: 2, base: y }); house(X + 10, Z - 32, 4, 5, S.brick, [['w', 2], ['s', 1]], { f: 2, base: y, room: 'office', roofAccess: true });
    house(X - 30, Z + 10, 5, 3, { ...S.mustard, chimney: true }, [['n', 2], ['e', 1]], { f: 2, base: y }); house(X + 10, Z + 10, 3, 4, { ...S.teal, shop: true }, [['w', 1], ['n', 1]], { base: y, room: 'shop' }); house(X + 28, Z + 12, 4, 3, S.coral, [['n', 1], ['w', 1]], { f: 2, base: y });
    house(X - 44, Z - 26, 3, 3, S.white, [['e', 1]], { base: y }); house(X + 32, Z - 28, 3, 4, { ...S.white, pitch: 1.1, attic: true }, [['w', 1], ['s', 1]], { base: y, name: 'Chapel', room: 'hall', h: 4.6, chest: 1.5 });
    k.obj('spire', 'timber', 400, [World.box(X + 36, y, Z - 34, X + 40, y + 11, Z - 30)], [pb(X + 36, y, Z - 34, X + 40, y + 11, Z - 30, L.siding, 0xf0ece0), { k: 'p', x: X + 38, y: y + 11, z: Z - 32, sx: 5, sy: 6, sz: 5, l: L.tiles, c: 0x3f7f86 }]);
    k.tank(X - 38, Z + 34, 3.4, 9, 0xd8cdb5, { top: 0.1, cap: 2.4, capC: 0x3f7f86 });
    k.fence(X - 46, Z + 6, X - 46, Z + 30, 'white'); k.fence(X - 30, Z + 26, X - 10, Z + 26, 'white'); k.fence(X + 26, Z + 28, X + 46, Z + 28, 'white', 2);
    for (const [a, b, c] of [[5.5, -20, 1], [-5.5, 18, 1], [5.5, 34, 1], [-22, 5.5, 0], [30, -5.5, 0]]) k.lamp(X + a, Z + b, a > 0 ? -1 : 1);
    k.car(X + 2, Z - 18, 1); k.car(X - 20, Z + 2, 0, undefined, 'pickup'); k.car(X + 26, Z - 2, 0, undefined, 'van'); k.bench(X + 7, Z - 6, 0); k.sign(X + 7, Z + 44, 0, 'MILLBROOK');
  }
  // ---- JUNIPER ROW (suburb) ----------------------------------------------
  {
    const p = poi('suburb'), X = p.x, Z = p.z, y = p.h + 0.12; paint('street', X - 50, Z - 4, X + 50, Z + 4); paint('street', X - 4, Z - 48, X + 4, Z + 48);
    const st = ['teal', 'cream', 'coral', 'white', 'mustard']; let q = 0;
    for (const [dx, dz, w, d, f, dr] of [[-46, -26, 4, 4, 2, 's'], [-24, -28, 4, 4, 1, 's'], [10, -28, 4, 4, 2, 's'], [32, -26, 4, 3, 1, 's'], [-46, 10, 4, 4, 1, 'n'], [-24, 10, 4, 4, 2, 'n'], [10, 10, 4, 4, 1, 'n'], [32, 10, 4, 4, 2, 'n']]) {
      house(X + dx, Z + dz, w, d, { ...S[st[q++ % 5]], chimney: f > 1 }, [[dr, 1], [dr === 's' ? 'n' : 's', 2], ...(rng.chance(0.5) ? [['e', 1]] : [])], { f, base: y });
      const fz = dr === 's' ? Z + dz - 9 : Z + dz + d * 4 + 9; k.fence(X + dx, fz, X + dx + 16, fz, 'white', rng.i(0, 3)); if (rng.chance(0.7)) k.car(X + dx + 18.4, Z + dz + d * 2, 1);
      if (rng.chance(0.5)) pool(k, T, X + dx + 3, fz + (dr === 's' ? 2 : -6));
    }
    for (const dx of [-36, -12, 14, 40]) { k.lamp(X + dx, Z + 5.4, 1); } k.car(X + 20, Z + 2, 0); k.car(X - 30, Z - 2, 0, undefined, 'pickup'); k.sign(X - 48, Z + 7, 0, 'JUNIPER ROW');
  }
  // ---- COPPERLINE WORKS ----------------------------------------------------
  {
    const p = poi('factory'), X = p.x, Z = p.z, y = p.h + 0.12; paint('concrete', X - 52, Z - 48, X + 52, Z + 48);
    house(X - 44, Z - 40, 8, 7, S.ware, [['s', 2], ['s', 5], ['e', 3], ['w', 3]], { h: 6.4, base: y, room: 'hall', windows: 'none', density: 0.75, chest: 1.6, name: 'Smelter' });
    house(X + 6, Z - 42, 7, 5, S.ware2, [['s', 1], ['s', 4], ['w', 2]], { h: 5.4, base: y, room: 'hall', windows: 'none', density: 0.7, chest: 1.5 });
    house(X - 42, Z + 14, 5, 4, { ...S.lab, wall: L.brick, color: 0x9a5540, inner: 0xd8d2c4 }, [['n', 2], ['e', 1]], { f: 3, base: y, room: 'office', windows: 'office', roofAccess: true });
    house(X + 14, Z + 18, 7, 5, S.ware, [['n', 1], ['n', 4], ['e', 2]], { h: 5.4, base: y, room: 'hall', windows: 'none', density: 0.7 });
    for (const [a, b] of [[-14, 22], [-14, 32]]) { const g = T.height(X + a, Z + b); k.obj('stack', 'stone', Infinity, [World.cyl(X + a, Z + b, 1.9, g - 1, g + 34)], [pc(X + a, g - 1, Z + b, 2.1, 1.2, 35, L.brick, 0xa5563f, { n: 14 }), pc(X + a, g + 30, Z + b, 1.42, 1.38, 1.4, L.plain, 0xefe6d2, { n: 14 }), pc(X + a, g + 26, Z + b, 1.5, 1.46, 1.4, L.plain, 0xefe6d2, { n: 14 })]); k.smokes = k.smokes || []; k.smokes.push({ x: X + a, y: g + 35, z: Z + b }); }
    k.tank(X + 44, Z - 12, 4, 9, 0xd9822f, { top: 0.6, cap: 1.2 }); k.tank(X + 44, Z + 0, 4, 9, 0xefe6d2, { top: 0.6, cap: 1.2 }); k.tank(X - 8, Z - 2, 2.4, 5, 0x3f7f86);
    pipe(k, X - 8, Z - 2, X + 40, Z - 6, y + 4.6); for (let i = 0; i < 7; i++) k.barrel(X + rng.r(-6, 8), T.height(X, Z), Z + rng.r(6, 14), undefined, rng.chance(0.55));
    for (const [a, b, c, l] of [[-24, 4, 0, 0], [-24, 4, 0, 1], [-32, 6, 0, 0], [20, 6, 0, 0], [28, 8, 1, 0]]) k.container(X + a, Z + b, c, l, rng.pick([0xd1543d, 0x3f7f86, 0xe0b04a, 0x7d8f8f]), undefined, l === 0 && a === -32);
    k.fence(X - 54, Z - 50, X + 54, Z - 50, 'chain', 6); k.fence(X - 54, Z - 50, X - 54, Z + 50, 'chain', 11); k.fence(X - 54, Z + 50, X + 54, Z + 50, 'chain', 13); k.car(X + 2, Z + 40, 1, 0xe0b04a, 'pickup'); k.car(X - 50, Z + 6, 1, undefined, 'van');
    for (const [a, b] of [[-46, 0], [6, 4], [48, 40]]) k.lamp(X + a, Z + b);
  }
  // ---- PORT VESPER ---------------------------------------------------------
  {
    const p = poi('port'), X = p.x, Z = p.z, y = p.h + 0.12; paint('concrete', X - 46, Z - 44, X + 46, Z + 44); const cols = [0xd1543d, 0x3f7f86, 0xe0b04a, 0x6d8f5a, 0xefe6d2, 0x46606a];
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { const x = X - 36 + i * 9, z = Z - 34 + j * 7.5; if (rng.chance(0.12)) continue; const n = rng.i(1, 3); for (let l = 0; l < n; l++) k.container(x + (l ? rng.r(-0.5, 0.5) : 0), z, 0, l, rng.pick(cols), undefined, l === 0 && rng.chance(0.3)); }
    for (let i = 0; i < 4; i++) { const n = rng.i(1, 2); for (let l = 0; l < n; l++) k.container(X + 10 + i * 5.4, Z - 28, 1, l, rng.pick(cols), undefined, l === 0 && i === 2); }
    house(X - 36, Z + 8, 7, 5, S.ware2, [['n', 1], ['n', 5], ['e', 2]], { h: 5.4, base: y, room: 'hall', windows: 'none', density: 0.8, chest: 1.6 }); house(X + 8, Z + 14, 4, 4, { ...S.white, roof: 'flat', roofC: 0x8b8a84 }, [['n', 1], ['w', 2]], { f: 2, base: y, room: 'office', roofAccess: true });
    crane(k, X + 34, Z - 14, 0xd9822f); crane(k, X + 34, Z + 12, 0x3f7f86);
    for (let i = 0; i < 5; i++) k.stack(X + rng.r(-4, 6), T.height(X, Z), Z + rng.r(-14, 6)); k.car(X - 6, Z + 34, 0, 0xefe6d2, 'van');
    // Moored freighter "Amaranth"
    const sx = X + 66, y0 = 0.3; const hull = (x0, y0_, z0, x1, y1, z1, l, c) => k.obj('hull', 'alloy', 700, [World.box(x0, y0_, z0, x1, y1, z1)], [pb(x0, y0_, z0, x1, y1, z1, l, c)]);
    for (let q = 0; q < 6; q++) hull(sx - 7, y0 - 5, Z - 36 + q * 12, sx + 7, y0 + 3.6, Z - 24 + q * 12, L.panel, 0x8f3d31); for (const s of [-1, 1]) for (let q = 0; q < 6; q++) if (!(s < 0 && q === 2)) hull(sx + s * 7 - 0.15, y0 + 3.6, Z - 36 + q * 12, sx + s * 7 + 0.15, y0 + 4.6, Z - 24 + q * 12, L.panel, 0xefe6d2);
    house(sx - 6, Z + 20, 3, 3, { ...S.lab, floorC: 0x9a7a55 }, [['n', 1], ['s', 1]], { f: 2, base: y0 + 3.6, roofAccess: true, chest: 2, room: 'office' }); for (const [a, b, l] of [[-3, -26, 0], [3, -26, 0], [-3, -26, 1], [3, -16, 0]]) k.container(sx + a, Z + b, 1, l, rng.pick(cols), y0 + 3.6);
    k.obj('ramp', 'timber', 300, [World.ramp(sx - 27, T.height(sx - 27, Z - 6) - 0.1, Z - 8.4, sx - 7, y0 + 3.6, Z - 3.6, 0)], [{ k: 'r', x0: sx - 27, y0: T.height(sx - 27, Z - 6) - 0.1, z0: Z - 8.4, x1: sx - 7, y1: y0 + 3.6, z1: Z - 3.6, dir: 0, l: L.boards, c: 0x9a7a55, th: 0.25 }]);
    k.chests.push({ x: sx, y: y0 + 3.6, z: Z - 30, side: 'n', up: 0, hidden: true });
  }
  // ---- SALTWICK --------------------------------------------------------------
  {
    const p = poi('fishing'), X = p.x, Z = p.z, y = p.h + 0.12; paint('street', X - 44, Z - 3, X + 44, Z + 3);
    const st = ['white', 'teal', 'mustard', 'coral']; let q = 0;
    for (const [dx, dz, w, d, f, s] of [[-42, -20, 3, 3, 2, 's'], [-26, -22, 4, 4, 1, 's'], [-4, -22, 4, 4, 2, 's'], [18, -20, 3, 3, 1, 's'], [-40, 8, 4, 3, 1, 'n'], [-18, 8, 3, 4, 2, 'n'], [2, 8, 5, 4, 1, 'n'], [28, 8, 3, 4, 2, 'n']]) house(X + dx, Z + dz, w, d, { ...S[st[q++ % 4]], shop: q === 7 }, [[s, 1], [s === 's' ? 'n' : 's', 1]], { f, base: y, room: q === 7 ? 'shop' : 'home' });
    // Jetty
    const jz = Z + 30; for (let i = 0; i < 12; i++) { const x = X + 40 + i * 4, g = T.height(x + 2, jz); if (g > 3.4) continue; k.obj('pier', 'timber', 160, [World.box(x, 1.5, jz - 2, x + 4, 1.8, jz + 2)], [pb(x, 1.55, jz - 2, x + 4, 1.8, jz + 2, L.boards, 0xa07c55), pc(x + 0.3, -5, jz - 1.8, 0.16, 0.16, 7.6, L.bark, 0x6d5138, { n: 6 }), pc(x + 0.3, -5, jz + 1.8, 0.16, 0.16, 7.6, L.bark, 0x6d5138, { n: 6 })]); if (i === 9) k.chests.push({ x: x + 2, y: 1.8, z: jz + 1.2, side: 's', up: 0 }); }
    for (const [a, b] of [[62, 24], [70, 36], [80, 23]]) boat(k, X + a, Z + b, rng.pick([0xd1543d, 0x3f7f86, 0xefe6d2])); for (const a of [-30, -6, 20]) k.lamp(X + a, Z + 4.4); k.car(X - 14, Z - 1, 0, undefined, 'pickup'); k.car(X + 34, Z + 1, 0); k.sign(X - 46, Z + 6, 1, 'SALTWICK');
    for (let i = 0; i < 6; i++) k.stack(X + rng.r(34, 42), T.height(X + 38, Z), Z + rng.r(-24, 24));
  }
  // ---- GOLDENROD FARM ---------------------------------------------------------
  {
    const p = poi('farm'), X = p.x, Z = p.z, y = p.h + 0.12;
    house(X - 28, Z - 30, 6, 7, S.barn, [['s', 2], ['n', 3], ['e', 3]], { h: 5.6, base: y, room: 'hall', windows: 'none', density: 0.55, chest: 1.6, name: 'Barn' }); house(X + 14, Z - 34, 5, 4, { ...S.white, chimney: true, roofC: 0x7f4636, trim: 0xa8402f }, [['s', 2], ['n', 1], ['w', 1]], { f: 2, base: y }); house(X + 18, Z + 18, 4, 3, S.barn, [['n', 1], ['w', 1]], { h: 4, base: y, room: 'hall', windows: 'none' });
    k.tank(X - 38, Z - 22, 3, 13, 0xc9cfc9, { l: L.corrugated, top: 0.15, cap: 2 }); k.tank(X - 38, Z - 14, 3, 11, 0xc9cfc9, { l: L.corrugated, top: 0.15, cap: 2 });
    const wx = X + 44, wz = Z - 10, g = T.height(wx, wz); k.obj('windmill', 'timber', 700, [World.cyl(wx, wz, 2.6, g - 1, g + 13)], [pc(wx, g - 1, wz, 3.3, 2, 14, L.siding, 0xf0ece0, { n: 8 }), pc(wx, g + 13, wz, 2.3, 0.2, 2.6, L.tiles, 0xa8402f, { n: 8 }), pb(wx - 0.6, g, wz + 2.7, wx + 0.6, g + 2.3, wz + 3.15, L.boards, 0x7c5636)]);
    k.animated.push({ x: wx, y: g + 11.6, z: wz + 2.9, axis: 'z', speed: 0.55, parts: [0, 1, 2, 3].flatMap((i) => { const a = i * 1.571; return [{ k: 'b', x: Math.cos(a) * 3.6, y: Math.sin(a) * 3.6, z: 0, sx: 7.2, sy: 0.16, sz: 0.16, rz: a, l: L.boards, c: 0x7c5636 }, { k: 'b', x: Math.cos(a) * 4.2 - Math.sin(a) * 0.5, y: Math.sin(a) * 4.2 + Math.cos(a) * 0.5, z: 0, sx: 5.4, sy: 1, sz: 0.05, rz: a, l: L.fabric, c: 0xf3ead7 }]; }) });
    paint('dirt', X - 34, Z - 36, X + 40, Z + 34); T.crops = [[X - 100, Z - 50, X - 48, Z + 6, 0xe3b94b], [X - 98, Z + 16, X - 42, Z + 62, 0x8aa04a], [X + 54, Z - 6, X + 98, Z + 40, 0xe3b94b], [X - 20, Z + 46, X + 34, Z + 84, 0xd98f3f]]; for (const c of T.crops) paint('crop', ...c);
    for (let i = 0; i < 16; i++) { const x = X + rng.r(-90, 90), z = Z + rng.r(-50, 70), yy = T.height(x, z); if (!world.free(x, yy, z, 1.4) || T.roadDist(x, z) < 3) continue; k.obj('hay', 'timber', 60, [World.cyl(x, z, 1, yy, yy + 1.4)], [{ k: 'c', x, y: yy + 0.95, z, r0: 1, r1: 1, sy: 1.5, n: 14, rx: Math.PI / 2, ry: rng.r(0, 3), l: L.fabric, c: 0xd9b45a }]); }
    k.fence(X - 34, Z + 36, X + 40, Z + 36, 'wood', 9); k.fence(X + 40, Z - 36, X + 40, Z + 36, 'wood', 6); k.car(X + 4, Z - 6, 1, 0x5d7f57, 'pickup'); k.car(X - 4, Z + 20, 0, 0xd1543d, 'pickup'); k.sign(X + 44, Z + 12, 1, 'GOLDENROD');
  }
  // ---- THORNWOOD ----------------------------------------------------------------
  {
    const p = poi('forest'), X = p.x, Z = p.z, y = p.h + 0.12;
    house(X - 20, Z - 20, 4, 3, { ...S.cabin, chimney: true }, [['s', 1], ['e', 1]], { f: 2, base: y }); house(X + 8, Z - 18, 3, 3, S.cabin, [['s', 1]], { base: y }); house(X - 6, Z + 8, 4, 4, { ...S.cabin, roofC: 0x6b4a3a }, [['n', 1], ['w', 2]], { base: y, room: 'hall' });
    campfire(k, X - 2, Z - 2); for (let i = 0; i < 4; i++) logs(k, X + rng.r(-26, 26), Z + rng.r(-26, 26)); tower(k, X + 26, Z + 16);
    const q = [-196, 300]; const yy = T.height(...q) + 0.15; house(q[0] - 6, q[1] - 6, 3, 3, { ...S.cabin, roofC: 0x5b3b33 }, [['e', 1]], { base: yy, chest: 3 }); k.chests.push({ x: q[0], y: yy, z: q[1], side: 'w', up: 0, hidden: true });
  }
  // ---- ECHO ARRAY -----------------------------------------------------------------
  {
    const p = poi('array'), X = p.x, Z = p.z, y = p.h + 0.12; paint('concrete', X - 22, Z - 22, X + 22, Z + 22);
    house(X - 20, Z - 6, 4, 4, S.lab, [['e', 1], ['s', 2]], { f: 2, base: y, room: 'lab', windows: 'office', roofAccess: true, chest: 1.6 });
    for (const [a, b, s, r] of [[12, -10, 1.25, 0.6], [14, 13, 0.9, 2.2]]) { const g = T.height(X + a, Z + b); k.obj('dishbase', 'alloy', 600, [World.cyl(X + a, Z + b, 1.8 * s, g - 1, g + 6 * s)], [pc(X + a, g - 1, Z + b, 2.4 * s, 1.3 * s, 7 * s + 1, L.concrete, 0xd8d6cc, { n: 12 })]); k.animated.push({ x: X + a, y: g + 7 * s, z: Z + b, axis: 'y', speed: 0.12, sway: 0.9, phase: r, parts: [{ k: 'd', x: 0, y: 2.2 * s, z: -1.4 * s, r: 7 * s, l: L.panel, c: 0xeeece4, rx: -0.9 }, { k: 'c', x: 0, y: 4 * s, z: -4 * s, r0: 0.12, r1: 0.12, sy: 6 * s, n: 6, rx: -0.9, l: L.plain, c: 0x59666a }, { k: 's', x: 0, y: 6 * s, z: -6.2 * s, sx: 0.5 * s, sy: 0.5 * s, sz: 0.5 * s, seed: 1, l: L.plain, c: 0xd1543d }] }); }
    k.fence(X - 26, Z - 26, X + 26, Z - 26, 'chain', 5); k.fence(X + 26, Z - 26, X + 26, Z + 26, 'chain', 9); k.stack(X - 2, T.height(X, Z + 14), Z + 14); k.car(X + 2, Z - 16, 0, 0xefe6d2, 'pickup'); k.lamp(X, Z + 4);
  }
  // ---- OLD BASTION (abandoned fort) --------------------------------------------------
  {
    const p = poi('bastion'), X = p.x, Z = p.z, y = p.h + 0.12; paint('rubble', X - 30, Z - 30, X + 30, Z + 30);
    house(X - 14, Z - 12, 7, 6, S.ruin, [['e', 2], ['s', 1], ['w', 3]], { base: y, h: 5, room: 'ruin', chest: 1.8, density: 0.4 });
    for (const [a, b] of [[-28, -28], [22, -28], [-28, 22], [22, 22]]) { if (a === 22 && b === 22) { house(X + a - 3, Z + b - 6, 3, 3, { ...S.ruin, ruin: undefined, color: 0xb3a78f, roof: 'flat', roofC: 0x9b9384, parapet: 0xa99d86 }, [['w', 1], ['n', 1]], { f: 3, base: y, h: 3.2, roofAccess: true, room: 'ruin', windows: 'window', broken: true, chest: 1.6 }); continue; } const h = rng.r(4, 9), g = T.height(X + a + 3, Z + b + 3); k.obj('turret', 'stone', 800, [World.cyl(X + a + 3, Z + b + 3, 3.2, g - 2, g + h)], [pc(X + a + 3, g - 2, Z + b + 3, 3.5, 3.1, h + 2, L.rock, 0xb3a78f, { n: 12 }), ...[0, 1, 2, 3, 4].map((i) => pb(X + a + 3 + Math.cos(i * 1.3) * 2.8 - 0.5, g + h, Z + b + 3 + Math.sin(i * 1.3) * 2.8 - 0.5, X + a + 3 + Math.cos(i * 1.3) * 2.8 + 0.5, g + h + 0.9, Z + b + 3 + Math.sin(i * 1.3) * 2.8 + 0.5, L.rock, 0xa99d86))]); }
    for (const [ax, a, b, n] of [[0, -21, -26, 10], [1, -26, -20, 10], [0, -21, 27, 9]]) for (let i = 0; i < n; i++) if (rng.chance(0.8)) k.panel(ax, X + a + (ax ? 0 : i * 4), Z + b + (ax ? i * 4 : 0), T.height(X + a + (ax ? 0 : i * 4 + 2), Z + b + (ax ? i * 4 + 2 : 0)) - 0.4, -1, 'ruin', S.ruin, { t: 0.4, h: 4.4, ruin: 0.9, noInner: true });
    for (let i = 0; i < 9; i++) k.rubble(X + rng.r(-24, 24), T.height(X, Z), Z + rng.r(-24, 24)); k.chests.push({ x: X, y, z: Z, side: 'n', up: 0 });
  }
  // ---- THE CUT (quarry) -----------------------------------------------------------------
  {
    const p = poi('quarry'), X = p.x, Z = p.z, y = p.h + 0.12; paint('gravel', X - 30, Z - 30, X + 30, Z + 30);
    house(X - 20, Z + 2, 3, 3, S.ware, [['e', 1], ['n', 1]], { h: 4, base: y, room: 'hall', windows: 'none', chest: 2 }); for (let i = 0; i < 12; i++) k.rock(X + rng.r(-30, 30), Z + rng.r(-30, 30), rng.r(1, 2.8), 0xb0a48e);
    { const ex = X + 8, ez = Z - 8, g = T.height(ex, ez); k.obj('digger', 'alloy', 500, [World.box(ex - 2, g, ez - 1.6, ex + 2, g + 3.2, ez + 1.6)], [pb(ex - 2.2, g, ez - 1.7, ex + 2.2, g + 0.9, ez - 0.8, L.plain, 0x33383a), pb(ex - 2.2, g, ez + 0.8, ex + 2.2, g + 0.9, ez + 1.7, L.plain, 0x33383a), pb(ex - 1.8, g + 1, ez - 1.4, ex + 1.6, g + 2, ez + 1.4, L.panel, 0xe0a63a), pb(ex + 0.2, g + 2, ez - 1.2, ex + 1.6, g + 3.4, ez + 0.2, L.glass, 0x2c3a40), { k: 'b', x: ex + 3.4, y: g + 3.4, z: ez + 0.6, sx: 4.6, sy: 0.5, sz: 0.45, rz: 0.6, l: L.panel, c: 0xe0a63a }, { k: 'b', x: ex + 6, y: g + 3, z: ez + 0.6, sx: 3.6, sy: 0.4, sz: 0.4, rz: -1, l: L.panel, c: 0xe0a63a }, pb(ex + 6.4, g + 0.6, ez, ex + 7.6, g + 1.6, ez + 1.2, L.plain, 0x5c6468)]); }
    k.car(X - 4, Z + 18, 0, 0xe0b04a, 'pickup'); for (let i = 0; i < 4; i++) k.barrel(X + rng.r(6, 14), T.height(X + 8, Z + 8), Z + rng.r(6, 14), undefined, true); k.stack(X + 14, T.height(X + 14, Z - 18), Z - 18); k.lamp(X - 2, Z - 14); k.chests.push({ x: X + 20, y: T.height(X + 20, Z + 16), z: Z + 16, side: 's', up: 0 });
  }
  // ---- GULL SANDS --------------------------------------------------------------------------
  {
    const p = poi('beach'), X = p.x, Z = p.z, y = p.h + 0.3; const cs = [0xf0d9a0, 0x7fc0b8, 0xf0a58a, 0xf5efe0];
    [[-34, -14], [-18, -18], [0, -20], [16, -16], [-30, 4]].forEach(([a, b], i) => house(X + a, Z + b, 3, 2, { ...S.hut, color: cs[i % 4], roofC: i % 2 ? 0x3f7f86 : 0xd1543d }, [['s', 1], ['n', 0]], { base: T.height(X + a + 6, Z + b + 4) + 0.3 }));
    for (let i = 0; i < 9; i++) { const x = X + rng.r(-50, 60), z = Z + rng.r(8, 26), g = T.height(x, z); if (g < 0.4 || !world.free(x, g, z, 1.6)) continue; const c = rng.pick([0xd1543d, 0x3f7f86, 0xe0b04a]); k.obj('umbrella', 'timber', 20, [World.cyl(x, z, 0.08, g, g + 2.3, F_NONAV)], [pc(x, g, z, 0.05, 0.05, 2.4, L.plain, 0xf5efe0, { n: 6 }), pc(x, g + 2.1, z, 1.7, 0.05, 0.6, L.fabric, c, { n: 8 })]); k.bench(x + 1.4, z, 1); }
    for (let i = 0; i < 9; i++) { const z = Z + 24 + i * 4; k.obj('pier', 'timber', 160, [World.box(X + 38, 1.6, z, X + 42, 1.9, z + 4)], [pb(X + 38, 1.65, z, X + 42, 1.9, z + 4, L.boards, 0xb59468), pc(X + 38.2, -6, z + 0.3, 0.16, 0.16, 8.8, L.bark, 0x6d5138, { n: 6 }), pc(X + 41.8, -6, z + 0.3, 0.16, 0.16, 8.8, L.bark, 0x6d5138, { n: 6 })]); } boat(k, X + 48, Z + 48, 0xe0b04a); k.chests.push({ x: X + 40, y: 1.9, z: Z + 57, side: 's', up: 0 }); campfire(k, X - 8, Z + 8);
  }
  // ---- Minor / hidden spots -------------------------------------------------------------------
  { // The Marrow: beached wreck
    const p = poi('wreck'), X = p.x, Z = p.z; for (let i = 0; i < 9; i++) { const z = Z - 18 + i * 4, wd = 5.2 - Math.abs(i - 4) * 0.55, g = T.height(X, z); for (const s of [-1, 1]) if (rng.chance(0.8)) k.obj('hull', 'timber', 260, [World.box(X + s * wd - 0.25, g - 1, z, X + s * wd + 0.25, g + rng.r(2, 4.6), z + 4)], [{ k: 'b', x: X + s * wd, y: g + 1.3, z: z + 2, sx: 0.35, sy: 5, sz: 4.05, rz: -s * 0.24, l: L.boards, c: 0x6b5442 }, { k: 'b', x: X + s * (wd - 0.3), y: g + 1.8, z: z + 0.2, sx: 0.4, sy: 6.4, sz: 0.4, rz: -s * 0.3, l: L.bark, c: 0x54402f }]); }
    k.obj('mast', 'timber', 300, [World.cyl(X + 1, Z, 0.35, 0, 13, F_NONAV)], [{ k: 'c', x: X + 1.4, y: 7, z: Z, r0: 0.42, r1: 0.24, sy: 15, n: 8, rz: -0.12, l: L.bark, c: 0x6b5442 }, { k: 'b', x: X + 1.8, y: 9, z: Z, sx: 0.3, sy: 0.3, sz: 8, l: L.bark, c: 0x6b5442, rx: 0.14 }, { k: 'b', x: X + 1.7, y: 6.9, z: Z + 0.6, sx: 0.06, sy: 4, sz: 5.6, l: L.fabric, c: 0xd9ccb0, rx: 0.14 }]);
    for (const [a, b] of [[0, -10], [1, 6]]) k.chests.push({ x: X + a, y: T.height(X + a, Z + b), z: Z + b, side: 'n', up: 0, hidden: true }); for (let i = 0; i < 5; i++) k.stack(X + rng.r(-14, 14), T.height(X, Z + 16), Z + rng.r(14, 22)); for (let i = 0; i < 4; i++) k.loot.push({ x: X + rng.r(-3, 3), y: T.height(X, Z) + 0.1, z: Z + rng.r(-14, 14), up: 0 });
  }
  { // Lantern Point lighthouse
    const p = poi('light'), X = p.x, Z = p.z, y = p.h + 0.12; house(X - 13, Z - 5, 3, 3, { ...S.white, roofC: 0xd1543d, trim: 0xd1543d }, [['w', 1], ['s', 1]], { base: y, chest: 2 }); k.obj('lighthouse', 'stone', Infinity, [World.cyl(X + 4, Z, 3, p.h - 2, p.h + 24)], [pc(X + 4, p.h - 2, Z, 3.6, 2.2, 24, L.plaster, 0xf5efe0, { n: 18 }), pc(X + 4, p.h + 6, Z, 3.12, 2.82, 4, L.plaster, 0xd1543d, { n: 18 }), pc(X + 4, p.h + 15, Z, 2.62, 2.32, 4, L.plaster, 0xd1543d, { n: 18 }), pc(X + 4, p.h + 22, Z, 3, 3, 0.4, L.panel, 0x39464b, { n: 18 }), pc(X + 4, p.h + 22.4, Z, 1.6, 1.6, 2.4, L.plain, 0xffe2a6, { n: 12, e: 2 }), pc(X + 4, p.h + 24.8, Z, 2.2, 0.2, 1.8, L.tiles, 0xd1543d, { n: 18 })]); k.animated.push({ x: X + 4, y: p.h + 23.6, z: Z, axis: 'y', speed: 0.9, beam: true, parts: [] });
  }
  { const p = poi('lookout'), y = T.height(p.x, p.z); tower(k, p.x, p.z, 2); k.stack(p.x + 6, y, p.z + 4); k.bench(p.x - 6, p.z + 2, 0); k.loot.push({ x: p.x - 5, y: y + 0.1, z: p.z - 4, up: 0 }); k.sign(p.x + 2, p.z + 9, 0, 'LOOKOUT'); }
  { const p = poi('camp'), X = p.x, Z = p.z; campfire(k, X, Z); for (const [a, b, c] of [[-7, -3, 0xd1743d], [6, -5, 0x3f7f86], [3, 8, 0xe0b04a], [-6, 7, 0x6d8f5a]]) tent(k, X + a, Z + b, c); for (let i = 0; i < 3; i++) k.loot.push({ x: X + rng.r(-8, 8), y: T.height(X, Z) + 0.1, z: Z + rng.r(-8, 8), up: 0 }); k.chests.push({ x: X + 10, y: T.height(X + 10, Z + 2), z: Z + 2, side: 'e', up: 0 }); logs(k, X - 11, Z); k.car(X + 12, Z - 8, 1, 0x5d7f57, 'pickup'); }
  { const p = poi('relay'), X = p.x, Z = p.z; house(X - 8, Z - 6, 4, 3, S.bunker, [['s', 1]], { base: p.h + 0.12, room: 'lab', windows: 'none', chest: 3 }); const g = T.height(X + 12, Z); k.obj('mast', 'alloy', 500, [World.cyl(X + 12, Z, 0.5, g, g + 22, F_NONAV)], [pc(X + 12, g, Z, 0.7, 0.2, 24, L.panel, 0xd1543d, { n: 4 }), pc(X + 12, g + 24, Z, 0.2, 0.2, 0.4, L.plain, 0xff6a4d, { n: 6, e: 2 })]); k.chests.push({ x: X, y: p.h + 0.12, z: Z, side: 'n', up: 0, hidden: true }); }
  // Isolated houses and roadside stops along the network
  for (const [x, z, st, w, d, f, dr] of [[-120, 58, 'cream', 4, 3, 1, 's'], [150, -28, 'mustard', 4, 3, 1, 's'], [306, -128, 'brick', 4, 3, 1, 'w'], [172, 244, 'teal', 4, 4, 2, 'n'], [312, 20, 'coral', 3, 3, 1, 'w'], [24, -152, 'white', 3, 3, 1, 'e'], [-24, 158, 'cabin', 4, 3, 1, 'e'], [176, -246, 'cream', 4, 3, 2, 's'], [-252, 74, 'cabin', 3, 3, 1, 'e'], [-60, 316, 'cabin', 3, 3, 1, 'n'], [112, -290, 'coral', 3, 3, 1, 'w'], [116, 128, 'barn', 4, 4, 1, 'w'], [-10, -232, 'cabin', 4, 3, 1, 's'], [-190, 4, 'cabin', 3, 3, 1, 's'], [212, 122, 'white', 3, 3, 1, 's']]) {
    const y = Math.max(T.height(x, z), T.height(x + w * 4, z), T.height(x, z + d * 4), T.height(x + w * 4, z + d * 4), T.height(x + w * 2, z + d * 2)) + 0.12; if (T.roadDist(x + w * 2, z + d * 2) < 7 || T.height(x, z) < 1.5) continue;
    const other = { n: 's', s: 'n', e: 'w', w: 'e' }[dr]; const b = house(x, z, w, d, S[st], [[dr, 1], [other, 1]], { f, base: y, chest: 1.4, room: st === 'barn' ? 'hall' : 'home' });
    for (const q of b.doors) porch(k, T, q, b); if (rng.chance(0.6)) k.stack(x - 2.5, T.height(x - 2.5, z + 3), z + 3);
  }
  for (const r of T.roads) for (let i = 14; i < r.pts.length - 12; i += 22) { const [x, z] = r.pts[i], [a, b] = r.pts[i + 1], l = Math.hypot(a - x, b - z), nx = -(b - z) / l, nz = (a - x) / l; if (Math.hypot(x - 4, z - 8) < 100) continue; if (!r.t && i % 44 === 14) { const px = x + nx * (r.w + 1.5), pz = z + nz * (r.w + 1.5); if (world.free(px, T.height(px, pz), pz)) k.lamp(px, pz, nx > 0 ? -1 : 1); } else if (rng.chance(0.4)) { if (world.free(x, T.height(x, z), z, 2.4)) k.car(x + nx * 2, z + nz * 2, Math.abs(b - z) > Math.abs(a - x) ? 1 : 0, undefined, rng.pick(['car', 'pickup', 'van'])); } else if (rng.chance(0.5)) k.loot.push({ x: x + nx * 6, y: T.height(x + nx * 6, z + nz * 6) + 0.1, z: z + nz * 6, up: 0 }); }

  plantTrees(k, T, rng, world);
  // Wilderness boulders, loot and hidden caches
  for (let i = 0; i < 520; i++) { const x = rng.r(-440, 440), z = rng.r(-440, 440), h = T.height(x, z); if (h < 0.6 || T.roadDist(x, z) < 4 || POIS.some((p) => Math.hypot(p.x - x, p.z - z) < p.r)) continue; const b = T.biomeAt(x, z); if (!rng.chance(b === BIOME.ROCK || b === BIOME.SNOW ? 0.8 : b === BIOME.FIELD ? 0.08 : 0.3)) continue; if (world.free(x, h, z, 2)) k.rock(x, z, rng.r(0.5, 1) * (rng.chance(0.2) ? 2.8 : 1.5), b === BIOME.SAND ? 0xc9b896 : b === BIOME.MOOR ? 0x9a927f : 0x96928a); }
  for (let i = 0; i < 90; i++) { const x = rng.r(-420, 420), z = rng.r(-420, 420), h = T.height(x, z); if (h < 1 || T.slope(x, z) > 0.7 || POIS.some((p) => Math.hypot(p.x - x, p.z - z) < p.r)) continue; if (world.free(x, h, z)) k.loot.push({ x, y: h + 0.1, z, up: 0 }); }
  for (let i = 0; i < 22; i++) { const x = rng.r(-400, 400), z = rng.r(-400, 400), h = T.height(x, z); if (h < 1 || T.slope(x, z) > 0.5 || POIS.some((p) => Math.hypot(p.x - x, p.z - z) < p.r)) continue; if (world.free(x, h, z, 1)) k.chests.push({ x, y: h, z, side: 'n', up: 0, hidden: true }); }
  k.loot = k.loot.filter((p) => world.free(p.x, p.y, p.z, 0.3, 0.8)); k.chests = k.chests.filter((p) => world.free(p.x, p.y, p.z, 0.35, 0.9));
  k.vents = VENTS.map(([x, z]) => ({ x, z, y: T.height(x, z) })); k.trees = trees.splice(0); k.bushes = bushes.splice(0);
  return k;
}
const trees = [], bushes = [];

function plantTrees(k, T, rng, world) {
  const step = 5.8;
  for (let gz = -452; gz < 452; gz += step) for (let gx = -452; gx < 452; gx += step) {
    const x = gx + rng.r(0, step), z = gz + rng.r(0, step), h = T.height(x, z); if (h < 0.9) continue; const sl = T.slope(x, z); if (sl > 0.85 || T.roadDist(x, z) < 2.4) continue;
    const b = T.biomeAt(x, z), n = fbm(x * 0.02, z * 0.02, 3, 91), p = POIS.find((q) => Math.hypot(q.x - x, q.z - z) < q.r + 3);
    let pr = { 0: 0.05 + Math.max(0, n - 0.52) * 1.3, 1: 0.5 + (n - 0.5), 2: 0.025, 3: h > 1.4 ? 0.055 : 0, 4: 0.05, 5: 0.05, 6: 0.06 }[b]; if (p) pr *= p.id === 'forest' || p.id === 'camp' ? 0.35 : p.id === 'suburb' || p.id === 'town' ? 0.9 : p.id === 'city' ? 0 : 0.12;
    if ((T.crops || []).some((c) => x > c[0] && x < c[2] && z > c[1] && z < c[3])) continue;
    if (!rng.chance(pr)) { if (b < 3 && !p && rng.chance(b === 1 ? 0.3 : 0.1)) bushes.push([x, h, z, rng.r(0.7, 1.4), b]); continue; }
    if (!world.free(x, h, z, 2.2, 5)) continue;
    const type = b === 3 ? 'palm' : b === 6 ? (rng.chance(0.65) ? 'dead' : 'pine') : b === 5 || h > 44 ? 'pine' : b === 1 ? (n > 0.5 ? (rng.chance(0.85) ? 'pine' : 'birch') : rng.pick(['oak', 'pine', 'birch', 'oak'])) : b === 2 ? 'maple' : rng.pick(['oak', 'oak', 'birch', 'maple']);
    trees.push([x, h, z, type, rng.r(0.8, 1.3)]);
  }
  for (const t of trees) { const [x, y, z, type, s] = t, r = (type === 'oak' || type === 'maple' ? 0.34 : 0.26) * s; k.obj('tree', 'timber', 90 + s * 60, [World.cyl(x, z, r, y - 0.6, y + (type === 'palm' ? 6 : 4.5) * s)], null, { tree: { x, y, z, type, s, ry: rng.r(0, 6.28), i: 0 } }); }
}
// ---- set pieces ----------------------------------------------------------
function dumpster(k, x, z) { const y = k.gy(x, z); k.prop('dumpster', 'alloy', 160, x - 1.1, y, z - 0.7, x + 1.1, y + 1.35, z + 0.7, [pb(x - 1.1, y + 0.1, z - 0.7, x + 1.1, y + 1.2, z + 0.7, L.corrugated, 0x4f7f6a), pb(x - 1.15, y + 1.2, z - 0.75, x + 1.15, y + 1.35, z + 0.75, L.plain, 0x33383a)]); }
function pool(k, T, x, z) { const y = T.height(x + 4, z + 2); T.paints.push({ type: 'pool', x0: x, z0: z, x1: x + 8, z1: z + 4 }); k.deco([pb(x - 0.4, y - 0.1, z - 0.4, x + 8.4, y + 0.06, z + 4.4, L.ceramic, 0xf0ece0), pb(x, y - 0.1, z, x + 8, y + 0.09, z + 4, L.glass, 0x4cc4d6)]); }
function pipe(k, x0, z0, x1, z1, y) { k.deco([{ k: 'c', x: (x0 + x1) / 2, y, z: z0, r0: 0.4, r1: 0.4, sy: x1 - x0, n: 10, rz: Math.PI / 2, l: L.panel, c: 0xc98f4b }, { k: 'c', x: x1, y, z: (z0 + z1) / 2, r0: 0.4, r1: 0.4, sy: Math.abs(z1 - z0), n: 10, rx: Math.PI / 2, l: L.panel, c: 0xc98f4b }]); for (let x = x0 + 8; x < x1; x += 9) { const g = k.gy(x, z0); k.obj('post', 'alloy', 120, [World.box(x - 0.2, g, z0 - 0.2, x + 0.2, y - 0.3, z0 + 0.2, F_NONAV)], [pb(x - 0.2, g, z0 - 0.2, x + 0.2, y - 0.3, z0 + 0.2, L.plain, 0x59666a)]); } }
function crane(k, x, z, c) { const y = k.gy(x, z), v = [], s = []; for (const [a, b] of [[-5, -5], [5, -5], [-5, 5], [5, 5]]) { v.push(pb(x + a - 0.45, y - 1, z + b - 0.45, x + a + 0.45, y + 22, z + b + 0.45, L.panel, c)); s.push(World.box(x + a - 0.45, y - 1, z + b - 0.45, x + a + 0.45, y + 22, z + b + 0.45)); } for (const q of [8, 21]) for (const a of [-5, 5]) v.push(pb(x + a - 0.3, y + q, z - 5, x + a + 0.3, y + q + 0.7, z + 5, L.panel, c), pb(x - 5, y + q, z + a - 0.3, x + 5, y + q + 0.7, z + a + 0.3, L.panel, c)); v.push(pb(x - 14, y + 22, z - 1.6, x + 34, y + 24, z - 0.9, L.panel, c), pb(x - 14, y + 22, z + 0.9, x + 34, y + 24, z + 1.6, L.panel, c), pb(x - 14, y + 21.6, z - 2.4, x - 8, y + 25.5, z + 2.4, L.panel, 0x46606a), pb(x + 24, y + 13, z - 0.05, x + 24.1, y + 22, z + 0.05, L.plain, 0x33383a), pb(x + 21, y + 12.6, z - 1.2, x + 27, y + 13, z + 1.2, L.plain, 0xe0b04a)); s.push(World.box(x - 14, y + 22, z - 1.6, x + 34, y + 24, z + 1.6)); k.obj('crane', 'alloy', Infinity, s, v); }
function boat(k, x, z, c) { const y = Math.max(-0.4, k.gy(x, z)), v = [pb(x - 1.1, y - 0.3, z - 2.4, x + 1.1, y + 0.5, z + 2.4, L.boards, c), { k: 'w', x, y: y + 0.1, z: z - 3, sx: 2.2, sy: 1.4, sz: 0.8, rx: Math.PI / 2, l: L.boards, c }, pb(x - 0.95, y + 0.5, z - 2.2, x + 0.95, y + 0.52, z + 2.2, L.boards, 0x8f6b48), pb(x - 0.7, y + 0.5, z + 0.4, x + 0.7, y + 1.7, z + 1.8, L.plain, 0xf5efe0), pb(x - 0.75, y + 1.7, z + 0.3, x + 0.75, y + 1.8, z + 1.9, L.plain, c)]; k.prop('boat', 'timber', 140, x - 1.1, y - 0.3, z - 2.8, x + 1.1, y + 0.6, z + 2.4, v); }
function campfire(k, x, z) { const y = k.gy(x, z), v = []; for (let i = 0; i < 7; i++) v.push({ k: 's', x: x + Math.cos(i * 0.9) * 0.8, y: y + 0.1, z: z + Math.sin(i * 0.9) * 0.8, sx: 0.24, sy: 0.2, sz: 0.24, seed: i, l: L.rock, c: 0x8b8880 }); for (let i = 0; i < 3; i++) v.push({ k: 'c', x, y: y + 0.18, z, r0: 0.1, r1: 0.08, sy: 1, n: 6, rz: 1.35, ry: i * 1.05, l: L.bark, c: 0x5b4632 }); k.deco(v); (k.fires = k.fires || []).push({ x, y: y + 0.2, z }); for (const [a, b, c] of [[2.2, 0, 1], [-2.2, 0, 1]]) logs(k, x + a, z + b, 1); }
function logs(k, x, z, n = 3) { const y = k.gy(x, z), v = []; for (let i = 0; i < n; i++) v.push({ k: 'c', x: x + (i === 1 ? 0.55 : i === 2 ? 0.28 : 0), y: y + (i === 2 ? 0.75 : 0.27), z, r0: 0.28, r1: 0.26, sy: 2.6, n: 9, rx: Math.PI / 2, l: L.bark, c: 0x7a5a3d }); k.prop('logs', 'timber', 80, x - 0.3, y, z - 1.3, x + (n > 1 ? 0.85 : 0.3), y + (n > 2 ? 1 : 0.5), z + 1.3, v); }
function tent(k, x, z, c) { const y = k.gy(x, z); k.obj('tent', 'timber', 50, [World.box(x - 1.3, y, z - 1.6, x - 1, y + 1, z + 1.6), World.box(x + 1, y, z - 1.6, x + 1.3, y + 1, z + 1.6), World.box(x - 1.2, y, z - 1.7, x + 1.2, y + 1.4, z - 1.5)], [{ k: 'w', x, y: y + 0.95, z, sx: 3, sy: 1.9, sz: 3.4, l: L.fabric, c }, { k: 'w', x, y: y + 0.8, z: z + 0.05, sx: 2.2, sy: 1.5, sz: 3.42, l: L.plain, c: 0x2b2a2a }]); }
function porch(k, T, d, b) { const g = T.height(d.x, d.z); if (b.y - g < 0.45) return; const ax = d.x < b.x0 || d.x > b.x1, run = Math.min(7, Math.max(2, (b.y - g) * 1.7)), s = ax ? (d.x < b.x0 ? -1 : 1) : d.z < b.z0 ? -1 : 1; const q = ax ? (s < 0 ? [b.x0 - run, d.z - 1.4, b.x0, d.z + 1.4, 0] : [b.x1, d.z - 1.4, b.x1 + run, d.z + 1.4, 2]) : s < 0 ? [d.x - 1.4, b.z0 - run, d.x + 1.4, b.z0, 1] : [d.x - 1.4, b.z1, d.x + 1.4, b.z1 + run, 3]; k.obj('ramp', 'timber', 160, [World.ramp(q[0], g - 0.6, q[1], q[2], b.y, q[3], q[4], F_NONAV)], [{ k: 'r', x0: q[0], y0: g - 0.6, z0: q[1], x1: q[2], y1: b.y, z1: q[3], dir: q[4], l: L.boards, c: 0x9a7a55, th: 0.2 }]); }
/** Climbable lookout tower: three switchback flights of stairs. */
function tower(k, x, z, floors = 3) {
  const g = k.gy(x, z), H = FH, c = 0x8a6644; for (const [a, b] of [[-3, -3], [3, -3], [-3, 3], [3, 3]]) k.obj('post', 'timber', 260, [World.box(x + a - 0.15, g - 1, z + b - 0.15, x + a + 0.15, g + floors * H + 2.4, z + b + 0.15, F_NONAV)], [pb(x + a - 0.15, g - 1, z + b - 0.15, x + a + 0.15, g + floors * H + 2.4, z + b + 0.15, L.bark, c)]);
  for (let f = 1; f <= floors; f++) { const y = g + f * H, odd = f % 2; const st = odd ? [x - 3, z - 2, x - 1.1, z + 2, 1] : [x + 1.1, z - 2, x + 3, z + 2, 3]; // stairs hug alternating sides
    k.obj('stairs', 'timber', 200, [World.ramp(st[0], y - H, st[1], st[2], y, st[3], st[4])], [{ k: 'r', x0: st[0], y0: y - H, z0: st[1], x1: st[2], y1: y, z1: st[3], dir: st[4], l: L.boards, c: 0xa07c55, th: 0.2 }]);
    const slabs = odd ? [[x - 1.1, z - 3.2, x + 3.2, z + 3.2], [x - 3.2, z + 2, x - 1.1, z + 3.2]] : [[x - 3.2, z - 3.2, x + 1.1, z + 3.2], [x + 1.1, z - 3.2, x + 3.2, z - 2]]; for (const s of slabs) k.slab(s[0], s[1], s[2], s[3], y, L.boards, 0xa8875f, { hp: 220 }); }
  const y = g + floors * H; k.obj('roof', 'timber', 200, [World.pyr(x - 3.8, y + 2.4, z - 3.8, x + 3.8, y + 4.4, z + 3.8, F_NONAV)], [{ k: 'p', x, y: y + 2.4, z, sx: 7.6, sy: 2, sz: 7.6, l: L.tiles, c: 0xb4583f }]);
  for (const [a, b, c2, d] of [[-3.2, -3.2, 3.2, -3.05], [-3.2, 3.05, 3.2, 3.2], [3.05, -3.2, 3.2, 3.2], [-3.2, -3.2, -3.05, 3.2]]) k.obj('rail', 'timber', 60, [World.box(x + a, y, z + b, x + c2, y + 1, z + d, F_NONAV)], [pb(x + a, y + 0.85, z + b, x + c2, y + 1, z + d, L.boards, c), pb(x + a, y + 0.4, z + b, x + c2, y + 0.5, z + d, L.boards, c)]);
  k.chests.push({ x: x + (floors % 2 ? 1.8 : -1.8), y, z: z + 2.4, side: 's', up: 9 });
}
