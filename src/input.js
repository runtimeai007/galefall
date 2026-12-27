// Unified input: keyboard, mouse (pointer lock with a drag-free fallback) and standard-mapped gamepads.
import { clamp } from './core/util.js';

/** Every rebindable action. pad = standard gamepad button index (Xbox layout). */
export const ACTIONS = [
  { id: 'forward', label: 'Move forward', key: 'KeyW', group: 'Movement' }, { id: 'back', label: 'Move back', key: 'KeyS', group: 'Movement' }, { id: 'left', label: 'Move left', key: 'KeyA', group: 'Movement' }, { id: 'right', label: 'Move right', key: 'KeyD', group: 'Movement' },
  { id: 'jump', label: 'Jump / leave ship / glide', key: 'Space', pad: 0, group: 'Movement' }, { id: 'sprint', label: 'Sprint', key: 'ShiftLeft', pad: 10, group: 'Movement' }, { id: 'crouch', label: 'Crouch', key: 'KeyC', pad: 11, group: 'Movement' },
  { id: 'fire', label: 'Fire / use / place', key: 'Mouse0', pad: 7, group: 'Combat', bnote: 'Wall' }, { id: 'ads', label: 'Aim / change material', key: 'Mouse2', pad: 6, group: 'Combat', bnote: 'Ramp' }, { id: 'reload', label: 'Reload', key: 'KeyR', group: 'Combat' }, { id: 'interact', label: 'Pick up / open', key: 'KeyE', pad: 2, group: 'Combat', padLabel: 'Pick up / open / reload', bnote: 'Edit wall' },
  { id: 'tool', label: 'Breaker', key: 'KeyF', pad: 3, group: 'Combat', bnote: 'Change material' }, { id: 'heal', label: 'Quick heal', key: 'KeyH', pad: 13, group: 'Combat' }, { id: 'next', label: 'Next slot', key: 'WheelDown', pad: 5, group: 'Combat', bnote: 'Floor' }, { id: 'prev', label: 'Previous slot', key: 'WheelUp', pad: 4, group: 'Combat', bnote: 'Roof' },
  { id: 'slot1', label: 'Slot 1', key: 'Digit1', group: 'Combat' }, { id: 'slot2', label: 'Slot 2', key: 'Digit2', group: 'Combat' }, { id: 'slot3', label: 'Slot 3', key: 'Digit3', group: 'Combat' }, { id: 'slot4', label: 'Slot 4', key: 'Digit4', group: 'Combat' }, { id: 'slot5', label: 'Slot 5', key: 'Digit5', group: 'Combat' },
  { id: 'build', label: 'Build mode', key: 'KeyQ', pad: 1, group: 'Building' }, { id: 'wall', label: 'Wall', key: 'KeyZ', group: 'Building' }, { id: 'floor', label: 'Floor', key: 'KeyX', group: 'Building' }, { id: 'ramp', label: 'Ramp', key: 'KeyV', group: 'Building' }, { id: 'roof', label: 'Roof', key: 'KeyB', group: 'Building' }, { id: 'edit', label: 'Edit wall (door / window)', key: 'KeyG', pad: 15, group: 'Building' },
  { id: 'inventory', label: 'Inventory', key: 'Tab', pad: 12, group: 'Interface' }, { id: 'map', label: 'Map', key: 'KeyM', pad: 8, group: 'Interface' }, { id: 'pause', label: 'Pause', key: 'Escape', pad: 9, group: 'Interface', fixed: true },
];
const BY = Object.fromEntries(ACTIONS.map((a) => [a.id, a]));
export const defaultBinds = () => ({ key: Object.fromEntries(ACTIONS.map((a) => [a.id, a.key])), pad: Object.fromEntries(ACTIONS.filter((a) => a.pad !== undefined).map((a) => [a.id, a.pad])) });
export const PAD_NAMES = ['A', 'B', 'X', 'Y', 'LB', 'RB', 'LT', 'RT', 'View', 'Menu', 'L3', 'R3', 'D-pad up', 'D-pad down', 'D-pad left', 'D-pad right', 'Guide'];
const KN = { Space: 'Space', ShiftLeft: 'L Shift', ShiftRight: 'R Shift', ControlLeft: 'L Ctrl', ControlRight: 'R Ctrl', AltLeft: 'L Alt', AltRight: 'R Alt', Mouse0: 'Left click', Mouse1: 'Middle click', Mouse2: 'Right click', Mouse3: 'Mouse 4', Mouse4: 'Mouse 5', WheelUp: 'Wheel up', WheelDown: 'Wheel down', Escape: 'Esc', ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', Backquote: '`', Minus: '-', Equal: '=', BracketLeft: '[', BracketRight: ']', Semicolon: ';', Quote: "'", Comma: ',', Period: '.', Slash: '/', Backslash: '\\', Enter: 'Enter', Tab: 'Tab', CapsLock: 'Caps', Backspace: 'Backspace' };
export const keyName = (c) => (!c ? 'Unbound' : KN[c] || c.replace(/^Key|^Digit/, '').replace(/^Numpad/, 'Num '));

export class Input {
  constructor(settings) {
    this.s = settings; this.keys = new Set(); this.edges = new Set(); this.dx = this.dy = 0; this.device = 'key'; this.locked = false; this.ever = false; this.free = false; this.playing = false; this.pad = null; this.pb = []; this.pp = []; this.lx = this.ly = this.rx = this.ry = 0; this.nav = {}; this.rep = {}; this.capture = null; this.onDevice = () => {}; this.onUnlock = () => {}; this.onAny = () => {}; this.onGesture = () => {}; this.hold = false; this.mx = this.my = 0.5; this.lastPad = 0;
    const kd = (e) => {
      this.onGesture(); if (this.capture && this.capture.kind === 'key') { e.preventDefault(); this.swallowed = e; const c = this.capture; this.capture = null; c.cb(e.code === 'Escape' ? null : e.code); return; }
      const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) && e.target.type !== 'range'; if (typing) return; this.setDevice('key'); if (this.playing && !e.metaKey && (e.code === 'Tab' || e.code === 'Space' || e.code === 'Quote' || e.code === 'Slash' || e.code.startsWith('Arrow') || (e.code.startsWith('Key') && !e.ctrlKey) || e.code === 'AltLeft')) e.preventDefault();
      if (!e.repeat) { this.keys.add(e.code); this.edges.add(e.code); this.onAny(e); }
    };
    addEventListener('keydown', kd); addEventListener('keyup', (e) => this.keys.delete(e.code)); addEventListener('blur', () => { this.keys.clear(); this.dx = this.dy = 0; });
    addEventListener('mousedown', (e) => { this.onGesture(); const c = 'Mouse' + e.button; if (this.capture && this.capture.kind === 'key') { if (this.capture.armed) { e.preventDefault(); const k = this.capture; this.capture = null; k.cb(c); } return; } this.setDevice('key'); this.onAny(e); if (!this.playing || this.hold || e.target.closest?.('button,input,select,.block')) return; if (e.button !== 0 || this.locked || this.free) { this.keys.add(c); this.edges.add(c); } if (!this.locked && !this.free) this.lock(); if (e.button === 1 || e.button > 2) e.preventDefault(); });
    addEventListener('mouseup', (e) => this.keys.delete('Mouse' + e.button)); addEventListener('contextmenu', (e) => { if (!e.target.closest?.('input')) e.preventDefault(); });
    addEventListener('mousemove', (e) => { if (Math.abs(e.movementX) + Math.abs(e.movementY) > 2 && performance.now() - this.lastPad > 400) this.setDevice('key'); this.mx = e.clientX / innerWidth; this.my = e.clientY / innerHeight; if (this.playing && !this.hold && (this.locked || this.free)) { this.dx += clamp(e.movementX, -350, 350); this.dy += clamp(e.movementY, -350, 350); } });
    addEventListener('wheel', (e) => { const c = e.deltaY > 0 ? 'WheelDown' : 'WheelUp'; if (this.capture && this.capture.kind === 'key') { const k = this.capture; this.capture = null; k.cb(c); return; } if (!this.playing) return; const n = performance.now(); if (n - (this.wt || 0) < 45) return; this.wt = n; this.edges.add(c); }, { passive: true });
    document.addEventListener('pointerlockchange', () => { const was = this.locked; this.locked = !!document.pointerLockElement; if (this.locked) { this.ever = true; this.free = false; } else if (was) { this.keys.clear(); this.onUnlock(); } });
    addEventListener('gamepadconnected', (e) => { this.padName = e.gamepad.id; this.onPad && this.onPad(true, e.gamepad.id); }); addEventListener('gamepaddisconnected', (e) => { this.pad = null; this.pb = []; this.lx = this.ly = this.rx = this.ry = 0; if (this.device === 'pad') this.setDevice('key'); this.onPad && this.onPad(false, e.gamepad.id); });
  }
  setDevice(d) { if (d !== this.device) { this.device = d; document.body.dataset.device = d; this.onDevice(d); } }
  /** Ask for the mouse. Falls back to free-look when the page is not allowed to lock it. */
  lock() {
    const el = this.target; if (!el || this.locked) return; if (!el.requestPointerLock) { this.free = true; return; }
    const fail = () => { if (!this.ever && !this.locked) { this.fails = (this.fails || 0) + 1; if (this.fails >= 1) { this.free = true; this.onFree && this.onFree(); } } };
    try { const p = el.requestPointerLock({ unadjustedMovement: !!this.s.rawMouse }); if (p && p.catch) p.catch(() => { try { const q = el.requestPointerLock(); if (q && q.catch) q.catch(fail); } catch { fail(); } }); else setTimeout(() => { if (!this.locked) fail(); }, 700); } catch { fail(); }
  }
  unlock() { if (document.pointerLockElement) document.exitPointerLock(); }
  poll(dt) {
    this.pp = this.pb; this.pad = null; let list = []; try { list = navigator.getGamepads ? navigator.getGamepads() : []; } catch { /* blocked by permissions policy */ }
    let best = null; for (const g of list) if (g && g.connected !== false && g.buttons.length >= 10) { if (!best || (g.mapping === 'standard' && best.mapping !== 'standard')) best = g; if (g.buttons.some((b) => b.pressed)) { best = g; break; } }
    if (best) {
      const g = (this.pad = best); this.pb = g.buttons.map((b) => (typeof b === 'object' ? b.pressed || b.value > 0.35 : b > 0.35)); const dz = this.s.deadzone, stick = (x, y) => { const l = Math.hypot(x, y); if (l < dz) return [0, 0]; const k = Math.min(1, (l - dz) / (0.98 - dz)) / l; return [x * k, y * k]; };
      [this.lx, this.ly] = stick(g.axes[0] || 0, g.axes[1] || 0); [this.rx, this.ry] = stick(g.axes[2] || 0, g.axes[3] || 0);
      const hit = this.pb.findIndex((b, i) => b && !this.pp[i]); if (hit >= 0 || Math.abs(this.lx) + Math.abs(this.ly) + Math.abs(this.rx) + Math.abs(this.ry) > 0.35) { this.lastPad = performance.now(); this.setDevice('pad'); } if (hit >= 0) { if (this.capture && this.capture.kind === 'pad') { const c = this.capture; this.capture = null; this.pp = this.pb.slice(); c.cb(hit); } else { this.onGesture(); this.onAny({ pad: hit }); } }
    } else { this.pb = []; this.lx = this.ly = this.rx = this.ry = 0; }
    // Menu navigation with key-repeat
    const P = (i) => !!this.pb[i], n = { up: P(12) || this.ly < -0.55, down: P(13) || this.ly > 0.55, left: P(14) || this.lx < -0.55, right: P(15) || this.lx > 0.55 }; for (const k in n) { if (!n[k]) { this.rep[k] = 0; this.nav[k] = false; } else { const r = this.rep[k] || 0; this.nav[k] = r === 0 || (r > 0.38 && Math.floor((r - 0.38) / 0.1) !== Math.floor((r - dt - 0.38) / 0.1)); this.rep[k] = r + dt; } }
    const E = (i) => P(i) && !this.pp[i]; this.nav.ok = E(0); this.nav.back = E(1); this.nav.x = E(2); this.nav.y = E(3); this.nav.tabL = E(4); this.nav.tabR = E(5); this.nav.start = E(9); this.nav.view = E(8);
  }
  down(a) { const k = this.s.binds.key[a], p = this.s.binds.pad[a]; return (k && this.keys.has(k)) || (p !== undefined && p !== null && !!this.pb[p]); }
  hit(a) { const k = this.s.binds.key[a], p = this.s.binds.pad[a]; return (k && this.edges.has(k)) || (p !== undefined && p !== null && !!this.pb[p] && !this.pp[p]); }
  padHit(a) { const p = this.s.binds.pad[a]; return p !== undefined && p !== null && !!this.pb[p] && !this.pp[p]; }
  padDown(a) { const p = this.s.binds.pad[a]; return p !== undefined && p !== null && !!this.pb[p]; }
  keyHit(a) { const k = this.s.binds.key[a]; return !!k && this.edges.has(k); }
  move(o) { const k = (a) => (this.keys.has(this.s.binds.key[a]) ? 1 : 0); let x = k('right') - k('left') + this.lx, y = k('forward') - k('back') - this.ly; const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; } o.x = x; o.y = y; return o; }
  endFrame() { this.edges.clear(); this.dx = this.dy = 0; }
  rumble(strong, weak, ms) { if (!this.s.rumble || this.device !== 'pad' || !this.pad) return; const a = this.pad.vibrationActuator; if (a && a.playEffect) { const p = a.playEffect('dual-rumble', { duration: ms, strongMagnitude: strong, weakMagnitude: weak }); if (p && p.catch) p.catch(() => {}); } }
  /** Short prompt label for an action on the active device. */
  label(a) { if (this.device === 'pad') { const p = this.s.binds.pad[a]; if (p !== undefined && p !== null) return { pad: p, text: PAD_NAMES[p] }; } const k = this.s.binds.key[a]; return { text: keyName(k).replace('Left click', 'LMB').replace('Right click', 'RMB') }; }
  static action(id) { return BY[id]; }
}
