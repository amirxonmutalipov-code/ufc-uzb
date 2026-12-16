export type Act = 'fwd' | 'back' | 'left' | 'right' | 'punch' | 'kick' | 'block' | 'grab' | 'cam' | 'pause';
/** Butun o'yin: yurish, 2 ta sichqoncha tugmasi, Probel va E. Parterda ham shu tugmalar. */
export const ACTS: [Act, string, string][] = [
  ['fwd', 'Oldinga', 'KeyW'], ['back', 'Orqaga, yerda turish', 'KeyS'], ['left', 'Chapga', 'KeyA'], ['right', "O'ngga", 'KeyD'],
  ['punch', 'Musht', 'Mouse0'], ['kick', "Tepki, yerda bo'g'ish", 'Mouse2'], ['block', 'Himoya va qochish', 'Space'], ['grab', "Kurash, yerda o'tish", 'KeyE'],
  ['cam', 'Kamera', 'KeyV'], ['pause', 'Pauza', 'Escape'],
];
export const keyName = (c: string) => ({ Mouse0: 'Chap tugma', Mouse1: "G'ildirak", Mouse2: "O'ng tugma", ShiftLeft: 'Shift', ShiftRight: "O'ng Shift", Space: 'Probel', Escape: 'Esc', ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→' } as Record<string, string>)[c] ?? c.replace(/^Key|^Digit/, '');
const TN: Partial<Record<Act, string>> = { fwd: 'Joystik', back: 'Joystik', punch: 'Musht', kick: 'Tepki', block: 'Himoya', grab: 'Kurash' };
export type Key = 'p' | 'k' | 'g' | 'b' | 'x'; const KEY: Partial<Record<Act, Key>> = { punch: 'p', kick: 'k', grab: 'g', block: 'b', back: 'x' };
export class Input {
  touch = matchMedia('(hover: none) and (pointer: coarse)').matches; tq: [Key, 't' | 'u' | 'd'][] = []; private bt = 0; jx = 0; jy = 0; vd = new Set<Act>(); push(a: Act) { if (this.active) this.q.push(a); }
  binds: Record<Act, string> = Object.fromEntries(ACTS.map(a => [a[0], a[2]])) as any; down = new Set<string>(); private q: Act[] = []; mx = 0; my = 0; active = false; rebinding: ((c: string) => void) | null = null; dbl: Act | null = null; private last: Partial<Record<Act, number>> = {};
  constructor(el: HTMLElement) {
    const press = (c: string, e: Event) => { if (this.rebinding) { e.preventDefault(); e.stopPropagation(); const r = this.rebinding; this.rebinding = null; r(c); return; } if (!this.active) return; if (this.down.has(c)) return; this.down.add(c); for (const a of ACTS) if (this.binds[a[0]] === c) { const n = performance.now(), k = KEY[a[0]]; if (k) this.tq.push([k, k === 'b' ? 'd' : 't']); if (k === 'b') this.bt = n; this.q.push(a[0]); if (a[0] === 'fwd' || a[0] === 'back' || a[0] === 'left' || a[0] === 'right') { if (n - (this.last[a[0]] ?? -999) < 240) this.dbl = a[0]; this.last[a[0]] = n; } } };
    addEventListener('touchstart', () => { this.touch = true; document.body.classList.add('tch'); }, { capture: true, passive: true }); if (this.touch) document.body.classList.add('tch');
    addEventListener('keydown', e => { if (this.touch && e.isTrusted && /^(Key|Arrow|Space|Shift)/.test(e.code)) { this.touch = false; document.body.classList.remove('tch'); } if (this.active && !(e.target as HTMLElement)?.closest?.('input') && !e.ctrlKey && !e.metaKey && e.code !== 'F5' && e.code !== 'F11' && e.code !== 'F12') e.preventDefault(); if (!e.repeat) press(e.code, e); }, true); const rel = (c: string) => { if (this.down.delete(c) && c === this.binds.block && performance.now() - this.bt < 170) this.tq.push(['b', 't']); }; addEventListener('keyup', e => rel(e.code)); addEventListener('blur', () => this.down.clear());
    addEventListener('mousemove', e => { this.mx = e.clientX; this.my = e.clientY; }); el.addEventListener('mousedown', e => press('Mouse' + e.button, e)); addEventListener('mousedown', e => { if (this.rebinding) press('Mouse' + e.button, e); }, true); addEventListener('mouseup', e => rel('Mouse' + e.button)); addEventListener('contextmenu', e => e.preventDefault());
  }
  held(a: Act) { return this.down.has(this.binds[a]) || this.vd.has(a); } take(): Act[] { const r = this.q; this.q = []; return r; } name(a: Act) { return this.touch && TN[a] ? TN[a]! : keyName(this.binds[a]); }
}
