# Bajarish rejasi

> Boshlanishi: Sanjar "bajartir" desa. Har bo'lak alohida PR, o'z testi va skrinshoti bilan. Hajm: S, M, L (nisbiy).
> L bo'laklar ichida a, b, c ga bo'lingan: har biri alohida PR. Fayl 300 qatordan, komponent 150 qatordan oshmaydi (CLAUDE.md).

## Ketma-ketlik

```mermaid
flowchart LR
  R01[R-01 Dizayn tizimi, packages/ui] --> R04[R-04 Ilova: karkas, Bugun]
  R01 --> R07[R-07 Ota-ona]
  R01 --> R08[R-08 Panel: karkas, Bugun]
  R02[R-02 Yozuv: oʻ gʻ] --> R04
  R02 --> R08
  R03[R-03 API: o'qish] --> R04
  R03 --> R07
  R03 --> R08
  R04 --> R05[R-05 Esse: yuborish va natija]
  R04 --> R06[R-06 Natijalar, to'lov, profil]
  R08 --> R09[R-09 Davomat]
  R08 --> R10[R-10 Baholash: navbat va yagona ekran]
  R08 --> R12[R-12 To'lovlar]
  R08 --> R13[R-13 O'quvchilar, xabarlar]
  R10 --> R11[R-11 Sinov: 4 qadam va tahlil]
  R01 --> R14[R-14 Bot, sayt, qolgan panel]
  R05 & R06 & R07 & R09 & R11 & R12 & R13 & R14 --> R15[R-15 Yakun]
```

## Bo'laklar

| ID   | Nima                                                                                                                                                                                                                                                                           | Maket                               | Hajm | Kutadi           |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------- | ---- | ---------------- |
| R-01 | **Dizayn tizimi.** a) `packages/ui`: tokenlar, Onest va Brygada 1918, ikkala ilovaning Tailwind sozlamasi shundan; b) asosiy komponentlar va `/_kit` sahifasi; c) `Bands`, `Score`, `TeacherNote`, `AiNote`, `SheetImage`; d) `DocCamera`, `image`, `LogoLoader` bitta nusxada | `ds.css`, `ilova-16`                | L    | —                |
| R-02 | **Yozuv.** Interfeys matnlarida `oʻ`, `gʻ`, `ʼ`: `uz()` va lint qoidasi; bot va API xabarlari ham. Qidiruv va ism solishtirish testlari                                                                                                                                        | —                                   | M    | qaror 3          |
| R-03 | **API: faqat o'qish.** `/me/today` (asosiy ish, oxirgi dars, oxirgi natijalar, to'lov muddati); esse ro'yxatida 12 band; ustoz bergan mavzular; ota-onaga "bugungi dars" gapi; panelga `todo` sonlari va baholash navbati. Migratsiyasiz                                       | —                                   | M    | —                |
| R-04 | **Ilova karkasi va Bugun.** Yangi tablar, "Darslar" shartli, kirish ekranlari, eski manzillardan yo'naltirish                                                                                                                                                                  | `ilova-01`, `ilova-02`              | M    | R-01, R-02, R-03 |
| R-05 | **Esse.** a) ro'yxat; b) 3 qadamli yuborish; c) kutish, xato, to'lov; d) natija: AI va ustoz, varaq belgilari                                                                                                                                                                  | `ilova-03..06`                      | L    | R-04             |
| R-06 | **Ilova: qolgani.** a) Natijalar va sinov natijasi; b) Davomat; c) To'lov; d) Profil, ota-onani ulash, ustozga yozish; e) Darslar va test ishlash (faqat ko'rinish)                                                                                                            | `ilova-07..13`                      | L    | R-04             |
| R-07 | **Ota-ona.** a) Farzandim; b) ikki farzand, profil, kutish holati                                                                                                                                                                                                              | `ilova-14`, `ilova-15`              | M    | R-01, R-03       |
| R-08 | **Panel karkasi va Bugun.** Pastki 5 tab, yon menyu, "Yana", yo'naltirishlar, bosh sahifa                                                                                                                                                                                      | `panel-01`, `panel-02`, `panel-18`  | M    | R-01, R-02, R-03 |
| R-09 | **Davomat.** a) ikki holatli qator va baho oynasi; b) "Saqlash va yuborish", yakun ekrani; c) oylik jadval                                                                                                                                                                     | `panel-03`, `panel-04`              | M    | R-08             |
| R-10 | **Baholash.** a) navbat; b) yagona baholash ekrani (telefon); c) kompyuterda yonma-yon, klaviatura; d) guruh essesi va ketma-ket kamera; e) eski to'rt ekranni almashtirish                                                                                                    | `panel-05..07`                      | L    | R-08             |
| R-11 | **Sinov.** a) ro'yxat va 4 qadam; b) ismlarni bog'lash; c) tahlil 4 bo'limda, yozma ish bandlari                                                                                                                                                                               | `panel-08`, `panel-09`              | L    | R-10             |
| R-12 | **To'lovlar.** a) bitta ro'yxat va filtrlar; b) "To'ladi" oynasi; c) qarzdor tarixi va cheklar; d) kompyuter ko'rinishi                                                                                                                                                        | `panel-10`, `panel-11`              | L    | R-08             |
| R-13 | **Odamlar va aloqa.** a) ro'yxat va "Ko'rib chiqish"; b) o'quvchi kartasi 4 bo'limda; c) kompyuter jadvali; d) xabarlar va e'lon                                                                                                                                               | `panel-12..15`                      | L    | R-08             |
| R-14 | **Bot, sayt, qolgan panel.** a) bot matnlari; b) sayt birinchi ekrani; c) statistika, chiqim va AI; d) kontent; e) xodim ruxsatlari                                                                                                                                            | `bot-01`, `sayt-01`, `panel-16..18` | L    | R-01             |
| R-15 | **Yakun.** Eski komponent va sahifalarni o'chirish, `eslint-suppressions` ni qisqartirish, `docs/QUALITY.md` va `release/notes.ts`, birinchi yuklanish hajmini solishtirish, WebKit (iPhone) da to'liq ko'rik                                                                  | —                                   | S    | hammasi          |

