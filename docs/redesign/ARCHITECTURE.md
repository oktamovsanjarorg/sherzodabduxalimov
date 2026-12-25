# Arxitektura: hozirgi holat va maqsad

> 2026-12-18, `main` e293214. Kod, `docs/` va prod bazasidagi agregat sonlar asosida (shaxsiy ma'lumotsiz, faqat `count`/`avg`).

## 1. Tizim

```mermaid
flowchart LR
  subgraph TG[Telegram]
    S[O'quvchi]
    P[Ota-ona]
    T[Ustoz, yordamchi]
  end
  S & P --> MA[Mini App<br/>React, 6,6 ming qator]
  T --> AD[Panel /admin<br/>React, 17,7 ming qator]
  S & P & T --> BOT[Bot, grammY<br/>0,6 ming qator]
  MA & AD -- "/api, JWT" --> API[API: NestJS, Fastify<br/>26 controller, 260 endpoint, 18,3 ming qator]
  BOT -- "internal/*" --> API
  API --> DB[(PostgreSQL 16<br/>46 jadval)]
  API --> FS[(MEDIA_DIR: varaq rasmlari,<br/>cheklar, ovoz, video)]
  API -- BullMQ --> W[Worker: esse AI, xabar, e'lon,<br/>ovoz, video, soatlik cron]
  W --> AI[AI: OpenAI, DeepSeek, OpenRouter]
  W -- NotifyService --> TG
  WEB[Sayt, statik] --> BOT
```

Umumiy paketlar: `shared` (Zod sxemalar, mezon, Rasch, sof funksiyalar; 26 ta test fayli), `db` (Prisma, 51 migratsiya).

**Yaxshi tomoni, tegilmaydi:** ruxsat faqat serverda (`@Roles`, 12 ta `Permission`), bitta sxema API va UI uchun, 46 ta API test fayli, hajm chegaralari ESLint'da, oxirgi ko'rilgan ma'lumot keshdan darhol (#124), korzinka (30 kun tiklash), audit, AI hech qachon yakuniy baho yozmaydi.

## 2. Ma'lumotlar modeli (asosiysi)

```mermaid
erDiagram
  User ||--o| StudentProfile : ""
  Group ||--o{ StudentProfile : "a'zolari"
  StudentProfile ||--o{ ParentLink : ""
  User ||--o{ ParentLink : "ota-ona"
  StudentProfile ||--o{ Attendance : "davomat, baho"
  StudentProfile ||--o{ OfflinePayment : "oylik, naqd"
  User ||--o{ Essay : "esse"
  EssayBatch ||--o{ Essay : "guruh essesi"
  Essay ||--o{ EssayReview : "AI yoki ustoz, 12 band"
  ExternalTest ||--o{ ExternalResult : "qog'oz sinov"
  ExternalResult ||--o| ExternalEssay : "yozma ish"
  Test ||--o{ Attempt : "ilovadagi test"
  Course ||--o{ Lesson : "videodars"
  User ||--o{ ChatMessage : "yozishma"
  User ||--o{ Payment : "chek"
  Payment ||--o| Subscription : "online obuna"
```

Esse uch joyda yashaydi: `Essay` (o'quvchi yuborgan va guruh essesi), `ExternalEssay` (qog'oz sinovning yozma ishi) va `AttemptAnswer` (ilovadagi sinov essesi). Uchalasi ham bitta 12 bandli mezon bilan baholanadi.

## 3. Prod'da nima ishlatilyapti

Bu jadval redesign'ning asosi: ekranlar shu tartibda muhim.

| Bo'lim                             | Prod'dagi holat (2026-12-17)                                                                                             | Xulosa                                          |
| ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------- |
| Esse (o'quvchi yuboradi)           | 547 ta, 252 o'quvchi; oxirgi 3 haftada haftasiga 150–190 ta. 86% qo'lyozma rasmi bilan. 92% guruh o'quvchilaridan        | **Ilovaning yuragi.** Bosh sahifada 4-tugma     |
| Qog'oz sinov (Milliy sertifikat)   | 3 sinov, 575 natija, 98% o'quvchiga bog'langan; 555 tasiga esse bali kiritilgan                                          | **Xodimning eng katta ishi**                    |
| Sinov essesini baholash            | 30 kunda 576 ta, 6 xodim. Hammasi qo'lda: AI taxmini bu yerda ishlatilmagan (558 tadan 0)                                | Baholash ekrani tezligi hal qiladi              |
| Davomat                            | 34 dars kuni, 3 732 belgi, 6 guruh (43–70 kishi). Faqat "keldi" va "kelmadi"; baho 28%, izoh 3%; hammasini 1 kishi oladi | Ikki holat, baho ixtiyoriy                      |
| Naqd oylik to'lov                  | 316 ta (noyabr: 153 ta, 79 mln so'm), 1 481 ta bot eslatmasi                                                             | Qarzdorlar birinchi                             |
| Ota-ona                            | 261 ta, 120 tasi oxirgi 7 kunda ilovaga kirgan. Guruhdagi 358 o'quvchining 193 tasida (54%) ulangan                      | Ikkinchi auditoriya; 165 tasida hali yo'q       |
| O'quvchi faolligi                  | 531 ta: 358 guruhda (7 kunda 271 tasi kirgan, 76%), 173 online (45 tasi kirgan)                                          | Asosiy foydalanuvchi: guruh o'quvchisi          |
| Yangi (online) o'quvchilar         | 105 tasi ustoz ko'rib chiqmagan; 196 ta bepul sinov essesi ishlatilgan                                                   | Navbat ko'rinmaydi, taklif yo'q                 |
| Ustoz tekshiruvi (pullik) va obuna | 5 esse, 1 tasdiqlangan to'lov; obuna 0 ta                                                                                | Online pul oqimi ishlamayapti                   |
| Guruh essesi                       | 4 marta, 59 esse ustoz baholagan                                                                                         | Yangi, o'sishi kutiladi                         |
| Yozishma                           | 44 kishidan 70 xabar, 20 javob. 269 ta bot xabari yetmagan (bot bloklangan)                                              | Kichik, lekin yetkazilmaganlar ko'rinishi shart |
| E'lon                              | 4 ta, har biri 367–701 kishiga                                                                                           | Kam, lekin ommaviy                              |
| Ovozli izoh                        | 8 ta                                                                                                                     | Boshlanishda                                    |
| Videodars, mavzu testi, sinov      | 2 dars (nashr qilinmagan, videosiz), 2 test (nashr qilinmagan), 11-noyabrdan beri urinish yo'q                           | **Bosh sahifaning 3 ta tugmasi bo'sh**          |
| Xodimlar                           | 2 ustoz, 6 yordamchi: hammasi 7 kun ichida faol                                                                          | Yordamchi uchun tor, tez ekran                  |

## 4. Muammolar

### Tuzilishga oid

1. **Ilova bo'sh narsadan boshlanadi.** O'quvchi bosh sahifasining asosiy kartasi "Birinchi darsni ochish", chap tab "Darslar": prod'da nashr qilingan dars yo'q. To'rtta tezkor tugmadan uchtasi (videodarslar, mavzu testlari, mock) bo'sh, "Mening natijam" doim `0 dars, 0 test`. Haftasiga 150+ marta qilinadigan ish (esse) to'rtinchi tugma.
2. **Natija uchinchi bosishda.** Sinov natijasi: Profil → Statistika → ro'yxat. Davomat: Profil → Davomatim. Bosh sahifada ikkalasi ham yo'q.
3. **Bitta ish, to'rtta ekran.** Esse baholash: `HwEssays`, `OfflineEssayReview`, `GroupEssayBatch` va sinov essesi oynasi. Mezon formasi umumiy, lekin varaq, navbat, saqlash va "keyingisi" har birida boshqacha. "Esselar" sahifasida 6 ta tab.
4. **Sinov ikki bo'limga bo'lingan.** Fayl va ismlar "Offline testlar"da, yozma ish "Esselar → Offline esse"da, e'lon yana "Offline testlar"da.
5. **AI taxmini va ustoz bahosi bir xil ko'rinadi.** Ikkalasi ham bir xil yashil doira; farq faqat kichik yozuvda. Loyihaning asosiy qoidasi (yakuniy so'z ustozda) ko'zga ko'rinmaydi.
6. **Yangi o'quvchi yo'li yopiq.** Bepul esse natijasidan keyin navbatdagi qadam yo'q: 173 online o'quvchidan 1 ta to'lov. 105 tasi ustoz navbatida kutmoqda.
7. **Odamlar uch joyda.** O'quvchilar, uning ichidagi "Ko'rib chiqish kerak" va alohida "Ota-onalar" sahifasi.
8. **Panel bosh sahifasidagi ko'rsatkichlar ishlatilmaydigan narsani sanaydi:** nashr qilingan dars (0), test (2), savol (53).

