# Hozirgi holat auditi

> 2026-12-18, 13:30–15:00. `main` ce71048, `redesign` 35ff2bc. Prod: faqat o'qish (`prod-check`), sonlar agregat (`count`, `avg`), shaxsiy ma'lumotsiz. Staging: `redesign` branch'i, o'ylab topilgan 10 o'quvchili guruh bilan.
> Bu hujjat [redesign/ARCHITECTURE.md](../redesign/ARCHITECTURE.md) ni takrorlamaydi: undagi sonlar bir kun oldingi, bu yerda faqat yangilangani va unda yo'q narsa.

## 1. Repo va branch'lar

| Narsa                      | Holat                                                                                                                                                                                                                                                                                                         |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `main`                     | Prod'dagi kod. API 18,5 ming qator (46 jadval, 52 migratsiya), panel 17,7 ming, ilova 6,6 ming, bot 0,6 ming, `shared` 4,6 ming (27 test fayli)                                                                                                                                                               |
| `redesign`                 | `main` dan 16 commit oldinda, 1 commit orqada (#129 olinmagan). 443 fayl, +22 511 / −3 122 qator. **Prod'ga chiqmagan**                                                                                                                                                                                       |
| Ochiq PR                   | Bitta: #127 (redesign hujjatlari, `main` ga). Shu PR uni o'z ichiga oladi (pastda)                                                                                                                                                                                                                            |
| Ochiq issue                | Yo'q                                                                                                                                                                                                                                                                                                          |
| Tugallanmagan ish          | `r08a-panel-shell` (R-08a, panel karkasi): ishchi papkasida (`~/work/t1218-092653-6`) commit qilinmagan o'zgarishlar bor, push qilinmagan. Ishchi to'xtatilgan                                                                                                                                                |
| Eski branch'lar            | `feat/admin-blue-design`, `feat/admin-dark-mode`, `feat/backup-download`, `feat/essay-stats` (2026-11-16), `feat/admin-sidebar-tone` (12-06): `main` ga kirmagan. `feat/ui-polish`, `r04a…r07b`, `ai/t1217-173927`: merge bo'lgan                                                                             |
| `eslint-suppressions.json` | `main` da 72 fayl (115 ta `!`, 28 uzun funksiya, 23 uzun fayl), `redesign` da 68                                                                                                                                                                                                                              |
| Testlar                    | API: 47 test fayli. `shared`: 27. Panel va ilovada birlik test yo'q. Brauzer testi: `main` da 3 fayl, `redesign` da 13                                                                                                                                                                                        |
| CI                         | format, lint, build, migratsiya, drift, typecheck, test, Playwright (faqat Chromium), Docker. **Yo'q:** WebKit, sir qidirish (repo public), bog'liqlik auditi                                                                                                                                                 |
| Hujjatlar                  | `docs/STAGING.md` va `docs/BACKUP.md` eskirgan: staging "noutbukda, AWS'da" deb yozilgan (aslida ish-serverda `stg`), zaxira "03:00, Telegram'ga fayl" deb yozilgan (aslida 03:20, lokal va S3). `docs/PLAN.md` loyiha boshidagi reja (3 tab, shadcn, Click): tarix sifatida qolgan, hozirgi holatga mos emas |

### Redesign: nima tayyor, nima qoldi

Vazifada "R-01..R-05 bajarilgan" deyilgan. Branch'dagi haqiqiy holat boshqacha: **R-05 (esse) boshlanmagan, uning o'rniga R-07 (ota-ona) tayyor.**

| Bo'lak                             | Holat                    | Dalil                                                                               |
| ---------------------------------- | ------------------------ | ----------------------------------------------------------------------------------- |
| R-01 Dizayn tizimi (`packages/ui`) | Tayyor (a, b, c, d)      | #133–#136. `/_kit` sahifasi staging'da ochiladi                                     |
| R-02 Yozuv (`oʻ`, `gʻ`)            | Tayyor                   | #132                                                                                |
| R-03 API: o'qish                   | Tayyor (a, b)            | #130, #131                                                                          |
| R-04 Ilova karkasi va Bugun        | Tayyor (a, b, c, d)      | #137–#141                                                                           |
| R-05 Esse (o'quvchi)               | **Boshlanmagan**         | Staging'da "Yangi esse" hali eski: birinchi savol "Kim tekshirsin?"                 |
| R-06 Ilova: qolgani                | Boshlanmagan             | Natijalar, Davomat, To'lov, Profil, Ustozga yozish: eski sahifa, yangi shrift bilan |
| R-07 Ota-ona                       | Tayyor (a, b)            | #142, #143                                                                          |
| R-08 Panel karkasi va Bugun        | Yarmida, push qilinmagan | `r08a-panel-shell` ishchi papkasida                                                 |
| R-09…R-15                          | Boshlanmagan             | Panel `redesign` da ham `main` dagidek                                              |

15 bo'lakdan 5 tasi tayyor. Qolgani: ilovada 2 ta (R-05, R-06), panelda 6 ta (R-08…R-13), bot va sayt (R-14), yakun (R-15).

## 2. Prod

### Sog'lik

- Konteynerlar: `onatili-api` sog'lom, `worker`, `bot`, `web` 4 soatdan beri ishlayapti (oxirgi deploy: #129). Faol ogohlantirish yo'q.
- Resurs: API 137 MB / 1 GB, worker 62 MB / 2 GB, Postgres 98 MB / 768 MB, CPU deyarli nol. Server: disk 31%, xotira 11 GB dan 8 GB bo'sh. **Sig'im muammosi yo'q.**
- Zaxira: bugun 03:24, baza 3,6 MB va media 1,6 GB, lokal va S3. Media arxivi har kuni to'liq olinadi.
- Baza kichik: eng katta jadval `EssayReview` 6 MB.

### Xatolar (oxirgi 7 kun, Loki)

| Qayerda | Nima                                                                         | Necha marta                          | Xulosa                                                                                                               |
| ------- | ---------------------------------------------------------------------------- | ------------------------------------ | -------------------------------------------------------------------------------------------------------------------- |
| API     | `ERROR [ExceptionsHandler] Object(2) {`                                      | 4 (17-dekabr 18:20, 5 soniya ichida) | 500 xato. Sababi logda yo'q: obyekt ochilmagan, yo'l va stack yozilmagan. **B-01**                                   |
| Bot     | `review: Call to 'editMessageText' failed! (400: message to edit not found)` | 13                                   | Xodim botdagi tugmani bosganda. Katta ehtimol bilan ikki xodim bitta xabarni bosgan yoki xabar o'chirilgan. **B-02** |
| Worker  | `[notify] … xato: read ECONNRESET`, `Telegram timeout`                       | 8                                    | Telegram tarmoq uzilishi. Navbat 8 marta qayta urinadi: yo'qotish yo'q, kuzatish yetarli                             |
| Worker  | `Record to update not found` (Prisma P2025)                                  | 1                                    | O'chirilgan yozuvga ish kelgan. **B-03**                                                                             |
| Bot     | `Network request for 'sendMessage' failed`, `review: fetch failed`           | 2                                    | Tarmoq, bir martalik                                                                                                 |
| Web     | 502                                                                          | 1 (5 soatda 1 944 so'rovdan)         | Deploy payti                                                                                                         |

Brauzerdagi xatolar (oq ekran, JS xatosi) hech qayerda yig'ilmaydi: panelda `ErrorBoundary` bor, ilovada yo'q, ikkalasi ham serverga xabar bermaydi. **T-03**

### Foydalanish (2026-12-18)

| Ko'rsatkich                                     | Bugun                                                                                    | ARCHITECTURE.md (17-dekabr) bilan farq                                                   |
| ----------------------------------------------- | ---------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| O'quvchi                                        | 531 (7 kunda +26), 316 tasi 7 kunda ilovada                                              | O'zgarmagan                                                                              |
| Ota-ona                                         | 263 (7 kunda +20), 107 tasi 7 kunda ilovada                                              | +2                                                                                       |
| Xodim                                           | 2 ustoz, 6 yordamchi, hammasi faol                                                       |                                                                                          |
| Guruh o'quvchisi                                | 358, 193 tasida tasdiqlangan ota-ona (54%)                                               |                                                                                          |
| Ko'rib chiqilmagan (guruhsiz, qabul qilinmagan) | **373**                                                                                  | ARCHITECTURE "105" deydi: u boshqa hisob (faqat bitta navbat). Aniqlashtirish kerak, S-9 |
| Esse (o'quvchi yuborgan)                        | 614. Haftasiga: 93, 161, 188, shu hafta 157 (juma kuni)                                  | O'sish to'xtamagan                                                                       |
| Esse holati                                     | 543 AI tekshirgan, 63 ustoz baholagan, 7 AI xato, 1 to'lov kutmoqda                      |                                                                                          |
| Sinov yozma ishi                                | 30 kunda 576 marta baholangan, 6 xodim                                                   |                                                                                          |
| Davomat                                         | 30 kunda 3 033 belgi. Saqlash 91, ota-onaga yuborish 62                                  | Saqlash yuborishdan 29 ta ko'p                                                           |
| Naqd to'lov                                     | 30 kunda 245 (jurnalda 261 belgilash, 13 bekor qilish)                                   |                                                                                          |
| Online to'lov                                   | 2 ta chek, 0 obuna, 206 bepul sinov essesi                                               | Online pul oqimi ishlamayapti                                                            |
| Videodars, test                                 | 2 dars, 16 urinish (hammasi eski)                                                        | Ishlatilmayapti                                                                          |
| AI (30 kun)                                     | 1 412 so'rov, to'rt model. 30 kunda taxminan 5,2 mln kiruvchi va 6,1 mln chiquvchi token |                                                                                          |
| Yozishma                                        | 30 kunda 4 495 yozuv (bot xabarlari jurnali bilan birga)                                 |                                                                                          |

Xodimlar jurnali (30 kun, eng ko'p bajarilgan ishlar): sinov yozma ishini baholash 576, to'lov belgilash 261, o'quvchi qo'shish 205, o'quvchini hisobga bog'lash 181, ota-onani tasdiqlash 115, davomat 91, esse baholash 65, guruhdan chiqarish 43. Bu tartib rejadagi ustuvorlik bilan mos: **baholash, to'lov, odamlar, davomat.**

### Tezlik (5 soatlik kirish logi, 2 000 so'rov)

| So'rov                                    | Soni | O'rtacha javob | Izoh                                                                                                           |
| ----------------------------------------- | ---- | -------------- | -------------------------------------------------------------------------------------------------------------- |
| `GET /api/me/external/:id/essay-pages/:n` | 85   | **936 KB**     | Varaq rasmi asl hajmida. Telefonda sinov natijasini ochish 1–3 MB. **T-01**                                    |
| `GET /api/essays/:id/pages/:n`            | 6    | 356 KB         | Shu muammo                                                                                                     |
| `GET /api/admin/external-tests/:id`       | 21   | 240 KB         | Butun sinov bitta javobda                                                                                      |
| `GET /api/admin/roster`                   | 10   | 204 KB         | Hamma o'quvchi                                                                                                 |
| `GET /api/admin/users`                    | 31   | 98 KB          |                                                                                                                |
| `GET /api/admin/students/new`             | 119  | 36 KB          | Panel har sahifada qayta so'raydi (`dashboard` 236, `parent-links` 119, `duplicates` 62 bilan birga). **T-02** |

- Birinchi yuklanish: ilova 370 KB JS (tarmoqda 124 KB, zstd), panel 406 KB (137 KB). Kesh sarlavhalari to'g'ri, HTTP/3 yoqilgan. Bu yerda muammo yo'q.
- Mijozlar: Windows 60%, Telegram Android 33%, iPhone 7%. Xodimlar asosan kompyuterda ishlaydi: **panelning 1440 ko'rinishi ikkinchi darajali emas.**
- Baza: eng og'ir so'rov o'rtacha 71 ms, 14 734 marta. Matni `claude_ro` ga ko'rinmaydi. Har so'rovda foydalanuvchi bazadan tekshiriladi (to'g'ri qaror), lekin 71 ms boshqa narsa: aniqlash kerak. **T-02**

### Xavfsizlik (kod va prod sarlavhalari)

Yaxshi: ruxsat serverda va har so'rovda bazadan tekshiriladi (bloklangan odamning tokeni darhol o'ladi); bot bilan API o'rtasidagi yo'llar tashqaridan yopiq (`/api/internal/` nginx'da 404, ichkarida kalit); HSTS, `nosniff`, `Referrer-Policy` bor; yuklash havolalari imzolangan va logga tushmaydi; eksport va zaxira yuklash jurnalda.

| Topilma                                                                                                                                                                                                                      | Xavf   | Reja |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------ | ---- |
| Kirish so'rovi **IP bo'yicha** daqiqasiga 30 ta. Bitta Wi-Fi yoki mobil operator NAT'i ortidagi 43–70 kishilik guruh darsda ilovani birga ochsa, bir qismi 429 oladi. Staging'da 11 ta sahifa ochishda shu chegaraga urildim | Yuqori | X-01 |
| Ustoz (ega) huquqi **Telegram username** bo'yicha beriladi (`OWNER_USERNAMES`). Username o'zgartirilsa yoki bo'shatilsa, uni olgan odam ega bo'ladi                                                                          | Yuqori | X-02 |
| Repo public, CI'da sir qidirish (gitleaks) yo'q                                                                                                                                                                              | O'rta  | X-03 |
| `Content-Security-Policy`: panelda faqat `frame-ancestors`, ilovada umuman yo'q                                                                                                                                              | O'rta  | X-04 |
| `pnpm audit`: 1 ta o'rta (`semver`, bilvosita). Prisma 5.22 (eski asosiy versiya)                                                                                                                                            | Past   | X-05 |
| Zaxirani tiklash sinovi (`restore.sh --test`) qo'lda; oxirgi marta qachon o'tkazilgani yozilmagan                                                                                                                            | O'rta  | T-05 |
| Ikki xodim bir vaqtda bitta yozma ishni baholasa, band qilish yo'q: oxirgi saqlagan ustun keladi (kodda qulf topilmadi, amalda sinalmagan)                                                                                   | O'rta  | F-06 |
| Bot xabarlarida tinch soat yo'q: 23:00 da saqlangan davomat ota-onaga o'sha zahoti boradi                                                                                                                                    | Past   | F-09 |

Tekshirilmagan: Telegram `initData` muddati (auth_date) chegarasi, fayl yuklashda rasm o'lchami bombasi, har bir `me/*` yo'lida begona `id` bilan so'rov (IDOR). Bular X-06 da to'liq ko'rib chiqiladi.

## 3. Staging'dagi ekranlar

Skrinshotlar: [hozirgi panel, telefon](skrinshot/hozir-panel-390.jpg), [hozirgi panel, kompyuter](skrinshot/hozir-panel-1440.jpg), [`redesign` dagi ilova](skrinshot/redesign-ilova-390.jpg). 17 panel sahifasi 390 va 1440 da, 13 ilova sahifasi 390 da ochildi. Brauzer: Chromium. **WebKit (iPhone) bu serverda o'rnatilmagan, tekshirilmadi.**

O'lchangani:

- Hech bir sahifada gorizontal siljish yo'q (390 da ham).
- Panel, telefon: bosiladigan joylarning ko'pi 40 px dan kichik. Davomat: 100 tadan 62 tasi, To'lovlar: 74 tadan 27, O'quvchilar: 53 tadan 24.
- Davomat sahifasi 10 o'quvchi bilan 2 238 px. Har o'quvchi 160 px: 67 kishilik guruh taxminan 11 000 px (13 ekran).
- Statistika telefonda 2 769 px.
- Sana maydoni brauzer tiliga qarab `12/18/2026` ko'rinishida chiqadi (**B-05**).
- Mavjud bo'lmagan o'quvchi manzili: bo'sh sahifada bitta qizil qator "O'quvchi topilmadi", orqaga yo'l yo'q (**B-06**).
- Sahifa ochilishi staging'da 1,2–1,9 soniya (tarmoq tinchiguncha).

Ko'z bilan:

- Panel `redesign` da ham eski: tizim shrifti, nomlar "Esselar", "Offline testlar", "Korzinka", "Hisob-kitob". Ilova esa yangi shriftda (Onest, Brygada). **Ikki ilova hozir ikki xil ko'rinadi**: redesign yarmida to'xtagan.
- Ilova (`redesign`): "Bugun" va kirish ekranlari yangi. Esse, Natijalar, Profil, Darslar, To'lov, Ustozga yozish: eski tuzilish. "To'lov va obuna" sahifasi guruhsiz o'quvchiga "Obuna uchun ustozning yordamchisiga murojaat qiling" deydi: boshi berk.
- Panel "Bugun": "Kutayotgan ishlar" va "Yordamchi tavsiyasi" bor (yaxshi asos), lekin ostida "Nashr qilingan dars 3, Test 3, Savol 7" ko'rsatkichlari turibdi.
- Telegram'dan tashqarida ochilsa: "Ilovani Telegram ichida oching" matni chiqadi, tugmasiz.