## Parallel ketishi

Ko'pi bilan 3 ishchi:

1. **1-to'lqin:** R-01, R-02, R-03 (bir-biriga tegmaydi: paket, matnlar, API).
2. **2-to'lqin:** R-04, R-07, R-08. Fayllari alohida: o'quvchi, ota-ona, panel.
3. **3-to'lqin:** R-05, R-09, R-10. Har kuni ishlatiladigan uch ish: esse, davomat, baholash.
4. **4-to'lqin:** R-06, R-11, R-12.
5. **5-to'lqin:** R-13, R-14, keyin R-15.

R-10 va R-11 ikkalasi sinov essesiga tegadi: baholash ekrani R-10 da yoziladi, R-11 faqat unga havola beradi. R-09 va R-12 ikkalasi "To'lov oldi" oynasiga tegadi: oyna R-12 da, R-09 vaqtincha eskisini ochadi.

## Chiqarish

- `main` ga merge 2 daqiqada prod'ga chiqadi. Shuning uchun bo'laklar **`redesign` integratsiya branch'iga** yig'iladi va har to'lqin staging'da (`stg update onatili redesign`) ko'riladi.
- Prod'ga har ilova yaxlit chiqadi: avval panel (8 kishi ishlatadi, fikri tez keladi), bir hafta kuzatuv, keyin ota-ona va o'quvchi ilovasi. Yarim eski, yarim yangi ekran hech kimga ko'rinmaydi.
- R-01, R-02 va R-03 eski ko'rinishni buzmaydi: ular `main` ga alohida, oldinroq chiqishi mumkin (qaror 6).
- Shu davrda `main` dagi tuzatishlar har to'lqin boshida `redesign` ga olinadi.
- Sinov va dars kuni (shanba, dushanba ertalab) chiqarilmaydi.
- Qaytarish: oldingi SHA'ga deploy. Migratsiya yo'qligi uchun xavfsiz.
- Chiqqach `release/notes.ts` ga yozuv: ustozlarga nima qayerga ko'chgani oddiy tilda.

## Xavflar