### Texnik qarz

| Qarz                                            | Dalil                                                                                                                                      | Yechim (PLAN) |
| ----------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ | ------------- |
| Umumiy UI paketi yo'q                           | `useDocCamera.ts` ikki ilovada aynan bir xil (131 qator), `DocCamera`, `LogoLoader`, `image.ts` deyarli bir xil                            | R-01          |
| Ikki ilova, ikki dizayn tili                    | Mini App: Manrope, `#0d4a42`, `text/section/hint`; panel: tizim shrifti yoki Inter, `#2f7d5b`, `ink/surface/line`                          | R-01          |
| Shrift o'lchamlari qo'lda                       | `text-[10px]`…`text-[32px]`: 14 xil, 203 joyda; yumaloqlik 15 xil                                                                          | R-01          |
| **Shriftda `ʻ` (U+02BB) yo'q**                  | Manrope'da `ʻ` ham, `ʼ` ham yo'q; Fraunces'da `ʻ` yo'q. Ona tili platformasida `oʻ`, `gʻ` to'g'ri terilsa, harf qurilma shriftidan olinadi | R-01          |
| Interfeysda `o'` to'g'ri apostrof bilan         | 4 847 joyda `o'`/`g'` (ASCII), `ʻ` 20 joyda. Sayt esa yangi alifboda (`ö`, `ş`, `ç`)                                                       | R-02, qaror 3 |
| Uzun fayllar                                    | `eslint-suppressions.json`da 72 fayl; eng kattalari `PaymentsPage` 514, `PaymentInsights` 500, `EssayPage` 464, `StatsPage` 462            | Har bo'lakda  |
| UI testlari kam                                 | Mini App va panelda birlik test yo'q; brauzer testi 3 ta fayl                                                                              | R-01, R-14    |
| `/me/stats` faqat dars va ilova testini sanaydi | Esse, qog'oz sinov va davomat alohida so'rovlarda; "Bugun" uchun bitta javob yo'q                                                          | R-03          |
| Ishlatilmaydigan holatlar                       | `LATE`, `EXCUSED` (0 ta yozuv), `Subscription` (0), `GoldRating` (0), `Expense` (0), `Video` (0)                                           | O'chirilmaydi |

