// Tiny DOM helpers shared by the HUD and menus.
import { PAD_NAMES } from '../input.js';
export function h(tag, attrs, ...kids) { const e = document.createElement(tag); for (const k in attrs || {}) { const v = attrs[k]; if (v === null || v === undefined || v === false) continue; if (k === 'class') e.className = v; else if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (k === 'style') e.style.cssText = v; else if (k === 'html') e.innerHTML = v; else if (k in e && k !== 'list' && typeof v !== 'string') e[k] = v; else e.setAttribute(k, v === true ? '' : v); } for (const c of kids.flat(9)) if (c !== null && c !== undefined && c !== false) e.append(c.nodeType ? c : document.createTextNode(c)); return e; }
/** Write only when the value changed. */
export function set(e, v) { if (e._v !== v) { e._v = v; e.textContent = v; } }
export function cls(e, c, on) { const k = '_c' + c; if (e[k] !== !!on) { e[k] = !!on; e.classList.toggle(c, !!on); } }
export function sty(e, p, v) { const k = '_s' + p; if (e[k] !== v) { e[k] = v; e.style.setProperty(p, v); } }
/** Key cap or controller glyph for an action. */
export function glyph(l) { if (!l) return h('kbd', {}, '?'); if (l.pad !== undefined) { const n = PAD_NAMES[l.pad]; return h('kbd', { class: 'pad' + (l.pad < 4 ? ' face p' + n : '') }, n.replace('D-pad ', 'D-').replace('up', '↑').replace('down', '↓').replace('left', '←').replace('right', '→')); } return h('kbd', {}, l.text); }
const S = (d, x = '') => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" ${x}>${d}</svg>`;
export const ICON = {
  wall: S('<path d="M4 4h16v16H4zM4 9.3h16M4 14.6h16M9 4v5.3M15 9.3v5.3M9 14.6V20"/>'), floor: S('<path d="M2 14l10-6 10 6-10 6zM7 11l10 6M17 11L7 17"/>'), ramp: S('<path d="M3 20L21 5v15zM9 15v5M15 10v10"/>'), roof: S('<path d="M12 5L2 17h20zM12 5v12"/>'),
  heart: S('<path d="M12 20S4 14.6 4 9.2A4.2 4.2 0 0 1 12 7a4.2 4.2 0 0 1 8 2.2C20 14.6 12 20 12 20z" fill="currentColor"/>'), shield: S('<path d="M12 3l7 3v6c0 4.6-3.2 7.6-7 9-3.8-1.4-7-4.400-7-9V6z" fill="currentColor"/>'), people: S('<circle cx="9" cy="8" r="3.4"/><path d="M3 20c0-3.600 2.700-6 6-6s6 2.400 6 6M16 5.200a3.200 3.200 0 0 1 0 6M17.500 14.300c2.200.8 3.500 2.800 3.500 5.700"/>'), aim: S('<circle cx="12" cy="12" r="7"/><path d="M12 2v6M12 16v6M2 12h6M16 12h6"/>'),
  wind: S('<path d="M3 9h11a3 3 0 1 0-3-3M3 14h15a3 3 0 1 1-3 3M3 19h6"/>'), gear: S('<circle cx="12" cy="12" r="3.200"/><path d="M12 2.500v3M12 18.500v3M2.500 12h3M18.500 12h3M5.300 5.300l2.100 2.100M16.600 16.600l2.100 2.100M5.300 18.700l2.100-2.100M16.600 7.400l2.100-2.100"/>'), full: S('<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>'), lock: S('<rect x="5" y="11" width="14" height="9" rx="1"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>'), check: S('<path d="M4 12.500l5 5L20 6.500"/>'),
};
