export type Act = 'fwd' | 'back' | 'left' | 'right' | 'lead' | 'rear' | 'mod' | 'kickL' | 'kickR' | 'upper' | 'knee' | 'block' | 'slipL' | 'slipR' | 'duck' | 'td' | 'clinch' | 'cam' | 'pause';
export const ACTS: [Act, string, string][] = [
  ['fwd', 'Oldinga', 'KeyW'], ['back', 'Orqaga', 'KeyS'], ['left', 'Chapga', 'KeyA'], ['right', "O'ngga", 'KeyD'],
  ['lead', "Oldingi qo'l: jeb", 'Mouse0'], ['rear', "Orqadagi qo'l: to'g'ri zarba", 'Mouse2'], ['mod', 'Kuchli variant (ushlab turing)', 'ShiftLeft'],
  ['kickL', 'Oldingi oyoq tepkisi', 'KeyQ'], ['kickR', 'Orqadagi oyoq tepkisi', 'KeyE'], ['upper', 'Apperkot', 'KeyF'], ['knee', 'Tizza', 'KeyG'],
  ['block', 'Himoya', 'Space'], ['slipL', "Chapga egilish", 'KeyZ'], ['slipR', "O'ngga egilish", 'KeyX'], ['duck', "Cho'nqayish", 'KeyC'],
  ['td', "Takedown / yerdan turish", 'KeyT'], ['clinch', 'Klinch / submission', 'KeyR'], ['cam', 'Kamerani almashtirish', 'KeyV'], ['pause', 'Pauza', 'Escape'],
];
export const keyName = (c: string) => ({ Mouse0: 'Chap tugma', Mouse1: "G'ildirak", Mouse2: "O'ng tugma", ShiftLeft: 'Shift', ShiftRight: "O'ng Shift", Space: 'Probel', Escape: 'Esc', ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→' } as Record<string, string>)[c] ?? c.replace(/^Key|^Digit/, '');
const TN: Partial<Record<Act, string>> = { fwd: 'Joystik', lead: 'Musht', rear: 'Musht', mod: 'Musht', kickL: 'Tepki', kickR: 'Tepki', block: 'Himoya', td: 'Kurash', clinch: 'Kurash', knee: 'Tepki', upper: 'Musht', back: 'Joystik' };
export class Input {
  touch = matchMedia('(hover: none) and (pointer: coarse)').matches; tq: ['p' | 'k' | 'g' | 'b' | 'x' | 'y', 't' | 'u' | 'd'][] = []; jx = 0; jy = 0; vd = new Set<Act>(); push(a: Act | `+${Act}`) { if (this.active) this.q.push(a as Act); }
  binds: Record<Act, string> = Object.fromEntries(ACTS.map(a => [a[0], a[2]])) as any; down = new Set<string>(); private q: Act[] = []; mx = 0; my = 0; active = false; rebinding: ((c: string) => void) | null = null; dbl: Act | null = null; private last: Partial<Record<Act, number>> = {};
  constructor(el: HTMLElement) {
    const press = (c: string, e: Event) => { if (this.rebinding) { e.preventDefault(); e.stopPropagation(); const r = this.rebinding; this.rebinding = null; r(c); return; } if (!this.active) return; if (this.down.has(c)) return; this.down.add(c); for (const a of ACTS) if (this.binds[a[0]] === c) { this.q.push(a[0]); const n = performance.now(); if (a[0] === 'fwd' || a[0] === 'back' || a[0] === 'left' || a[0] === 'right') { if (n - (this.last[a[0]] ?? -999) < 240) this.dbl = a[0]; this.last[a[0]] = n; } } };
    addEventListener('touchstart', () => { this.touch = true; document.body.classList.add('tch'); }, { capture: true, passive: true }); if (this.touch) document.body.classList.add('tch');
    addEventListener('keydown', e => { if (this.touch && e.isTrusted && /^(Key|Arrow|Space|Shift)/.test(e.code)) { this.touch = false; document.body.classList.remove('tch'); } if (this.active && !(e.target as HTMLElement)?.closest?.('input') && !e.ctrlKey && !e.metaKey && e.code !== 'F5' && e.code !== 'F11' && e.code !== 'F12') e.preventDefault(); if (!e.repeat) press(e.code, e); }, true); addEventListener('keyup', e => this.down.delete(e.code)); addEventListener('blur', () => this.down.clear());
    addEventListener('mousemove', e => { this.mx = e.clientX; this.my = e.clientY; }); el.addEventListener('mousedown', e => press('Mouse' + e.button, e)); addEventListener('mousedown', e => { if (this.rebinding) press('Mouse' + e.button, e); }, true); addEventListener('mouseup', e => this.down.delete('Mouse' + e.button)); addEventListener('contextmenu', e => e.preventDefault());
  }
  held(a: Act) { return this.down.has(this.binds[a]) || this.vd.has(a); } take(): Act[] { const r = this.q; this.q = []; return r; } name(a: Act) { return this.touch && TN[a] ? TN[a]! : keyName(this.binds[a]); }
}