## 5. Maqsadli tuzilish

```mermaid
flowchart TB
  subgraph App[Mini App: o'quvchi]
    direction LR
    A1[Bugun] --- A2[Esse] --- A3[Natijalar] --- A4[Mashq*] --- A5[Profil]
  end
  subgraph Par[Mini App: ota-ona]
    direction LR
    B1[Farzandim] --- B2[Ustozga yozish] --- B3[Profil]
  end
  subgraph Pan[Panel]
    direction LR
    C1[Bugun] --- C2[Davomat] --- C3[Baholash] --- C4[To'lov] --- C5[O'quvchilar]
  end
  App & Par & Pan --> UI[packages/ui: yagona komponentlar]
  UI --> TOK[tokenlar: rang, shrift, o'lcham]
```

\* "Mashq" tabi (oldin "Darslar", 2026-12-25) faqat o'quvchiga ochiladigan dars yoki test bo'lsa chiqadi. Ichida: Darslar | Testlar; bo'sh bo'lim ko'rsatilmaydi (`apps/miniapp/src/pages/practice/sections.ts`).

Qarorlar:

- **Backend qayta yozilmaydi.** Model va qoidalar barqaror. Faqat o'qish endpoint'lari qo'shiladi (R-03), migratsiya kerak emas.
- **Esse uch jadvalda qoladi, ko'rinishi birlashadi.** Bitta baholash ekrani va bitta natija ko'rinishi; har manba unga adapter beradi. Jadvallarni birlashtirish 1 100+ yozuvni ko'chirishni talab qiladi, foydasi esa faqat kodda.
- **Ishlatilmagan funksiya o'chirilmaydi, yashiriladi.** Videodars, mavzu testi va ilovadagi sinov kontent paydo bo'lganda o'zi ko'rinadi.
- **Eski manzillar ishlaydi.** Botda yuborilgan tugmalar (`/essays/:id`, `/external/:id`, `/attendance?group=`, `/essays?tab=`) yangi ekranga yo'naltiriladi.
- **Tungi rejim Mini App'da qoladi** (Telegram mavzusi bo'yicha), panel faqat yorug'.
