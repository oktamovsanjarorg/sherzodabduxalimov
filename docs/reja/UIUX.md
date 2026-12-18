# UI/UX: to'liq qamrov

> Asos: [redesign/DESIGN.md](../redesign/DESIGN.md) (g'oya, rang, shrift, matn), [redesign/FLOWS.md](../redesign/FLOWS.md) (oqimlar), [redesign/mockups](../redesign/mockups/index.html) (43 maket). Ular qayta yozilmagan.
> Bu hujjat uch narsani qo'shadi: (1) har rol va ekran bo'yicha to'liq jadval: maketi bormi, kodi tayyormi; (2) dizayn tizimida yetishmagan qoidalar; (3) yetishmagan ekranlar uchun [13 ta yangi maket](mockups/index.html) va oqimlar.

## 1. Ekranlar jadvali

Ustunlar: **390** va **1440** maket fayli (`r/` = `docs/redesign/mockups/`, `j/` = `docs/reja/mockups/`); **Kod**: tayyor (`redesign` branch'ida), eski (ishlaydi, eski ko'rinishda), yo'q.

### O'quvchi (Mini App)

| Ekran                                | 390            | 1440 (keng oyna)    | Kod              | Bo'lak |
| ------------------------------------ | -------------- | ------------------- | ---------------- | ------ |
| Kirish: raqam, "Bu sizmisiz?", ism   | r/ilova-01     | kerak emas          | tayyor           | R-04   |
| Bugun (3 holat)                      | r/ilova-02     | **j/ilova-18**      | tayyor (390)     | R-04   |
| Esse: ro'yxat                        | r/ilova-03     | j/ilova-18 qoidasi  | eski             | R-05a  |
| Esse yuborish, 3 qadam               | r/ilova-04     | kerak emas (kamera) | eski             | R-05b  |
| Esse: kutish, xato, to'lov           | r/ilova-05     |                     | eski             | R-05c  |
| Esse natijasi: AI va ustoz           | r/ilova-06     |                     | eski             | R-05d  |
| Natijalar, sinov natijasi            | r/ilova-07, 08 |                     | eski             | R-06a  |
| Davomatim                            | r/ilova-09     |                     | eski             | R-06b  |
| Darslar, test ishlash                | r/ilova-10     |                     | eski             | R-06e  |
| To'lov                               | r/ilova-11     |                     | eski             | R-06c  |
| Profil, ota-onani ulash              | r/ilova-12     |                     | eski             | R-06d  |
| Ustozga yozish                       | r/ilova-13     |                     | eski             | R-06d  |
| Yuklanish, xato, bo'sh, tungi        | r/ilova-16     |                     | tayyor (`/_kit`) | R-01   |
| **Telegram'dan tashqarida**          | **j/ilova-17** |                     | eski (tugmasiz)  | R-06f  |
| **Bloklangan**                       | **j/ilova-17** |                     | eski             | R-06f  |
| **Internet yo'q, eskirgan ma'lumot** | **j/ilova-17** |                     | qisman (#124)    | R-06f  |
| **Yangi versiya chiqdi**             | **j/ilova-17** |                     | o'zi yangilanadi | T-07   |
| **Juda ko'p so'rov (429)**           | **j/ilova-17** |                     | yo'q             | X-01   |
| **Bepul esse tugagan, guruhsiz**     | **j/ilova-17** |                     | yo'q             | F-01   |

### Ota-ona (Mini App)

| Ekran                                       | 390               | Kod    | Bo'lak |
| ------------------------------------------- | ----------------- | ------ | ------ |
| Farzandim (keldi, kelmadi, tasdiq kutmoqda) | r/ilova-14        | tayyor | R-07a  |
| Ikki farzand, profil                        | r/ilova-15        | tayyor | R-07b  |
| Farzand essesi, sinovi, davomati, to'lovi   | r/ilova-14 ichida | tayyor | R-07a  |
| Ustozga yozish                              | r/ilova-13        | eski   | R-06d  |

### Ustoz va yordamchi (panel)

| Ekran                                  | 390                           | 1440                       | Kod                  | Bo'lak      |
| -------------------------------------- | ----------------------------- | -------------------------- | -------------------- | ----------- |
| Bugun                                  | r/panel-01                    | r/panel-02                 | yarmida (r08a)       | R-08        |
| Menyu "Yana", yon menyu                | r/panel-18                    | r/panel-02                 | yarmida              | R-08        |
| Davomat: kunlik                        | r/panel-03                    | r/panel-04                 | eski                 | R-09a, b    |
| Davomat: oylik jadval                  | r/panel-03                    | r/panel-04                 | eski                 | R-09c       |
| Baholash: navbat                       | r/panel-05                    | **j/panel-19**             | eski (6 tab)         | R-10a       |
| Baholash: yagona ekran                 | r/panel-06                    | r/panel-07                 | eski (4 ekran)       | R-10b, c    |
| Guruh essesi: ketma-ket kamera         | r/panel-05                    | j/panel-19 (fayl tashlash) | eski                 | R-10d       |
| Sinov: ro'yxat va 4 qadam              | r/panel-08                    | **j/panel-20**             | eski                 | R-11a       |
| Sinov: ismlarni bog'lash               | r/panel-08                    | **j/panel-20**             | eski                 | R-11b       |
| Sinov: tahlil                          | r/panel-08                    | r/panel-09                 | eski                 | R-11c       |
| To'lovlar                              | r/panel-10                    | r/panel-11                 | eski (5 tab)         | R-12        |
| O'quvchilar: ro'yxat, "Ko'rib chiqish" | r/panel-12                    | r/panel-14                 | eski                 | R-13a, c    |
| O'quvchi kartasi                       | r/panel-13                    | **j/panel-21**             | eski (7 tab)         | R-13b       |
| **O'quvchi qo'shish, ro'yxat bilan**   | **j/panel-24**                | **j/panel-24**             | eski                 | R-13e       |
| Xabarlar                               | r/panel-15                    | **j/panel-22**             | eski                 | R-13d       |
| E'lon yozish                           | r/panel-15                    | **j/panel-22**             | eski                 | R-13d       |
| Statistika                             | **j/panel-27**                | r/panel-16                 | eski                 | R-14c       |
| Hisob-kitob, AI hisobi                 | **j/panel-27**                | r/panel-16                 | eski                 | R-14c       |
| Darslar, testlar, savollar             | **j/panel-25**                | r/panel-17                 | eski                 | R-14d       |
| **Savol tahriri**                      | bir ustunda                   | **j/panel-25**             | eski                 | R-14d       |
| **Sozlamalar (karta, narx, AI, bot)**  | **j/panel-23**                | **j/panel-23**             | eski, 3 sahifada     | R-14f       |
| **Guruhlar: jadval va narx**           | j/panel-23                    | **j/panel-23**             | eski (oyna)          | R-14f, F-05 |
| Xodimlar va ruxsatlar                  | r/panel-18                    | **j/panel-26**             | eski                 | R-14e       |
| **Jurnal**                             | ro'yxat                       | **j/panel-26**             | **yo'q**             | F-07        |
| **O'chirilganlar**                     | **j/panel-26**                | j/panel-26 (karta)         | eski ("Korzinka")    | R-14g       |
| **Zaxira, eksport**                    | j/panel-26                    | **j/panel-26**             | eski                 | R-14g       |
| Kirish                                 | r/panel-18                    | **j/panel-26**             | eski                 | R-08        |
| "Yordamchi tavsiyasi" (advisor)        | Bugun ichida                  | Bugun ichida               | eski, alohida sahifa | R-08        |
| "Ota-onalar" sahifasi                  | "Ko'rib chiqish"ga qo'shiladi |                            | eski                 | R-13a       |

### Bot va sayt

| Ekran                                                | Maket         | Kod              | Bo'lak |
| ---------------------------------------------------- | ------------- | ---------------- | ------ |
| Bot xabarlari: davomat, natija, to'lov               | r/bot-01      | eski             | R-14a  |
| **Bot: /start, ro'yxatda topildi, ota-ona havolasi** | **j/bot-02**  | eski             | R-14a  |
| **Bot: xodimning tezkor ishi**                       | **j/bot-02**  | eski, xato bilan | B-02   |
| Sayt, telefon                                        | r/sayt-01     | eski             | R-14b  |
| **Sayt, kompyuter**                                  | **j/sayt-02** | eski             | R-14b  |

**Xulosa:** 57 ekran va holatdan 6 tasi kodda to'liq tayyor (R-01, R-04, R-07). Maket endi hammasida bor. Mavjud kompyuter maketlari 1280 px kenglikda chizilgan, yangilari 1440: joylashuv bir xil (yon menyu 236 px, qolgani cho'ziladi), farq faqat bo'sh joyda.

## 2. Dizayn tizimiga qo'shimchalar

DESIGN.md dagi qoidalar o'zgarmaydi. Quyidagilar unda yo'q edi va yangi maketlarda ishlatildi ([mockups/reja.css](mockups/reja.css)); kodga R-01e bo'lagi bilan `packages/ui` ga kiradi.

### Kenglik va joylashuv

| Kenglik            | Ilova                                                             | Panel                                                            |
| ------------------ | ----------------------------------------------------------------- | ---------------------------------------------------------------- |
| 360–599            | Bitta ustun, pastki menyu                                         | Bitta ustun, pastki 5 tab, "Yana" ☰ da                          |
| 600–1023           | Bitta ustun, kontent 560 px dan kengaymaydi                       | Shu, kartalar 2 ustun                                            |
| 1024 va undan keng | Menyu chapda, kontent 720 px gacha, kartalar 2 ustun (j/ilova-18) | Yon menyu 236 px, asosiy qism 2–3 ustun yoki ro'yxat va tafsilot |

- Kompyuterda **ro'yxat va tafsilot yonma-yon** (Xabarlar, Sozlamalar → Guruhlar, Baholash): telefonda ular ikki alohida ekran. Bitta komponent, ikki joylashuv.
- Kompyuterda sahifa ichidagi bo'limlar: tagi chiziqli `Tabs`. Telefonda: `Segment`. Bir sahifada ikkalasi birga ishlatilmaydi.
- Jadval faqat kompyuterda. Telefonda xuddi shu ma'lumot ro'yxat qatori bo'ladi; jadval gorizontal surilmaydi.

### Yangi komponentlar

| Komponent  | Nima uchun                                                 | Qoida                                                                                        |
| ---------- | ---------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| `Tabs`     | Kompyuterda sahifa bo'limlari                              | Ko'pi bilan 5 ta; nomi ot ("Xodimlar"), fe'l emas                                            |
| `Pane`     | Yonma-yon ustun (ro'yxat, tafsilot, kontekst)              | Har ustun o'zi suriladi, sahifa emas                                                         |
| `Stat`     | Raqamli ko'rsatkich                                        | Raqam serifda, ostida nimaga nisbatan ("o'tgan oy 88%"). Bezak, belgi, rangli fon yo'q       |
| `Flow`     | Sinovning 4 qadami                                         | Bajarilgan: yashil chiziq; joriy: to'q ramka; kutayotgan: kulrang. Har birida nechta qolgani |
| `Switch`   | Yoqish-o'chirish                                           | Darhol saqlanadi, yonida natijasi yozilgan gap                                               |
| `Check`    | Ruxsatlar jadvali, ro'yxat bilan kiritish                  |                                                                                              |
| `Kbd`      | Kompyuterda tezkor tugma                                   | Faqat amal yonida ko'rinadi; telefonda yashirin                                              |
| `Blocker`  | To'siq holati: bloklangan, Telegram'dan tashqarida, kutish | Markazda: belgi, sarlavha, bitta gap, bitta amal. Har doim chiqish yo'li bor                 |
| `StaleBar` | Internet yo'q, eskirgan ma'lumot                           | Tepada, qachongi ma'lumot ekanini aytadi; yuborish tugmalari xira, sababi yozilgan           |
| `Lock`     | Boshqa xodim ochgan ish                                    | Sariq belgi: kim ochgan. 10 daqiqadan keyin o'zi bo'shaydi                                   |

### Klaviatura (panel, kompyuter)

Xodimlar asosan kompyuterda ishlaydi (so'rovlarning 60% i Windows'dan). Eng ko'p takrorlanadigan uch ishda sichqonchasiz ishlash mumkin bo'lishi kerak:

| Joy               | Tugma                                                                                                                    |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------ |
| Baholash ekrani   | `0` `1` `2` joriy bandga ball (yarimlik: `Shift`), `Tab` keyingi band, `Ctrl+Enter` saqlash va keyingisi, `Esc` navbatga |
| Davomat           | `↑` `↓` o'quvchi, `Probel` keldi yoki kelmadi, `1`–`5` baho, `Ctrl+Enter` saqlash                                        |
| Ismlarni bog'lash | `1` `2` `3` taklifni tanlash, `S` o'tkazib yuborish                                                                      |
| Hamma joyda       | `/` qidiruv, `G` keyin `D` Davomat, `G` `B` Baholash (ixtiyoriy, S-12)                                                   |

### Kirish qulayligi (a11y)

- Bosiladigan joy kamida 44 px (DESIGN.md). Hozirgi panelda telefonda bosiladigan joylarning 30–60% i kichik (AUDIT, 3-bo'lim): har panel bo'lagining qabul mezoniga "40 px dan kichik bosiladigan joy 0 ta" qo'shiladi, `/_kit` testi buni o'lchaydi.
- Kontrast: matn 4,5:1, katta raqam 3:1. `--pencil` (#77837c) oq fonda 3,9:1: faqat 18 px dan katta ball va ramka uchun, kichik matnda `--ink2`.
- Holat rangdan tashqari shakl yoki so'z bilan (DESIGN.md). Yangi: xato maydon ostida doim matn, faqat qizil ramka emas.
- Har ekranda klaviatura fokusi ko'rinadi (2 px `--brand` halqa); oyna (`Sheet`) ochilganda fokus ichida qoladi, `Esc` yopadi.
- Shrift o'lchami Telegram sozlamasiga ergashadi: joylashuv 120% da buzilmasligi `/_kit` da tekshiriladi.
- Animatsiya: faqat oyna chiqishi va saqlash tasdig'i, 200 ms gacha; `prefers-reduced-motion` da yo'q.

### Sana, vaqt, son

Bitta `format` moduli (`packages/shared`), hamma joyda shu:

| Narsa        | Ko'rinish                                                             |
| ------------ | --------------------------------------------------------------------- |
| Bugun, kecha | "Bugun 14:02", "Kecha 18:20"                                          |
| Shu yil      | "16-dekabr", hafta kuni kerak bo'lsa "Chorshanba, 16-dekabr"          |
| Boshqa yil   | "16-dekabr, 2025"                                                     |
| Sana maydoni | O'zimizning tanlagich (hozir brauzerniki: `12/18/2026` chiqadi, B-05) |
| Pul          | "350 000 so'm" (uzilmas bo'shliq bilan), tiyinsiz                     |
| Ball         | O'nlik vergul bilan: "17,5", "68,4"                                   |
| Telefon      | "+998 90 123 45 67"; ro'yxatda oxirgi 4 raqam yetarli bo'lsa "…45 67" |

### Matn: qo'shimcha qoidalar

- Xato xabari uch qismdan: nima bo'ldi, nega, endi nima qilish kerak. "Xatolik yuz berdi" yozilmaydi.
- Tasdiq so'raladigan amal: tugmada oqibati ("7 ta varaqni o'chirish"), "Ha" va "Yo'q" emas.
- Jurnal va bildirishnoma gap bilan: "Nodira Dilnoza Yusupovadan 350 000 so'm qabul qildi", `offline.paid` emas.
- Bo'sh holat matni rolga qarab: yordamchiga ruxsati yo'q narsa taklif qilinmaydi.

## 3. Oqimlar: FLOWS.md da yo'q bo'lganlari

### Xodim: birinchi kun

```mermaid
flowchart LR
  I[Ustoz: Xodim taklif qilish] --> L[Bot: bir martalik havola, 2 kun] --> O[Xodim ochadi]
  O --> P[Panel: faqat ruxsat berilgan bo'limlar]
  P --> T["Bugun: «Sizga 31 ta yozma ish»"]
```

Yordamchi kirganda "Bugun" faqat o'ziga tegishli ishni ko'rsatadi: baholash ruxsati bor xodimga navbat, to'lov ruxsati yo'q xodimga summa hech qayerda yo'q (j/panel-26).

### Ikki xodim, bitta ish

```mermaid
flowchart LR
  A[Nodira varaqni ochdi] --> B[10 daqiqaga band]
  B --> C{Jamshid ham ochmoqchi}
  C --> D["«Nodira ochgan», keyingisiga o'tadi"]
  B --> E[Saqladi yoki 10 daqiqa o'tdi] --> F[Bo'shadi]
```

Shu qoida botdagi tugmalarga ham: ikkinchi bosgan odam xato emas, "Nodira allaqachon qo'shdi" javobini oladi (j/bot-02, B-02).

### Yangi o'quvchi: bepul essedan keyin

```mermaid
flowchart LR
  T[Bepul esse natijasi: AI taxmini] --> Q{Keyin nima?}
  Q --> U["Ustoz tekshirsin: 25 000 so'm, chek"]
  Q --> G["Guruhga yozilmoqchiman → Ustozga yozish"]
  G --> X[Xodim: «Ko'rib chiqish» navbatida, «guruh so'ragan» belgisi bilan]
```

Hozir 206 ta bepul esse ishlatilgan, 2 ta to'lov bor. Natija sahifasi va "Esse" tabi shu ikki yo'lni ko'rsatadi (j/ilova-17, oxirgi holat). Narx va "guruhga yozilish" matni ustoz qarori (S-5).

### Uzilish holatlari

| Holat                   | Hozir                       | Yangi (j/ilova-17)                                                 |
| ----------------------- | --------------------------- | ------------------------------------------------------------------ |
| Telegram'dan tashqarida | Matn, tugmasiz              | Botni ochadigan tugma                                              |
| Bloklangan              | Xato matni                  | Sabab va "Ustozga yozish"                                          |
| Internet yo'q           | Keshdagi ma'lumot, belgisiz | "Bugun 08:14 dagi ma'lumot", yuborish tugmalari xira               |
| Yangi versiya           | Sahifa o'zi yangilanadi     | Qoralama saqlanadi, keyin yangilash so'raladi                      |
| 429 yoki 5xx            | Xato                        | "Biroz kuting", o'zi qayta urinadi                                 |
| AI ishlamayapti         | "AI_FAILED" holati          | r/ilova-05: sabab va "Qayta suratga olish" yoki "Ustozga yuborish" |

### Sozlash va tizim

Hozir sozlamalar 5 joyda: "Tariflar va karta", "Hisob-kitob → AI hisoblari", "Xodimlar", "Zaxira", guruhlar esa O'quvchilar ichidagi oynada. Yangi: bitta "Sozlamalar", 4 bo'lim (Asosiy, Guruhlar, Xodimlar, Zaxira va jurnal). Yordamchiga "Sozlamalar" umuman ko'rinmaydi.

## 4. Maketlarni ko'rish

```bash
# repo ildizidan
npx serve docs            # keyin http://localhost:3000/reja/mockups/ va /redesign/mockups/
```

Yangi maketlar `docs/redesign/mockups/ds.css` dan foydalanadi: o'sha papka joyidan ko'chirilmasin. Ismlar, summalar va telefonlar o'ylab topilgan.
