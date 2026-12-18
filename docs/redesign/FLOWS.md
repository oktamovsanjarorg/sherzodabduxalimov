# Oqimlar: hozir, muammo, yangi

> Ekran nomlari [mockups/](mockups/index.html) dagi fayllarga mos. Sonlar: [ARCHITECTURE.md](ARCHITECTURE.md), 3-bo'lim.

## 1. O'quvchi

### Ro'yxatdan o'tish

```mermaid
flowchart LR
  B["Bot /start yoki shaxsiy havola"] --> R[Raqamni ulashish]
  R --> M{Ustoz ro'yxatida bormi?}
  M -- ha --> W["Bu sizmisiz?"] --> H[Bugun]
  M -- yo'q --> N[Ism-familiya] --> H
  H --> E[Bitta bepul esse]
  H --> O[Ota-onani ulash] --> Q[Ustoz tasdig'i] --> F[To'liq kirish]
```

| Hozir                                                                                    | Yangi (`ilova-01`, `ilova-02`)                                            |
| ---------------------------------------------------------------------------------------- | ------------------------------------------------------------------------- |
| Ism botda ham, ilovada ham so'raladi (`StudentNamePage` va botdagi ism-familiya)         | Ro'yxatda topilsa, faqat "Bu sizmisiz?"; topilmasa ilovada bir marta      |
| Cheklangan rejimda 3 qadam bir xil og'irlikda, asosiy tugma esa bo'sh darsga olib boradi | Tepada bitta ish: bepul esse. Qadamlar ostida, bajarilgani pastga tushadi |
| Bepul essedan keyin hech narsa taklif qilinmaydi (173 online o'quvchi, 1 to'lov)         | "Guruhga yozilmoqchimisiz?" va natijada "Ustozga yuborish" tugmasi        |
| Ota-ona havolasi Profil → Ota-onam ichida, nusxalab yuboriladi                           | Bitta tugma: "Telegram'da yuborish" (ulashish oynasi)                     |

### Har kungi

```mermaid
flowchart LR
  H[Bugun] --> ES[Esse yuborish] --> K[AI tekshirmoqda] --> RA[AI taxmini]
  RA --> U[Ustozga yuborish]
  H --> NR[Yangi natija: ustoz bahosi yoki sinov] --> RU[Natija]
  H --> D[Oxirgi dars: keldi, baho, izoh]
  H --> T[To'lov muddati, faqat yaqinlashsa]
```

| Muammo                                                                           | Yangi (`ilova-02`, `ilova-03`, `ilova-07`)                                        |
| -------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| Bosh sahifa: "Birinchi darsni ochish", 4 tugmadan 3 tasi bo'sh, `0 dars, 0 test` | "Bugun": bitta asosiy ish (esse yoki yangi natija), oxirgi dars, oxirgi natijalar |
| Esse pastki menyuda yo'q, bosh sahifada 4-tugma                                  | "Esse" alohida tab; ro'yxatda har essening 12 bandi ko'rinadi                     |
| Sinov natijasi Profil → Statistika ichida; davomat Profil → Davomatim            | "Natijalar" tabi: Testlar va Davomat; yangisi "Bugun"da ham chiqadi               |
| "Darslar" tabi bo'sh                                                             | Tab faqat nashr qilingan dars bo'lsa chiqadi (`ilova-10`)                         |
| O'sish ko'rinmaydi: har natija alohida sahifa                                    | Umumiy ball chizig'i va sertifikat chegarasi (46); eng zaif bo'lim va band        |

### Esse

```mermaid
flowchart LR
  M[1. Mavzu] --> V[2. Varaqlar: kamera] --> W{3. Kim tekshirsin?}
  W -- "AI, bepul" --> AI[1 daqiqa] --> N[Natija: qalamda]
  W -- "Ustoz, pullik" --> P[Chek] --> UZ[1–2 kun] --> NS[Natija: siyohda]
  N --> UZ2[Ustozga yuborish]
```

| Muammo                                                                          | Yangi (`ilova-04..06`)                                                             |
| ------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| Birinchi savol "Kim tekshirsin?": 99% AI tanlaydi (547 tadan 5 tasi ustozga)    | Avval mavzu va varaq; tanlov oxirida, AI oldindan belgilangan                      |
| Bitta uzun sahifa: tanlov, talablar, mavzu, rasm, matn                          | Uch qadam, har birida bitta ish; kamera birinchi (86% rasm yuboradi)               |
| Guruhda berilgan mavzuni qayta terish kerak                                     | "Ustoz bergan mavzular" ro'yxatidan bir bosishda                                   |
| AI bahosi va ustoz bahosi bir xil yashil doirada                                | AI: kulrang, uzuq chiziq, "AI taxmini". Ustoz: to'q yashil blok, ism va vaqt bilan |
| 12 band uzun ro'yxat: qaysi biri zaifligini topish uchun hammasini o'qish kerak | Tepada mezon chizig'i: 12 ustun, zaif band qizil. Ro'yxat ostida                   |
| Varaqdagi xato belgilari sahifa oxirida                                         | Alohida ekran: varaq, ustida belgilar, ostida "xato → to'g'risi"                   |
| "Rasmda esse topilmadi" xatosida nima qilish noaniq                             | Qanday olish kerakligi rasm yonida, bitta tugma: "Qayta suratga olish"             |

