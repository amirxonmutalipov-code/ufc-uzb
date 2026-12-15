import type { Input } from '../core/input'; import type { Match } from '../combat/match';
/** Telefon boshqaruvi: chapda joystik, o'ngda 4 ta katta tugma. Yozuvlar vaziyatga qarab o'zgaradi. */
export type TK = 'p' | 'k' | 'g' | 'b' | 'x' | 'y'; export type TD = 't' | 'u' | 'd';
const ICON: Record<string, string> = {
  p: '<path d="M7 11V7.5a1.7 1.7 0 0 1 3.4 0V6.4a1.7 1.7 0 0 1 3.4 0v.8a1.7 1.7 0 0 1 3.3.4v1.2a1.6 1.6 0 0 1 2.9.9v4.1c0 3.6-2.6 6.2-6.3 6.2h-1.2c-2 0-3.4-.7-4.6-2.2l-3-3.9c-1.2-1.7.7-3.4 2.1-2.2z"/>',
  k: '<path d="M4 4l5 1.5 1.6 6L17 14l4.5-1.3c1.2-.2 1.6 1.2.6 1.9L16.5 18l-7-1.4L6 11z"/>',
  b: '<path d="M12 2.8l7.5 2.7v5.6c0 4.8-3 8.2-7.5 10.1-4.5-1.9-7.5-5.3-7.5-10.1V5.5z"/>',
  g: '<path d="M5 8.2a2.4 2.4 0 1 1 4.8 0 2.4 2.4 0 0 1-4.8 0zM14.2 8.2a2.4 2.4 0 1 1 4.8 0 2.4 2.4 0 0 1-4.8 0zM3 19c0-4 1.700-7 4.500-7 1.900 0 3.300 1.200 4.500 1.200S14.600 12 16.500 12c2.800 0 4.500 3 4.500 7z"/>' };
