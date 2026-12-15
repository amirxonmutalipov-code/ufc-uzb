# Temir Qafas MMA

Brauzerda ishlaydigan 3D MMA jang o'yini. Kompyuterda ham, telefonda ham ishlaydi. `index.html` faylini brauzerda oching, o'rnatish kerak emas.

## Rejimlar
- **Tez jang:** 12 jangchi, 5 daraja, 3 yoki 5 raund.
- **Mashq:** boshqaruvni o'rgatadigan 11 vazifa.

Karyera, turnir va chempionlik rejimlari hali yo'q.

## Boshqaruv
| Tugma | Vazifasi |
|---|---|
| Kursor balandligi | Zarba joyi: bosh, tana yoki oyoq |
| Sichqoncha chap / o'ng | Jeb / to'g'ri zarba |
| Shift | Kuchliroq variant |
| W A S D | Yurish |
| Q, E | Tepkilar |
| F, G | Apperkot, tizza |
| Probel | Himoya |
| Z, X, C | Egilib qochish |
| T, R | Takedown, klinch yoki submission |
| V, Esc | Kamera, pauza |

Telefonda ekran doim yonbosh: chapda joystik, o'ngda Musht, Tepki, Himoya va Kurash tugmalari. Musht yoki Tepki ustida tepaga yoki pastga surilsa, zarba joyi o'zgaradi.

## Papkalar
- `index.html`: tayyor o'yin (bitta fayl).
- `manba/`: manba kodi (TypeScript, Three.js).

Kodni o'zgartirgandan keyin:

    cd manba
    npm install
    node build.mjs
    cp dist/index.html ../index.html

## Manbalar
Jangchilar o'ylab topilgan. Odam modeli: MakeHuman (CC0). Grafika: Three.js (MIT). Shriftlar: Saira (SIL OFL).