| Xavf                                                                                         | Chora                                                                                                                                         |
| -------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| Ustoz va 6 yordamchi o'rgangan menyu o'zgaradi ("Esselar" va "Offline testlar" → "Baholash") | R-08 va R-10 ni ustoz staging'da ko'rib tasdiqlaydi; eski manzillar yangi ekranga yo'naltiriladi                                              |
| Baholash sekinlashsa, 200+ o'quvchi natijani kech oladi                                      | R-10 dan oldin va keyin bitta essega ketgan vaqt o'lchanadi (audit log); sekinlashsa chiqarilmaydi                                            |
| Hamma "keldi" deb turishi: ustoz belgilamay saqlab yuborsa, ota-onaga xato xabar ketadi      | Hech narsa o'zgartirilmagan bo'lsa, saqlashdan oldin tasdiq so'raladi; yuborilgan xabar "Tuzatish" bilan yangilanadi (hozir ham bor)          |
| AI taklifi ustoz bahosiga ta'sir qiladi (ko'rgan ballini tasdiqlab qo'yadi)                  | AI va ustoz farqi saqlanadi va statistikada ko'rinadi; ustoz xohlasa AI taklifini yashiradi. `docs/ESSAY_AI_RESEARCH.md` bilan solishtiriladi |
| Sinov essesida AI yoqilsa, xarajat oshadi (haftasiga 200+ varaq)                             | Standart: o'chiq, sinov bo'yicha yoqiladi; AI hisobi qoldig'i bosh sahifada                                                                   |
| `oʻ` ga o'tishda qidiruv, ism solishtirish yoki eksport buziladi                             | Ma'lumot (ism, mavzu) o'zgartirilmaydi, faqat interfeys matni; `searchNorm` ikkala yozuvni tenglashtiradi; testlar R-02 da                    |
| Botdagi eski tugmalar (`/essays/:id`, `/external/:id`, `?tab=`)                              | R-04 va R-08 da yo'naltirish va testi                                                                                                         |
| UI testlari kam (3 ta brauzer testi): regressiya ko'rinmay qoladi                            | Har bo'lak o'z ekraniga Playwright testi qo'shadi; R-15 da WebKit iPhone emulyatsiyasida to'liq ko'rik                                        |
| Shrift almashishi birinchi yuklanishni sekinlashtiradi                                       | 56 KB (hozir 60 KB); `font-display: swap`, R-15 da o'lchov                                                                                    |
| Tungi rejimda yangi ranglar kontrasti                                                        | `.dark` tokenlari R-01 da kontrast testi bilan                                                                                                |

## Sanjar tasdiqlashi kerak bo'lgan qarorlar

Javob bo'lmasa, birinchi variant qo'llanadi.

1. **Pastki menyuda "Esse" va "Natijalar" tabi bo'lsin, "Darslar" kontent chiqquncha yashirin tursin** (yoki "Darslar" doim ko'rinsin).
2. **Shrift: Onest va Brygada 1918** (yoki bitta shrift: faqat Onest; yoki Manrope qoladi, unda `ʻ` muammosi qoladi).
3. **Interfeysda `oʻ`, `gʻ` to'g'ri belgi bilan, amaldagi alifboda** (yoki sayt kabi yangi alifbo: `ö`, `ş`, `ç`; yoki hozirgidek `o'`). Ustozdan so'rash kerak: sayt va ilova ikki xil yozuvda.
4. **Sinov yozma ishida AI taklifi standart o'chiq, sinov bo'yicha yoqiladi** (yoki doim yoqilgan: tezroq, lekin AI xarajati oshadi).
5. **Guruh o'quvchisi ilovadan chek yubora olsin** (yoki hozirgidek faqat darsda ko'rsatadi). Bu yagona yangi imkoniyat, API'da kichik o'zgarish.
6. **Prod'ga yaxlit chiqsin: avval panel, bir haftadan keyin ilova** (yoki bo'lak-bo'lak).
7. **Panelda "Esselar" va "Offline testlar" o'rniga "Baholash" va "Testlar"; "offline", "mock" so'zlari o'rniga "sinov"** (yoki eski nomlar qoladi). Ustoz ko'rib tasdiqlashi kerak.
8. **Davomatda ikki holat: keldi, kelmadi** ("kechikdi" va "sababli" izohga o'tadi; yoki to'rt holat qoladi).