/** ekran burilgan bo'lsa ham barmoq joyini to'g'ri hisoblaydi */
const pt = (e: PointerEvent): [number, number] => document.body.classList.contains('rot') ? [e.clientY, innerWidth - e.clientX] : [e.clientX, e.clientY];
export class Touch {
  root = document.createElement('div'); private ring: HTMLElement; private knob: HTMLElement; private b: Record<TK, HTMLElement>; private bos: HTMLElement; private key = ''; private pid = -1; private ox = 0; private oy = 0; private bt = 0; onSkip: () => void = () => {}; onPause: () => void = () => {};
  constructor(host: HTMLElement, private I: Input) {
    const r = this.root; r.className = 'touch'; const btn = (k: TK) => `<button class="t-${k}" data-k=${k}>${ICON[k] ? `<svg viewBox="0 0 24 24" aria-hidden=true>${ICON[k]}</svg>` : ''}<span></span></button>`;
    r.innerHTML = `<div class=joy><i><b></b></i></div><div class=tpad>${(['p', 'k', 'b', 'g', 'x', 'y'] as TK[]).map(btn).join('')}</div><button class=bos>BOS!</button><button class=pz aria-label=Pauza><i></i><i></i></button>`; host.append(r);
    this.ring = r.querySelector('.joy i')!; this.knob = r.querySelector('.joy b')!; this.bos = r.querySelector('.bos')!; this.b = Object.fromEntries([...r.querySelectorAll<HTMLElement>('[data-k]')].map(e => [e.dataset.k, e])) as any; const joy = r.querySelector<HTMLElement>('.joy')!;
    r.addEventListener('contextmenu', e => e.preventDefault()); r.addEventListener('touchstart', e => { if (e.cancelable) e.preventDefault(); }, { passive: false }); r.addEventListener('pointerdown', () => this.onSkip());
    joy.addEventListener('pointerdown', e => { if (this.pid >= 0) return; this.pid = e.pointerId; try { joy.setPointerCapture(e.pointerId); } catch { /* */ } const [x, y] = pt(e); this.ox = x - joy.offsetLeft; this.oy = y - joy.offsetTop; this.ring.style.cssText = `left:${this.ox}px;top:${this.oy}px;bottom:auto`; this.ring.classList.add('on'); this.mv(0, 0); });
    joy.addEventListener('pointermove', e => { if (e.pointerId !== this.pid) return; const [x, y] = pt(e); this.mv(x - joy.offsetLeft - this.ox, y - joy.offsetTop - this.oy); }); const jup = (e: PointerEvent) => { if (e.pointerId === this.pid) this.joyOff(); }; joy.addEventListener('pointerup', jup); joy.addEventListener('pointercancel', jup);
    r.querySelector('.pz')!.addEventListener('pointerdown', e => { e.stopPropagation(); this.onPause(); }); this.bos.addEventListener('pointerdown', () => I.tq.push(['b', 't']));
    for (const k of Object.keys(this.b) as TK[]) { const el = this.b[k]; let id = -1, y = 0, t0 = 0, sent = false, tm = 0; const send = (d: TD) => { if (sent) return; sent = true; clearTimeout(tm); I.tq.push([k, d]); };
      el.addEventListener('pointerdown', e => { id = e.pointerId; y = pt(e)[1]; t0 = performance.now(); sent = false; el.classList.add('on'); try { el.setPointerCapture(id); } catch { /* */ } if (k === 'b') { I.vd.add('block'); this.bt = t0; I.tq.push(['b', 'd']); } else if (k === 'p' || k === 'k') tm = window.setTimeout(() => send('t'), 85); else send('t'); });
      el.addEventListener('pointermove', e => { if (e.pointerId !== id || k === 'b') return; const d = pt(e)[1] - y; if (d < -16) send('u'); else if (d > 16) send('d'); });
      const up = (e: PointerEvent) => { if (e.pointerId !== id) return; id = -1; el.classList.remove('on'); if (k === 'b') { I.vd.delete('block'); if (performance.now() - t0 < 170) I.tq.push(['b', 't']); } else send('t'); }; el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up); }
  }
  private joyOff() { this.pid = -1; this.ring.style.cssText = ''; this.ring.classList.remove('on'); this.mv(0, 0); }
  private mv(x: number, y: number) { const R = 44, l = Math.hypot(x, y), k = l > R ? R / l : 1; this.knob.style.transform = `translate(${x * k}px,${y * k}px)`; const m = Math.min(1, l / R); this.I.jx = m < .2 ? 0 : x / l * m; this.I.jy = m < .2 ? 0 : -y / l * m; }
  release() { this.I.vd.clear(); this.I.tq.length = 0; this.joyOff(); for (const b of Object.values(this.b)) b.classList.remove('on'); }
  update(show: boolean, m: Match | null) {
    const on = show && this.I.touch; if (this.root.classList.contains('on') !== on) { this.root.classList.toggle('on', on); if (!on) this.release(); } if (!on || !m) return; const g = m.g, me = m.A; let L: Record<TK, string> = { p: 'Musht', k: 'Tepki', b: 'Himoya', g: 'Kurash', x: '', y: '' }; let warn = !!m.shootT && m.shootT.by !== me;
    if (g) { const o = g.options(me), has = (k: string) => o.some(x => x.key === k), sub = g.subOptions(me).length > 0; if (g.ground) { const top = g.role(me) === 'top'; L = { p: 'Urish', k: has('adv') ? (top ? "O'tish" : "Ag'darish") : '', b: 'Himoya', g: sub ? "Bo'g'ish" : has('esc') ? 'Chiqish' : '', x: has('up') ? 'Turish' : '', y: sub && has('esc') ? 'Chiqish' : '' }; } else L = { p: 'Urish', k: 'Tizza', b: 'Himoya', g: has('adv') ? 'Yiqitish' : '', x: has('esc') ? 'Ajralish' : '', y: sub ? "Bo'g'ish" : '' }; if (g.tr && g.tr.by !== me && g.tr.d.p < 1) warn = true; }
    if (warn) L.b = "To'xtat!"; const s = !!g?.sub, key = Object.values(L).join('|') + warn + s; if (key === this.key) return; this.key = key; this.root.classList.toggle('sb', s); if (s) { this.I.vd.clear(); } for (const k of Object.keys(L) as TK[]) { const e = this.b[k]; e.querySelector('span')!.textContent = L[k]; e.style.display = L[k] ? '' : 'none'; } this.b.b.classList.toggle('warn', warn);
  }
}