### To'lov

| Muammo                                                                      | Yangi (`ilova-11`)                                                     |
| --------------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| "To'lov va obuna": guruh o'quvchisiga ham tarif va obuna so'zlari ko'rinadi | Guruh o'quvchisi: "4-yanvargacha to'langan" va tarix. Tarif so'zi yo'q |
| Kechikkanini faqat bot xabaridan biladi                                     | "Bugun"da muddatga 3 kun qolganda ogohlantirish; kechiksa qizil        |
| Chek faqat online obuna uchun yuboriladi                                    | Guruh o'quvchisi ham chek yubora oladi (R-03, qaror 5)                 |

## 2. Ota-ona

```mermaid
flowchart LR
  L[Farzand yuborgan havola] --> C["Farzandingizni kuzatasizmi?"] --> R[Raqam] --> W[Ustoz tasdig'i] --> F[Farzandim]
  BOT[Bot xabari: keldi, baho] --> F
  F --> E[Esse: ustoz bahosi va izohi]
  F --> T[Sinov natijasi]
  F --> P[To'lov]
  F --> U[Ustozga yozish]
```

Ota-ona uchta narsani bilmoqchi: bugun bordimi, qanday o'qiyapti, to'lov qachon.

| Muammo                                                   | Yangi (`ilova-14`, `ilova-15`)                                                 |
| -------------------------------------------------------- | ------------------------------------------------------------------------------ |
| Tepada ism kartasi, keyin 4 ta kichik raqam, keyin 4 tab | Tepada bitta gap: "Darsga keldi, baho 5" yoki "Darsga kelmadi"                 |
| Kelmagan kuni ham ko'rinish bir xil                      | Qizil blok va shu yerda "Ustozga yozish"                                       |
| Ustoz izohi tab ichida, esse ochilgandagina              | Oxirgi esse: ball, 12 band va ustoz so'zi birinchi ekranda                     |
| AI taxmini ota-onaga ham "ball" bo'lib ko'rinadi         | AI taxmini faqat matnda, "ustoz hali baholamagan" deb                          |
| Tasdiq kutilayotganda bitta qator matn                   | Nima bo'lishi, qachon va tasdiqdan keyin nima ko'rinishi                       |
| 165 guruh o'quvchisida ota-ona ulanmagan                 | Davomat saqlanganda ustozga "28 tasida ota-ona yo'q" ko'rsatiladi (`panel-03`) |

## 3. Ustoz va yordamchi

### Dars kuni

```mermaid
flowchart LR
  B[Bugun: keyingi dars] --> D[Davomat: faqat kelmaganlar] --> S[Saqlash va ota-onaga yuborish]
  S --> E[Kelmaganlar: qo'ng'iroq]
  S --> G[Guruh essesi: varaqlarni suratga olish]
  S --> N[To'lov oldi]
```

| Muammo                                                                            | Yangi (`panel-01..04`)                                                     |
| --------------------------------------------------------------------------------- | -------------------------------------------------------------------------- |
| Har o'quvchida 4 holat, baho va izoh maydoni: 67 kishilik guruhda juda uzun       | Hamma "keldi" deb turadi; faqat kelmaganlar belgilanadi. Baho bir bosishda |
| "Kechikdi" va "Sababli" prod'da 0 marta ishlatilgan                               | Ikki holat; sabab va "kechikdi" izohda                                     |
| "Saqlash" va "Ota-onalarga yuborish" ikki alohida tugma: 92 saqlashga 63 yuborish | Bitta tugma: "Saqlash va 39 ota-onaga yuborish" (faqat saqlash ham mumkin) |
| Saqlangandan keyin hech narsa taklif qilinmaydi                                   | Kelmaganlar qo'ng'iroq tugmasi bilan, shu darsda guruh essesi va to'lov    |
| Bosh sahifada dars, test va savol soni                                            | Keyingi dars, kutayotgan ishlar (son bilan), bugungi darslar               |

### Baholash

```mermaid
flowchart LR
  Q[Navbat: sinov, guruh essesi, ustozga yuborilgan] --> V[Varaq: belgilar]
  V --> M[Mezon: 12 band, AI taklifi qalamda]
  M --> S["Saqlash va keyingisi"] --> V
  M --> O[Ovozli izoh]
  GE[Guruh essesi] --> CAM[Varaqlarni ketma-ket suratga olish] --> Q
  Q --> PUB[E'lon qilish]
```

Eng ko'p bajariladigan ish: 30 kunda 576 ta sinov essesi va 65 ta boshqa esse, 6 kishi.

