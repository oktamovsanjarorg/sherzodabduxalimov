# Dizayn tizimi

> Manba: [mockups/ds.css](mockups/ds.css). R-01 da yangi `packages/ui` ga o'tadi va ikkala ilova shundan foydalanadi.

## G'oya: siyoh va qalam

Bu platformada eng muhim narsa: qog'ozga yozilgan esse va unga ustoz qo'ygan baho. Dizayn shu ikki narsadan olingan.

**Mezon chizig'i.** Rasmiy mezonning 12 bandi 12 ustun bo'lib chiziladi, 5 guruhda (Topshiriq 3, Yaxlitlik 3, Savod 2, Uslub 2, Lug'at 2). Ustun balandligi: 0 dan 2 ballgacha. Bir qarashda qaysi band zaifligi ko'rinadi. O'quvchi, ota-ona va ustoz bir xil belgini ko'radi: esse ro'yxatida kichik, natijada katta, guruh tahlilida o'rtacha.

**Siyoh va qalam.** Loyihaning asosiy qoidasi: AI hech qachon yakuniy baho qo'ymaydi. Bu qoida ko'zga ko'rinadigan bo'ladi:

|              | Ustoz (siyoh)                                  | AI (qalam)                  |
| ------------ | ---------------------------------------------- | --------------------------- |
| Ball         | To'q rang, to'la                               | Kulrang, ostida uzuq chiziq |
| Mezon ustuni | To'la bo'yalgan                                | Uzuq ramka, shtrix          |
| Izoh         | Chapda to'la chiziq, serif shrift, ism va vaqt | Chapda uzuq chiziq, kulrang |
| Yorliq       | "Ustoz bahosi"                                 | "AI taxmini"                |

Holat rangdan tashqari shakl bilan ham farqlanadi (rang ajratmaydigan odam uchun): zaif band past ustun, kelmagan kun ichi bo'sh ramka.

Qolgan hamma narsa sokin: bezak gradient, soya va emoji yo'q. To'q yashil blok har sahifada ko'pi bilan bitta: eng muhim javob yoki amal.

## Rang

Yangi rang o'ylab topilmagan: mahsulotda bor ikki yashil endi aniq vazifaga ega.

| Token      | Qiymat    | Qayerdan                | Vazifa                                     |
| ---------- | --------- | ----------------------- | ------------------------------------------ |
| `--deep`   | `#0d4a42` | Sayt va Mini App brendi | Asosiy javob bloki, ustoz siyohi, logo     |
| `--brand`  | `#2f7d5b` | Panel (ustoz tanlagan)  | Tugma, havola, "keldi"                     |
| `--ground` | `#e1eae3` | Panel foniga yaqin      | Sahifa foni (ikkala ilovada bir xil)       |
| `--paper`  | `#fdfefd` |                         | Karta                                      |
| `--pen`    | `#b3261e` |                         | Xato, zaif band, kelmadi, kechikkan to'lov |
| `--gold`   | `#7f5d1f` | Sayt                    | Sertifikat darajasi (A+, B), ogohlantirish |
| `--pencil` | `#77837c` | yangi                   | AI taxmini                                 |

Mini App tungi rejimda qoladi (Telegram mavzusi bo'yicha), tokenlar `ds.css` dagi `.dark` da. Panel faqat yorug'.

## Shrift

| Vazifa                                   | Shrift           | Sabab                                                                            |
| ---------------------------------------- | ---------------- | -------------------------------------------------------------------------------- |
| Interfeys                                | **Onest**        | `ʻ` (U+02BB) va `ʼ` (U+02BC) bor; kirill ham bor; raqamlari ustunda tekis turadi |
| Sarlavha, ball, mavzu matni, ustoz so'zi | **Brygada 1918** | Kitob shrifti: adabiyot faniga mos. `oʻ`, `gʻ` toza teriladi                     |

Hozirgi Manrope'da `ʻ` ham, `ʼ` ham yo'q; Fraunces'da `ʻ` yo'q. 25 ta ochiq shrift fayli tekshirildi: Literata'da `Oʻ` yopishib qoladi, Inter va Commissioner'da belgi bor, lekin ular o'ziga xos emas. Hajm: Onest 33 KB + Brygada 23 KB = 56 KB (hozir Manrope 24 + Fraunces 36 = 60 KB; panel yana Inter 47 KB yuklaydi).

| Vazifa        | O'lcham                    | Qalinlik |
| ------------- | -------------------------- | -------- |
| Katta ball    | 34–54, serif               | 600      |
| Sahifa nomi   | 27 (kompyuterda 31), serif | 600      |
| Blok nomi     | 16                         | 650      |
| Asosiy matn   | 15                         | 400–550  |
| Ustoz so'zi   | 16,5, serif                | 400      |
| Ikkinchi matn | 13,5                       | 400      |
| Eng kichik    | 12,5 (pastki menyu 11,5)   | 600      |

## Yozuv

Interfeysda `oʻ` va `gʻ` to'g'ri belgi bilan (`ʻ`, U+02BB), tutuq belgisi `ʼ` (U+02BC) bilan yoziladi: ona tili ustozining ilovasida `o'` xato ko'rinadi. Matnlar bitta joydan o'tadi (`uz()` funksiyasi yoki lint qoidasi, R-02), qidiruv esa ikkala yozuvni ham topadi (`text-search.ts` da allaqachon bor). Sayt yangi alifboda (`ö`, `ş`, `ç`): bu ustozning tanlovi, ilova uchun alohida qaror (PLAN, 3-qaror).

## Joylashuv

- Telefonda kartalar 18px yumaloq, chetdan 14px. Kompyuterda yon menyu (hozirgi shalfey rang) va 2–4 ustun.
- Asosiy tugma pastda, barmoq yetadigan joyda. Qisqa amal pastdan chiqadigan oynada.
- Bosiladigan joy kamida 44px, ro'yxat qatori 58px.
- Yozuvlar chapga tekislangan; markazda faqat bo'sh holat va kutish.

## Komponentlar (`packages/ui`)

`Page`, `Card`, `Hero`, `List` va `Row`, `Button`, `Field`, `Sheet`, `Segment` (yagona tab), `Chips`, `Tag`, `Avatar`, `BottomNav`, `Steps`, `Note`, `Skeleton`, `EmptyState`, `ErrorState`.

Platformaning o'ziniki: `Bands` (mezon chizig'i: `mini`, oddiy, `ai`), `Score` (siyoh yoki qalam), `TeacherNote` (siyoh), `AiNote` (qalam), `Grade` (daraja), `AttendanceStrip`, `SheetImage` (varaq va belgilar), `QuestionGrid`, `DocCamera` (ikki ilovadagi nusxa o'rniga bitta).

## Matn

- Tugma nima bo'lishini aytadi: "Saqlash va 39 ota-onaga yuborish", "350 000 so'm qabul qilindi", "106 kishiga yuborish".
- Belgi (Tag) faqat e'tibor kerak bo'lsa. Hammasi joyida bo'lsa, belgi yo'q.
- Bo'sh ekranda nima qachon chiqishi va hozir nima qilish mumkinligi yoziladi.
- Bitta narsa, bitta nom: "Offline test", "mock", "external" o'rniga **sinov**; "obuna" guruh o'quvchisiga ko'rinmaydi, **to'lov**; "varoq" o'rniga **varaq**; "Korzinka" o'rniga **O'chirilganlar**.
- Katta harfli yorliq ("XUSH KELIBSIZ") va nuqta bilan ulangan qatorlar ("A · B · C") ishlatilmaydi: vergul va to'liq gap.
