import { mk, Pose, PoseDef, STANCE } from '../fighter/pose';
const PI = Math.PI;
export type PosId = 'clinch' | 'cage' | 'td' | 'single' | 'body' | 'guard' | 'half' | 'side' | 'mount' | 'back' | 'turtle' | 'armbar' | 'triangle' | 'guilS';
/** Qo'lni raqib tanasiga yoki matga bog'lash: [suyak | 'G', x, y, z] (suyak bo'g'imidan siljish, tinch holat koord.) */
export type Att = Partial<Record<'handL' | 'handR', [string, number, number, number]>>;
export interface PairPose { top: Pose; bot: Pose; aTop: Att; aBot: Att; name: string; ground: boolean }
const D = (d: PoseDef) => mk(d, mk({ elbL: [0.6, -1, 0], elbR: [-0.6, -1, 0], handL: [0.12, 0.25, 0.35], handR: [-0.12, 0.25, 0.35], kneL: [0.2, 0, 1], kneR: [-0.2, 0, 1] }));
const GL: PoseDef = { handL: [0.10, 0.36, 0.24], handR: [-0.10, 0.36, 0.24], elbL: [0.5, -1, 0.2], elbR: [-0.5, -1, 0.2] };
// Juft holatlar koordinatasi: ostdagining toslari markazda, boshi -Z tomonda. Ustdagi -Z ga qaraydi (yaw = PI), uning chapi = -X.
export const POS: Record<PosId, PairPose> = {
  clinch: { name: 'Klinch', ground: false,
    top: D({ hip: [0.02, 0.89, 0.27], hipR: [PI - 0.2, 0.12, 0], chest: [0, 0.14, 0.08], head: [0.1, 0.05, 0.22], footL: [-0.16, 0.085, 0.12], footR: [0.17, 0.10, 0.56], kneL: [-0.2, 0, -1], kneR: [0.4, 0, -1], fL: [PI, 0], fR: [PI + 0.6, 0.25], elbL: [0.4, -1, 0.1], elbR: [-0.4, -1, 0.1] }),
    bot: D({ hip: [-0.02, 0.89, -0.27], hipR: [-0.2, 0.12, 0], chest: [0, 0.14, 0.08], head: [0.1, 0.05, 0.22], footL: [0.16, 0.085, -0.12], footR: [-0.17, 0.10, -0.56], kneL: [0.2, 0, 1], kneR: [-0.4, 0, 1], fL: [0, 0], fR: [-0.6, 0.25], elbL: [0.4, -1, 0.1], elbR: [-0.4, -1, 0.1] }),
    aTop: { handL: ['neck', 0.02, 0.06, -0.11], handR: ['uarmB' + 'L', 0.05, 0, 0.05] }, aBot: { handL: ['neck', 0.02, 0.06, -0.11], handR: ['uarmBL', 0.05, 0, 0.05] } },
  cage: { name: "Panjara yonida", ground: false,
    top: D({ hip: [0, 0.76, 0.36], hipR: [PI, 0.42, 0], chest: [0, 0.16, 0.15], head: [0.2, -0.25, 0.1], footL: [-0.2, 0.085, 0.30], footR: [0.2, 0.11, 0.86], kneL: [-0.3, 0, -1], kneR: [0.3, 0, -1], fL: [PI, 0], fR: [PI + 0.3, 0.45] }),
    bot: D({ hip: [0, 0.88, -0.06], hipR: [0, -0.06, 0], chest: [0, 0.22, 0], head: [0, 0.15, 0.1], footL: [0.22, 0.085, 0.14], footR: [-0.22, 0.085, 0.06], kneL: [0.4, 0, 1], kneR: [-0.4, 0, 1], fL: [0.3, 0], fR: [-0.3, 0] }),
    aTop: { handL: ['hips', -0.12, 0.02, -0.14], handR: ['hips', 0.12, 0.0, -0.14] }, aBot: { handL: ['uarmBR', -0.05, 0.02, 0.06], handR: ['neck', 0.0, 0.04, -0.10] } },
  td: { name: "Ikki oyoqqa o'tish", ground: false,
    top: D({ hip: [0, 0.66, 0.50], hipR: [PI, 0.95, 0], chest: [0, -0.05, 0], head: [0.4, -0.6, 0], footL: [-0.18, 0.1, 0.45], footR: [0.18, 0.12, 1.12], kneL: [-0.2, 0, -1], kneR: [0.2, 0, -1], fL: [PI, 0.1], fR: [PI, 0.6] }),
    bot: D({ hip: [0, 0.78, -0.10], hipR: [0, -0.75, 0], chest: [0, 0.5, 0], head: [0, 0.4, 0], footL: [0.22, 0.50, 0.55], footR: [-0.22, 0.46, 0.55], kneL: [0.3, 1, 0.4], kneR: [-0.3, 1, 0.4], fL: [0, 0.3], fR: [0, 0.3], handL: [0.35, 0.05, 0.3], handR: [-0.35, 0.05, 0.3] }),
    aTop: { handL: ['thighBR', -0.02, 0, -0.10], handR: ['thighBL', 0.02, 0, -0.10] }, aBot: { handL: ['chest', 0.1, 0.2, -0.16] } },
  single: { name: "Bir oyoqqa o'tish", ground: false,
    top: D({ hip: [0.06, 0.78, 0.42], hipR: [PI, 0.62, 0], chest: [0.1, 0.1, 0], head: [0, -0.4, 0.2], footL: [-0.16, 0.09, 0.35], footR: [0.22, 0.11, 0.92], kneL: [-0.2, 0, -1], kneR: [0.3, 0, -1], fL: [PI, 0], fR: [PI + 0.2, 0.5] }),
    bot: D({ hip: [-0.02, 0.88, -0.16], hipR: [0.1, -0.22, 0], chest: [0, 0.4, 0], head: [0, 0.2, 0], footL: [0.12, 0.62, 0.52], footR: [-0.14, 0.085, -0.18], kneL: [0.2, 1, 0.5], kneR: [-0.2, 0, 1], fL: [0, 0.2], fR: [-0.3, 0] }),
    aTop: { handL: ['shinL', 0, -0.02, -0.08], handR: ['thighBL', 0.04, -0.06, -0.08] }, aBot: { handL: ['chest', 0.1, 0.22, -0.12], handR: ['neck', 0.03, 0.08, -0.08] } },
  body: { name: 'Bel quchoqlab yiqitish', ground: false,
    top: D({ hip: [0, 0.78, 0.26], hipR: [PI, 0.35, 0.15], chest: [0, 0.1, 0.1], head: [0.3, -0.1, 0.1], footL: [-0.2, 0.085, 0.2], footR: [0.22, 0.1, 0.62], kneL: [-0.2, 0, -1], kneR: [0.3, 0, -1], fL: [PI, 0], fR: [PI + 0.3, 0.3] }),
    bot: D({ hip: [0, 0.84, -0.08], hipR: [0, -0.55, -0.25], chest: [0, 0.2, 0], head: [0, 0.2, 0], footL: [0.2, 0.28, 0.42], footR: [-0.2, 0.12, 0.10], kneL: [0.3, 0.5, 1], kneR: [-0.3, 0, 1], fL: [0, 0.2], fR: [0, 0] }),
    aTop: { handL: ['spine', -0.06, 0, -0.15], handR: ['spine', 0.06, 0.03, -0.15] }, aBot: { handL: ['uarmBR', -0.04, 0, 0.05], handR: ['uarmBL', 0.04, 0, 0.05] } },
  guard: { name: 'Yopiq gard', ground: true,
    top: D({ hip: [0, 0.42, 0.44], hipR: [PI, 0.55, 0], chest: [0, 0.12, 0], head: [0, -0.15, 0], footL: [-0.17, 0.10, 0.70], footR: [0.17, 0.10, 0.70], kneL: [-0.55, -0.6, -1], kneR: [0.55, -0.6, -1], fL: [PI, 2.2], fR: [PI, 2.2] }),
    bot: D({ hip: [0, 0.15, 0], hipR: [0, -1.42, 0], chest: [0, 0.22, 0], head: [0, 0.42, 0], footL: [0.06, 0.52, 0.76], footR: [-0.06, 0.58, 0.74], kneL: [1, 0.45, -0.1], kneR: [-1, 0.45, -0.1], fL: [0, 0.6], fR: [0, 0.6], ...GL }),
    aTop: { handL: ['chest', -0.10, 0.10, 0.13], handR: ['chest', 0.10, 0.10, 0.13] }, aBot: {} },
  half: { name: 'Yarim gard', ground: true,
    top: D({ hip: [0.06, 0.34, 0.24], hipR: [PI + 0.12, 1.22, 0], chest: [0, 0.05, 0], head: [0.4, -0.55, 0], footL: [-0.40, 0.10, 0.78], footR: [0.14, 0.12, 0.92], kneL: [-0.9, -0.7, -0.5], kneR: [0.2, -1, -0.3], fL: [PI, 2.0], fR: [PI, 2.0] }),
    bot: D({ hip: [0, 0.14, 0], hipR: [0.08, -1.48, 0], chest: [0, 0.12, 0], head: [-0.2, 0.3, 0], footL: [0.06, 0.22, 0.80], footR: [0.22, 0.12, 0.66], kneL: [1, 0.8, 0], kneR: [-0.2, 1, 0.1], fL: [0, 0.3], fR: [0.3, 0.2], ...GL }),
    aTop: { handL: ['neck', -0.12, 0.02, 0.02], handR: ['uarmBL', 0.03, 0, 0.05] }, aBot: { handR: ['spine', 0.08, 0.1, -0.14] } },
  side: { name: 'Yon nazorat', ground: true,
    top: D({ hip: [-0.50, 0.27, -0.34], hipR: [PI / 2, 1.38, 0], chest: [0, 0.02, 0], head: [0.2, -0.45, 0], footL: [-1.22, 0.10, -0.62], footR: [-0.92, 0.10, 0.02], kneL: [0.2, -1, -0.5], kneR: [0.5, -0.8, 0.7], fL: [PI / 2, 2.0], fR: [PI / 2, 2.0] }),
    bot: D({ hip: [0, 0.14, 0], hipR: [0, -1.52, 0], chest: [0, 0.03, 0], head: [0.3, 0.12, 0], footL: [0.20, 0.09, 0.48], footR: [-0.14, 0.09, 0.56], kneL: [0.3, 1, 0.2], kneR: [-0.2, 1, 0.2], fL: [0, 0], fR: [0, 0], handL: [0.16, 0.22, 0.22], handR: [-0.2, 0.1, 0.26] }),
    aTop: { handL: ['neck', 0.12, 0.05, -0.02], handR: ['hips', 0.16, 0.05, 0.02] }, aBot: { handL: ['neck', 0.0, 0.02, 0.08], handR: ['hips', 0.1, 0.02, 0.12] } },
  mount: { name: 'Maunt', ground: true,
    top: D({ hip: [0, 0.44, -0.12], hipR: [PI, 0.30, 0], chest: [0, 0.14, 0], head: [0, 0.2, 0], footL: [-0.25, 0.09, 0.24], footR: [0.25, 0.09, 0.24], kneL: [-0.8, -0.5, -1], kneR: [0.8, -0.5, -1], fL: [PI, 2.2], fR: [PI, 2.2] }),
    bot: D({ hip: [0, 0.14, 0], hipR: [0, -1.52, 0], chest: [0, 0.06, 0], head: [0, 0.22, 0], footL: [0.17, 0.09, 0.50], footR: [-0.17, 0.09, 0.52], kneL: [0.1, 1, 0.2], kneR: [-0.1, 1, 0.2], fL: [0, 0], fR: [0, 0], ...GL }),
    aTop: { handL: ['chest', -0.12, 0.14, 0.14], handR: ['chest', 0.12, 0.14, 0.14] }, aBot: {} },
  back: { name: 'Orqa nazorat', ground: true,
    top: D({ hip: [0, 0.40, 0.10], hipR: [PI, 1.28, 0], chest: [0, -0.05, 0], head: [0.35, -0.35, 0], footL: [-0.13, 0.12, 0.60], footR: [0.13, 0.12, 0.60], kneL: [-1, -0.35, -0.1], kneR: [1, -0.35, -0.1], fL: [PI, 1.6], fR: [PI, 1.6] }),
    bot: D({ hip: [0, 0.17, 0], hipR: [PI, 1.45, 0], chest: [0, -0.16, 0], head: [0, -0.25, 0], footL: [-0.17, 0.10, 0.86], footR: [0.17, 0.10, 0.86], kneL: [-0.4, -1, 0], kneR: [0.4, -1, 0], fL: [PI, 2.1], fR: [PI, 2.1], elbL: [1, 0, 0.3], elbR: [-1, 0, 0.3] }),
    aTop: { handL: ['chest', 0.13, 0.15, 0.02], handR: ['neck', -0.09, 0.0, 0.07] }, aBot: { handL: ['G', -0.22, 0.07, -0.82], handR: ['G', 0.22, 0.07, -0.82] } },
  turtle: { name: 'Toshbaqa', ground: true,
    top: D({ hip: [0, 0.60, 0.50], hipR: [PI, 1.05, 0], chest: [0, 0.10, 0], head: [0.35, -0.5, 0], footL: [-0.28, 0.10, 0.80], footR: [0.26, 0.10, 1.05], kneL: [-0.5, -0.6, -1], kneR: [0.4, -0.6, -1], fL: [PI, 1.4], fR: [PI, 1.1] }),
    bot: D({ hip: [0, 0.43, 0.10], hipR: [PI, 1.42, 0], chest: [0, 0.12, 0], head: [0, -0.1, 0], footL: [-0.15, 0.10, 0.50], footR: [0.15, 0.10, 0.50], kneL: [-0.2, -0.7, -1], kneR: [0.2, -0.7, -1], fL: [PI, 2.2], fR: [PI, 2.2], elbL: [1, 0, 0.2], elbR: [-1, 0, 0.2] }),
    aTop: { handL: ['spine', 0.14, 0.02, 0.08], handR: ['spine', -0.14, 0.02, 0.08] }, aBot: { handL: ['G', -0.17, 0.07, -0.60], handR: ['G', 0.17, 0.07, -0.60] } },
  armbar: { name: 'Armbar', ground: true, // top = ushlovchi, yonboshda yotadi
    top: D({ hip: [0.36, 0.16, -0.46], hipR: [-PI / 2, -1.36, 0], chest: [0, 0.14, 0], head: [0, 0.3, 0], footL: [-0.36, 0.26, -0.68], footR: [-0.34, 0.26, -0.20], kneL: [0, 1, 0], kneR: [0, 1, 0.1], fL: [-PI / 2, 0.3], fR: [-PI / 2, 0.3] }),
    bot: D({ hip: [0, 0.14, 0], hipR: [0, -1.52, 0], chest: [0, 0.05, 0], head: [-0.3, 0.1, 0], footL: [0.20, 0.09, 0.50], footR: [-0.16, 0.09, 0.44], kneL: [0.2, 1, 0.2], kneR: [-0.2, 1, 0.2], fL: [0, 0], fR: [0, 0], elbL: [0.2, 0.2, -1] }),
    aTop: { handL: ['handL', 0.01, 0.0, 0.03], handR: ['handL', -0.01, 0.0, -0.03] }, aBot: { handL: ['G', 0.80, 0.44, -0.45], handR: ['G', 0.50, 0.36, -0.36] } },
  triangle: { name: 'Uchburchak', ground: true, // bot = ushlovchi (ostda)
    top: D({ hip: [0, 0.46, 0.52], hipR: [PI, 1.00, 0], chest: [0, 0.2, 0], head: [0, -0.1, 0], footL: [-0.2, 0.10, 0.84], footR: [0.2, 0.10, 0.84], kneL: [-0.5, -0.6, -1], kneR: [0.5, -0.6, -1], fL: [PI, 2.2], fR: [PI, 2.2] }),
    bot: D({ hip: [0, 0.22, -0.02], hipR: [0.1, -1.20, 0], chest: [0, 0.30, 0], head: [0, 0.5, 0], footL: [-0.16, 0.72, 0.26], footR: [0.02, 0.66, 0.44], kneL: [1, 0.6, 0.3], kneR: [-1, 0.6, 0.2], fL: [-0.6, 0.2], fR: [0, 0.4] }),
    aTop: { handL: ['chest', -0.06, 0.2, 0.12], handR: ['hips', 0.12, 0, 0.1] }, aBot: { handL: ['head', 0.03, 0.10, -0.08], handR: ['head', -0.03, 0.12, -0.06] } },
  guilS: { name: 'Gilyotina', ground: false, // bot = ushlovchi (tik)
    top: D({ hip: [0, 0.80, 0.50], hipR: [PI, 1.02, 0], chest: [0, 0.22, 0], head: [0, 0.3, 0], footL: [-0.18, 0.085, 0.36], footR: [0.18, 0.11, 0.82], kneL: [-0.2, 0, -1], kneR: [0.2, 0, -1], fL: [PI, 0], fR: [PI, 0.4] }),
    bot: D({ hip: [0, 0.88, -0.16], hipR: [0, -0.05, 0], chest: [0, 0.12, 0], head: [0, 0.2, 0], footL: [0.18, 0.085, 0.12], footR: [-0.18, 0.1, -0.34], kneL: [0.2, 0, 1], kneR: [-0.3, 0, 1], fL: [0, 0], fR: [-0.4, 0.2] }),
    aTop: { handL: ['hips', -0.14, 0, 0.06], handR: ['hips', 0.14, 0, 0.06] }, aBot: { handL: ['neck', 0.01, 0.02, 0.10], handR: ['neck', -0.03, 0.0, 0.10] } },
};
// Yakka holatlar
export const SHOT: Pose = mk({ hip: [0, 0.56, 0.12], hipR: [0, 0.85, 0], chest: [0, 0.0, 0], head: [0, -0.7, 0], handL: [0.14, 0.15, 0.5], handR: [-0.14, 0.15, 0.5], elbL: [0.5, -1, 0], elbR: [-0.5, -1, 0], footL: [0.12, 0.09, 0.22], footR: [-0.16, 0.13, -0.62], kneL: [0.2, 0, 1], kneR: [-0.1, -0.5, 1], fL: [0, 0], fR: [0, 0.8] }, STANCE);
export const SPRAWL: Pose = mk({ hip: [0, 0.52, -0.42], hipR: [0, 1.0, 0], chest: [0, 0, 0], head: [0, -0.6, 0], handL: [0.2, 0.0, 0.4], handR: [-0.2, 0.0, 0.4], footL: [0.28, 0.13, -1.1], footR: [-0.28, 0.13, -1.12], kneL: [0.1, -0.5, 1], kneR: [-0.1, -0.5, 1], fL: [0.1, 0.8], fR: [-0.1, 0.8] }, STANCE);
export const DOWN_BACK: Pose = D({ hip: [0, 0.15, 0], hipR: [0, -1.12, 0], chest: [0, 0.25, 0], head: [0, 0.35, 0], footL: [0.18, 0.09, 0.50], footR: [-0.20, 0.16, 0.56], kneL: [0.2, 1, 0.3], kneR: [-0.2, 1, 0.3], fL: [0, 0], fR: [0, 0.1], handL: [0.14, 0.3, 0.3], handR: [-0.35, -0.16, -0.12], elbR: [-0.6, 0.3, -1] });
export const DOWN_FRONT: Pose = D({ hip: [0, 0.43, -0.10], hipR: [0, 1.35, 0], chest: [0, 0.12, 0], head: [0, 0.0, 0], footL: [0.15, 0.10, -0.50], footR: [-0.15, 0.10, -0.50], kneL: [0.2, -0.7, 1], kneR: [-0.2, -0.7, 1], fL: [0, 2.2], fR: [0, 2.2], handL: [0.16, 0.50, 0.28], handR: [-0.16, 0.50, 0.28], elbL: [1, 0, 0.2], elbR: [-1, 0, 0.2] });
export const KNEEL: Pose = D({ hip: [0, 0.50, 0], hipR: [0, 0.35, 0], chest: [0, 0.2, 0], head: [0, -0.2, 0], footL: [0.14, 0.09, 0.30], footR: [-0.16, 0.12, -0.42], kneL: [0.2, 0.3, 1], kneR: [-0.15, -0.6, 1], fL: [0, 0], fR: [0, 1.0], handL: [0.14, 0.18, 0.34], handR: [-0.14, 0.28, 0.28] });
export const SIT: Pose = D({ hip: [0, 0.60, 0], hipR: [0, 0.10, 0], chest: [0, 0.28, 0], head: [0, 0.02, 0], footL: [0.24, 0.085, 0.42], footR: [-0.24, 0.085, 0.42], kneL: [0.4, 0.5, 1], kneR: [-0.4, 0.5, 1], fL: [0.35, 0], fR: [-0.35, 0], handL: [0.22, -0.22, 0.42], handR: [-0.22, -0.22, 0.42], elbL: [0.9, 0, -0.3], elbR: [-0.9, 0, -0.3] });
export const SUBNAME: Record<string, string> = { rnc: "Orqadan bo'g'ish", guillotine: 'Gilyotina', armbar: 'Armbar', triangle: 'Uchburchak', kimura: 'Kimura', americana: 'Amerikana' };
