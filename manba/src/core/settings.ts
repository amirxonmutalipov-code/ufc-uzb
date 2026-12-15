export interface Settings { quality: 0 | 1 | 2; res: number; vol: number; crowd: number; blood: boolean; shake: boolean; rel: 'raqib' | 'ekran'; mins: number; rounds: number; level: number; fps: boolean; binds: Record<string, string> | null; tut: boolean; seen: boolean }
const K = 'temir-qafas-1', D: Settings = { quality: 1, res: 0, vol: .8, crowd: .7, blood: true, shake: true, rel: 'raqib', mins: 2, rounds: 3, level: 1, fps: false, binds: null, tut: false, seen: false };
export const S: Settings = { ...D }; try { Object.assign(S, JSON.parse(localStorage.getItem(K) ?? '{}')); } catch { /* saqlash yo'q */ }
export const save = () => { try { localStorage.setItem(K, JSON.stringify(S)); } catch { /* saqlash yo'q */ } };
