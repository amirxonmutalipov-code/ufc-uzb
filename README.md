# Temir Qafas MMA

Brauzerda ishlaydigan 3D MMA jang o'yini. Kompyuterda ham, telefonda ham ishlaydi. `index.html` faylini brauzerda oching, o'rnatish kerak emas.

## Rejimlar
- **Karyera:** o'z jangchingizni yarating, mashq qiling, 12-o'rindan jahon chempionigacha ko'tariling, 3 ta kamar.
- **Tez jang:** 12 jangchi, 5 daraja, 3 yoki 5 raund.
- **Mashq:** boshqaruvni o'rgatadigan 10 vazifa.

Turnir rejimi hali yo'q.

## Boshqaruv
| Tugma | Tik turganda | Yerda (parter) |
|---|---|---|
| W A S D | Yurish | S: turish |
| Chap tugma | Musht, zarbalar o'zi almashadi | Urish |
| O'ng tugma | Tepki, yaqinda tizza | Bo'g'ish |
| Probel | Ushlab turish: himoya, tez bosish: qochish | Raqibni to'xtatish |
| E | Kurash | O'tish yoki chiqish |

Kursor raqibning boshi, qorni yoki oyog'ida tursa, zarba o'sha joyga tushadi. V: kamera, Esc: pauza.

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
Jangchilar o'ylab topilgan. Odam modeli: MakeHuman (CC0). Zarba, tepki va yurish harakatlari: CMU Graphics Lab Motion Capture Database (mocap.cs.cmu.edu), haqiqiy odamlardan yozilgan, erkin foydalanish. Grafika: Three.js (MIT). Shriftlar: Saira (SIL OFL).