| Muammo                                                                                 | Yangi (`panel-05..07`)                                                                      |
| -------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| "Esselar"da 6 tab; sinov essesi 2-tabda, uning ichida test tanlanadi                   | Bitta navbat: nimadan nechta qoldi. "Navbatdan boshlash" eng eskisini ochadi                |
| To'rt xil baholash ekrani                                                              | Bitta ekran: Varaq, Mezon, AI o'qigan matn. Kompyuterda varaq va mezon yonma-yon            |
| Saqlagach ro'yxatga qaytadi, keyingisini qidirish kerak                                | "Saqlash va keyingisi": 182 / 212 sanog'i bilan                                             |
| AI taxmini maydonlarni to'ldirib qo'yadi: qaysi band AI niki, qaysi ustozniki noma'lum | AI taklifi uzuq ramkada; ustoz bosgani to'la rangda. Farq oxirida ham saqlanadi             |
| Sinov essesida AI ishlatilmagan (558 tadan 0), har ball qo'lda                         | Varaq yuklanganda AI o'zi o'qiydi; ustoz faqat rozi bo'lmagan bandni o'zgartiradi (qaror 4) |
| Guruh essesida har o'quvchi uchun: qatorni top, kamera, saqla                          | Kamera ochiq turadi: ism tepada, "Keyingi: ..." ko'rinadi                                   |

### Sinov (qog'ozda)

```mermaid
flowchart LR
  F[1. Fayl: skaner eksporti] --> I[2. Ismlar: topilmaganini bog'lash] --> Y[3. Yozma ish: navbat] --> E["4. E'lon qilish"]
  E --> R[Tahlil: daraja, bo'lim, savol, band]
  E --> X[O'quvchi va ota-onaga xabar]
```

| Muammo                                                                     | Yangi (`panel-08`, `panel-09`)                                                  |
| -------------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| Fayl "Offline testlar"da, esse "Esselar"da, e'lon yana "Offline testlar"da | Sinov sahifasida 4 qadam, har birida nechta qolgani                             |
| Topilmagan ismlar natijalar jadvali ichida, qator-qator                    | Birma-bir: varaqdagi yozuv va o'xshash o'quvchilar                              |
| E'lon tugmasi doim bosiladi: esse tugamagan bo'lsa ham                     | Tugmada sabab yozilgan: "avval 31 ta esse". Baribir e'lon qilish ham mumkin     |
| Tahlil bitta uzun sahifa; yozma ish bandlari tahlilda yo'q                 | 4 bo'lim: Umumiy, O'quvchilar, Savollar, Yozma ish. Guruh qaysi bandda zaifligi |
| "Offline", "mock", "external" so'zlari                                     | Hamma joyda "sinov"                                                             |

### Pul

| Muammo                                                                        | Yangi (`panel-10`, `panel-11`)                                           |
| ----------------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| 5 tab: Offline guruhlar, Cheklar, Online obunalar, Tasdiqlangan, Rad etilgan  | Bitta ro'yxat, filtr: Kechikkan, Shu hafta, To'lagan. Chek bo'lsa tepada |
| "To'lovni belgilash" oynasida 6 ta maydon                                     | Summa va davr tayyor; tugmada aniq summa yozilgan                        |
| Qarzdor bilan ishlash tarixi (va'da, qo'ng'iroq) bazada bor, faqat bot yozadi | O'quvchi qatorida: oxirgi ish va "Yozuv qo'shish"                        |
| Online obuna bo'limi bo'sh (0 obuna)                                          | Yashirin; birinchi obuna paydo bo'lganda filtr bo'lib chiqadi            |

### Odamlar va aloqa

| Muammo                                                                        | Yangi (`panel-12..15`)                                                        |
| ----------------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| Yangi o'quvchi va ota-ona so'rovi ikki sahifada; 105 kishi ko'rib chiqilmagan | Bitta "Ko'rib chiqish" navbati, har kartada tayyor amallar                    |
| Ro'yxatda har qatorda 3–5 belgi                                               | Belgi faqat muammo bo'lsa. Kompyuterda: sinov, 12 band va davomat bir qatorda |
| O'quvchi kartasida 7 tab                                                      | 4 ta: Umumiy, Natijalar, To'lov, Sozlash. Xavfli amallar "Sozlash"da          |
| Suhbatda kim yozayotgani (kimning ota-onasi) ko'rinmaydi                      | Tepada: kim, kimning ota-onasi, qaysi guruh                                   |
| 269 ta xabar yetmagan, buni faqat filtr ko'rsatadi                            | "Yetkazilmagan" soni Xabarlar tepasida                                        |
| Yordamchi ruxsati 12 ta texnik bayroq                                         | 5 ta ish bo'yicha guruh (`panel-18`); ichida eski bayroqlar o'zgarmaydi       |

## 4. Bot

Davomat, baho va to'lov haqida birinchi xabar botda keladi, ilova undan keyin ochiladi. `bot-01`: birinchi qator javobning o'zi ("Dilnoza bugun darsga keldi. Baho: 5"), ostida bitta tugma, u aynan shu ma'lumot sahifasini ochadi. AI natijasida "(AI taxmini)" so'zi birinchi qatorda turadi.
