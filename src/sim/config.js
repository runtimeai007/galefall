// All gameplay tuning lives here: movement, weapons, items, storm, loot tables.
export const WORLD = 1024, HALF = 512;
export const PHYS = {
  radius: 0.38, height: 1.8, crouchHeight: 1.25, eye: 1.62, crouchEye: 1.08,
  walk: 5.0, sprint: 7.7, crouch: 2.7, ads: 3.3, swim: 3.2, accel: 55, airAccel: 16,
  gravity: 23, jump: 8.4, step: 0.62, maxSlope: 0.62,
  freefall: 30, dive: 46, glide: 5.6, glideSpeed: 15.5, freeSpeed: 22,
};
export const RARITY = [
  { name: 'Standard', color: '#a9b4b8', hex: 0xa9b4b8, mul: 1.0 },
  { name: 'Tuned', color: '#5fbf57', hex: 0x5fbf57, mul: 1.06 },
  { name: 'Custom', color: '#3f9be0', hex: 0x3f9be0, mul: 1.12 },
  { name: 'Prototype', color: '#c25ad1', hex: 0xc25ad1, mul: 1.19 },
  { name: 'Relic', color: '#f2a922', hex: 0xf2a922, mul: 1.26 },
];
export const AMMO = {
  light: { name: 'Light rounds', max: 360, color: 0xe9c46a }, medium: { name: 'Medium rounds', max: 300, color: 0x7fb069 },
  shells: { name: 'Shells', max: 60, color: 0xd1495b }, heavy: { name: 'Heavy rounds', max: 60, color: 0x8d99ae }, rockets: { name: 'Rockets', max: 12, color: 0xf08a4b },
};
// spread in degrees; recoil in degrees per shot [vertical, horizontal]; near/far = falloff start/end, min = damage multiplier at far
export const WEAPONS = {
  kestrel: { name: 'Kestrel AR', cat: 'Assault rifle', ammo: 'medium', dmg: 30, rps: 5.8, mag: 30, reload: 2.2, hip: 2.1, ads: 0.35, bloom: 0.32, bloomMax: 2.4, recoil: [0.42, 0.16], near: 55, far: 140, min: 0.6, head: 1.5, auto: true, zoom: 1.35, range: 260, build: 1.0, bot: [12, 85] },
  trident: { name: 'Trident Burst', cat: 'Assault rifle', ammo: 'medium', dmg: 31, rps: 1.95, burst: 3, burstGap: 0.075, mag: 27, reload: 2.3, hip: 1.9, ads: 0.25, bloom: 0.2, bloomMax: 1.8, recoil: [0.34, 0.12], near: 65, far: 160, min: 0.65, head: 1.55, auto: true, zoom: 1.45, range: 280, build: 1.0, bot: [18, 100] },
  wasp: { name: 'Wasp SMG', cat: 'SMG', ammo: 'light', dmg: 17, rps: 12.5, mag: 32, reload: 1.8, hip: 2.6, ads: 1.1, bloom: 0.16, bloomMax: 1.9, recoil: [0.26, 0.2], near: 16, far: 60, min: 0.45, head: 1.5, auto: true, zoom: 1.2, range: 120, build: 0.8, bot: [0, 26] },
  hornet: { name: 'Hornet SMG', cat: 'SMG', ammo: 'light', dmg: 22, rps: 8.8, mag: 25, reload: 2.0, hip: 2.0, ads: 0.8, bloom: 0.2, bloomMax: 1.8, recoil: [0.3, 0.14], near: 22, far: 75, min: 0.5, head: 1.6, auto: true, zoom: 1.25, range: 150, build: 0.8, bot: [0, 34] },
  thumper: { name: 'Thumper Pump', cat: 'Shotgun', ammo: 'shells', dmg: 9.8, pellets: 10, rps: 0.95, mag: 5, reload: 0.62, shellReload: true, hip: 3.4, ads: 2.7, bloom: 0, bloomMax: 0, recoil: [2.2, 0.4], near: 8, far: 26, min: 0.2, head: 1.5, auto: false, zoom: 1.15, range: 45, build: 0.7, bot: [0, 11] },
  rattler: { name: 'Rattler Auto', cat: 'Shotgun', ammo: 'shells', dmg: 7.6, pellets: 9, rps: 2.0, mag: 8, reload: 2.7, hip: 4.0, ads: 3.3, bloom: 0, bloomMax: 0, recoil: [1.3, 0.5], near: 7, far: 24, min: 0.2, head: 1.35, auto: true, zoom: 1.15, range: 40, build: 0.7, bot: [0, 12] },
  longwatch: { name: 'Longwatch', cat: 'Sniper rifle', ammo: 'heavy', dmg: 105, rps: 0.62, mag: 3, reload: 2.9, hip: 5, ads: 0.02, bloom: 0, bloomMax: 0, recoil: [3.4, 0.5], near: 400, far: 500, min: 1, head: 2.3, auto: false, zoom: 4.2, scope: true, speed: 270, drop: 7, range: 500, build: 1.2, bot: [40, 230] },
  harrier: { name: 'Harrier DMR', cat: 'Sniper rifle', ammo: 'heavy', dmg: 46, rps: 2.3, mag: 10, reload: 2.4, hip: 3.2, ads: 0.08, bloom: 0.5, bloomMax: 1.5, recoil: [1.1, 0.25], near: 140, far: 260, min: 0.8, head: 1.9, auto: false, zoom: 2.6, scope: true, range: 380, build: 1.1, bot: [28, 170] },
  sidekick: { name: 'Sidekick', cat: 'Pistol', ammo: 'light', dmg: 23, rps: 6.2, mag: 15, reload: 1.45, hip: 1.7, ads: 0.6, bloom: 0.4, bloomMax: 2.4, recoil: [0.5, 0.15], near: 24, far: 80, min: 0.55, head: 1.6, auto: false, zoom: 1.2, range: 150, build: 0.6, bot: [0, 35] },
  hammerhead: { name: 'Hammerhead', cat: 'Pistol', ammo: 'heavy', dmg: 58, rps: 1.35, mag: 6, reload: 2.1, hip: 2.4, ads: 0.4, bloom: 1.2, bloomMax: 2.5, recoil: [2.4, 0.4], near: 34, far: 110, min: 0.6, head: 1.8, auto: false, zoom: 1.3, range: 180, build: 1.0, bot: [4, 55] },
  cyclone: { name: 'Cyclone Launcher', cat: 'Explosive', ammo: 'rockets', dmg: 98, rps: 0.75, mag: 1, reload: 2.6, hip: 1.2, ads: 0.3, bloom: 0, bloomMax: 0, recoil: [2.8, 0.3], near: 1, far: 2, min: 1, head: 1, auto: false, zoom: 1.25, projectile: 'rocket', speed: 46, drop: 0, radius: 5, range: 200, build: 4.2, bot: [14, 80] },
  lobber: { name: 'Lobber GL', cat: 'Explosive', ammo: 'rockets', dmg: 68, rps: 1.1, mag: 4, reload: 2.8, hip: 1.4, ads: 0.5, bloom: 0, bloomMax: 0, recoil: [1.6, 0.3], near: 1, far: 2, min: 1, head: 1, auto: false, zoom: 1.2, projectile: 'grenade', speed: 30, drop: 14, radius: 4.2, range: 90, build: 3, bot: [10, 45] },
};
for (const k in WEAPONS) WEAPONS[k].id = k;
export const TOOL = { id: 'tool', name: 'Breaker', dmg: 20, rps: 1.75, range: 2.7, build: 2.5 };
export const ITEMS = {
  bandage: { name: 'Field Wrap', kind: 'heal', hp: 20, cap: 75, time: 2.4, stack: 10, give: 4, rarity: 0, desc: 'Restores 20 health, up to 75.' },
  medkit: { name: 'Trauma Kit', kind: 'heal', hp: 100, cap: 100, time: 6.5, stack: 3, give: 1, rarity: 2, desc: 'Restores full health.' },
  cell: { name: 'Shield Cell', kind: 'heal', sh: 25, cap: 50, time: 1.8, stack: 6, give: 3, rarity: 1, desc: 'Adds 25 shield, up to 50.' },
  battery: { name: 'Shield Battery', kind: 'heal', sh: 50, cap: 100, time: 4.2, stack: 3, give: 1, rarity: 2, desc: 'Adds 50 shield.' },
  tonic: { name: 'Stormglass Tonic', kind: 'heal', hp: 100, sh: 100, cap: 100, time: 8, stack: 1, give: 1, rarity: 4, desc: 'Fills health and shield.' },
  frag: { name: 'Frag Charge', kind: 'throw', dmg: 88, radius: 4.6, time: 0.45, stack: 6, give: 3, rarity: 1, desc: 'Bounces, then explodes. Strong against builds.' },
  updraft: { name: 'Updraft Charge', kind: 'updraft', time: 0.35, stack: 4, give: 2, rarity: 3, desc: 'Launches you skyward and redeploys your glider.' },
};
for (const k in ITEMS) ITEMS[k].id = k;
export const MATS = {
  timber: { name: 'Timber', hp: 110, start: 0.45, time: 3.5, color: 0xc08a52 },
  stone: { name: 'Stone', hp: 220, start: 0.3, time: 9, color: 0x9aa0a0 },
  alloy: { name: 'Alloy', hp: 340, start: 0.22, time: 14, color: 0x8fb0bd },
};
export const MAT_KEYS = ['timber', 'stone', 'alloy'];
export const BUILD = { cell: 4, h: 3.2, cost: 10, maxMat: 500, maxPieces: 140, maxLevels: 12, reach: 5.2, rate: 0.13 };
export const LOOT = {
  weapons: [['kestrel', 17], ['trident', 9], ['wasp', 13], ['hornet', 10], ['thumper', 14], ['rattler', 9], ['longwatch', 5], ['harrier', 6], ['sidekick', 13], ['hammerhead', 6], ['cyclone', 2.2], ['lobber', 2.4]],
  floorRarity: [[0, 46], [1, 31], [2, 16], [3, 6], [4, 1.3]],
  chestRarity: [[0, 14], [1, 34], [2, 31], [3, 16], [4, 5]],
  dropRarity: [[2, 10], [3, 55], [4, 35]],
  items: [['bandage', 20], ['medkit', 9], ['cell', 22], ['battery', 13], ['tonic', 2], ['frag', 12], ['updraft', 6]],
  ammoGive: { light: 40, medium: 30, shells: 8, heavy: 8, rockets: 2 },
};
/** Storm phases: wait (s), shrink (s), radius multiplier-independent radius, damage per second. */
export const STORM = [
  { wait: 70, shrink: 60, r: 265, dps: 1 },
  { wait: 50, shrink: 50, r: 165, dps: 2 },
  { wait: 42, shrink: 42, r: 98, dps: 4 },
  { wait: 34, shrink: 34, r: 54, dps: 6 },
  { wait: 26, shrink: 28, r: 27, dps: 8 },
  { wait: 20, shrink: 24, r: 11, dps: 10 },
  { wait: 14, shrink: 26, r: 0, dps: 14 },
];
export const DIFFICULTY = {
  relaxed: { name: 'Relaxed', aim: 1.75, react: 1.6, skill: [0.05, 0.5], dmg: 0.75 },
  standard: { name: 'Standard', aim: 1.0, react: 1.0, skill: [0.2, 0.85], dmg: 1 },
  veteran: { name: 'Veteran', aim: 0.62, react: 0.65, skill: [0.5, 1], dmg: 1 },
};
