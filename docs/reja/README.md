# Ona tili: to'liq reja (2026-12-18)

Holat: **reja**. Kod o'zgarmagan. Sanjar bilan [savollar](SAVOLLAR.md) ko'rib chiqilgach ishlar navbatga qo'yiladi.

## Xulosa

Platforma sog'lom va ishlatilyapti: 531 o'quvchi (7 kunda 316 tasi ilovada), 263 ota-ona, 8 xodim; haftasiga 150–190 esse, oyiga 576 ta sinov yozma ishi qo'lda baholanadi. Prod'da sig'im muammosi yo'q, zaxira har kuni olinadi. Redesign 15 bo'lakdan 5 tasida to'xtagan: ilovaning "Bugun" sahifasi va ota-ona qismi yangi, **esse (R-05) boshlanmagan**, panel butunlay eski. Hech biri prod'ga chiqmagan.

### Eng muhim 5 ta ish

| №   | Ish                                                                                             | Nega aynan shu                                                                                                                |
| --- | ----------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| 1   | **Ikki xavfni yopish** (X-01, X-02): kirish chegarasi IP bo'yicha; ega huquqi username bo'yicha | Bitta Wi-Fi'dagi guruh darsda ilovani birga ochsa, bir qismi kira olmaydi. Username bo'shasa, begona odam ustoz bo'lib kiradi |
| 2   | **Baholash: bitta navbat, bitta ekran** (R-10, F-06)                                            | Xodimlarning eng katta ishi: oyiga 576 ta, 6 kishi, hozir 4 xil ekran va qulf yo'q                                            |
| 3   | **O'quvchi essesi** (R-05)                                                                      | Ilovaning yuragi (haftasiga 150+), redesign'da tegilmagan: ilova shusiz chiqa olmaydi                                         |
| 4   | **Panel karkasi, davomat, to'lov** (R-08, R-09, R-12)                                           | Har kungi ish. Davomat sahifasi 67 kishilik guruhda 13 ekran; bosiladigan joylarning yarmi 40 px dan kichik                   |
| 5   | **Ko'r joylarni ochish** (B-01, T-03, T-01): xato logi, brauzer xatolari, varaq rasmi hajmi     | 500 xatoning sababi logda yo'q; ilovadagi oq ekran hech qayerda ko'rinmaydi; bitta varaq rasmi o'rtacha 936 KB                |

### Hajm

41 ta ish, taxminan **100 PR**, 6 to'lqin: 7 ta katta (L), 15 ta o'rta (M), 19 ta kichik (S). 3 ishchi bilan sof ish 8–10 kun; ustoz ko'rigi va prod'dagi kuzatuv haftasi bilan birga taxminan **3–4 hafta**. Migratsiya bitta (F-05, guruh jadvali).

### Birinchi to'lqin (0-to'lqin)

9 ta kichik PR, `main` ga, redesign'ga bog'liq emas, 1 kunlik ish: X-01 (kirish chegarasi), X-02 (ega ID bo'yicha), X-03 (CI'da sir qidirish), B-01 (500 xato logi), B-02 (bot tugmasi xatosi), B-03 (worker xatosi), T-03 (brauzer xatolari), T-06 (eskirgan hujjatlar), D-01 (`redesign` ni `main` bilan tenglashtirish, yarim qolgan R-08a ishini saqlash). Boshlash uchun faqat S-1 javobi kerak (ikki ustozning Telegram ID si).

Keyin: 1-to'lqin panel (karkas, davomat, baholash), 2-to'lqin esse, sinov, to'lov, shundan so'ng panel prod'ga.

### Sizdan kutilayotgan qarorlar

20 ta savol, har birida tavsiya: [SAVOLLAR.md](SAVOLLAR.md). Javobsiz boshlanmaydiganlari: S-1 (ega ID), S-4 (nomlarni ustoz tasdiqlaydi), S-5 (bepul essedan keyingi narx va matn), S-9 (ko'rib chiqilmaganlar), S-13 va S-14 (prod'da faqat siz qila oladigan ishlar).

## Hujjatlar

| Fayl                                  | Nima                                                                                                                                    |
| ------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| [AUDIT.md](AUDIT.md)                  | Hozirgi holat: repo va branch'lar, redesign'da nima tayyor, prod (sog'lik, xatolar, foydalanish, tezlik, xavfsizlik), staging ekranlari |
| [UIUX.md](UIUX.md)                    | Har rol va ekran jadvali (maket, kod holati), dizayn tizimiga qo'shimchalar, yetishmagan oqimlar                                        |
| [ISHLAR.md](ISHLAR.md)                | Hamma ish: nima, nega, hajm, bog'liqlik, xavf, qabul mezoni; to'lqinlar va chiqarish tartibi                                            |
| [SAVOLLAR.md](SAVOLLAR.md)            | 20 ta qaror, tavsiya bilan                                                                                                              |
| [mockups/](mockups/index.html)        | 13 ta yangi maket (32 holat): kompyuter (1440) variantlari, sozlash va tizim, chekka holatlar, bot, sayt                                |
| [skrinshot/](skrinshot/)              | Staging'dan: hozirgi panel (390 va 1440), `redesign` dagi ilova                                                                         |
| [../redesign/](../redesign/README.md) | Asos: arxitektura, oqimlar, dizayn tizimi, 43 maket, R-01…R-15. Shu PR bilan birga `main` ga kiradi (PR #127 ning mazmuni)              |

## Tekshirilgan va tekshirilmagan

Tekshirilgan: prod sog'ligi, 7 kunlik loglar, agregat sonlar (bugun, `prod-check`); staging'da 17 panel sahifasi 390 va 1440 da, 13 ilova sahifasi 390 da (Chromium); yangi maketlar brauzerda ochilgan, gorizontal toshish yo'q.

Tekshirilmagan: iPhone WebKit (ish-serverda o'rnatilmagan, T-04); har API yo'lida begona `id` bilan so'rov (X-06); sekin so'rov matni (S-13); `main` dagi eski ilova ekranlari (staging `redesign` da turgan edi, o'zgartirilmadi); ustoz va xodimlar fikri so'ralmagan.

Staging'da audit uchun o'ylab topilgan "Maket guruhi" (10 o'quvchi, 3 kunlik davomat) va bitta sinov o'quvchisi yaratilgan. Prod'da hech narsa o'zgartirilmagan.
