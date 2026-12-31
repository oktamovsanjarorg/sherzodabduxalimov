import type { ReleaseNote } from "./notes";

/** Eski yangiliklar (notes.ts 300 qatordan oshmasin). id oʻzgarmaydi: qayta yuborilmaydi */
export const OLDER_NOTES: ReleaseNote[] = [
  {
    id: "2026-12-09-telegram-inbox",
    title: "«Xabarlar» endi Telegramʼdek",
    items: [
      "<b>Xabarlar</b> boʻlimi Telegram koʻrinishida: chapda hamma suhbatlar, oʻngda chat.",
      "Har bir odamning chatida botdagi butun jarayon: u yozgani, bot yuborgani (🤖), ilovadagi ishlari — esse yubordi, test ishladi, dars ochdi, toʻlov cheki — oʻtmishdagilari ham.",
      "<b>⚠️ Muammolar</b> filtri: botni bloklaganlar, yetkazilmagan xabarlar, AI xatolari, botning «hozir boʻlmadi» javoblari. Qizil belgi bilan koʻrinadi.",
    ],
  },
  {
    id: "2026-12-09-group-essay-daily",
    title: "Guruh oʻquvchilari toʻlov kechiksa ham esse tekshirtira oladi",
    items: [
      "Guruhga biriktirilgan oʻquvchi toʻlovi kechikkan boʻlsa ham botda <b>kuniga 1 ta</b> esseni AIʼga tekshirtira oladi (avval faqat bir marta mumkin edi).",
      "Online va guruhsiz oʻquvchilar uchun hech narsa oʻzgarmadi. Siz «yopiq» qilgan oʻquvchiga bu imtiyoz berilmaydi. Toʻlovi joyida oʻquvchilar avvalgidek kuniga 2 ta.",
    ],
  },
  {
    id: "2026-12-09-bot-mirror",
    title: "«Xabarlar» — botdagi hamma jarayon bir joyda",
    items: [
      "<b>Xabarlar</b> boʻlimida endi har bir ota-ona va oʻquvchi bilan botning butun yozishmasi koʻrinadi: bot yuborgan davomat, natija, eʼlonlar (🤖 belgisi bilan), odam bosgan /start, raqam ulashish va hokazo.",
      "<b>Yangi xabar</b> tugmasi: istalgan ota-ona yoki oʻquvchini (ism, telefon yoki farzand ismi boʻyicha) topib, botdan yozing.",
      "Ota-onalar ilovasida endi eʼlon qilinmagan test ham «Tekshirilmoqda» boʻlib, AI tekshirgan esselar esa «AI taxmini · ustoz hali koʻrmagan» yorligʻi bilan koʻrinadi. Test natijalari siz <b>Offline testlar</b>da «Xabar yuborish»ni bosgandan keyin ochiladi.",
    ],
  },
  {
    id: "2026-12-09-parent-chat",
    title: "Ota-onalar xabari endi yoʻqolmaydi + yangi ota-ona paneli",
    items: [
      "Ota-ona (yoki oʻquvchi) botga nima yozsa — matn, rasm, ovozli xabar, fayl — sizga shu botda karta boʻlib keladi. Javob berish: kartani bosib ushlab, <b>«Ответить / Reply»</b> qilib yozing (ovozli javob ham boʻladi). Javob ota-onaga bot orqali boradi.",
      "Hamma yozishmalar admin panelda: <b>Xabarlar</b> boʻlimi. Javob kutayotganlar tepada va «Bugun» sahifasida koʻrinadi; javob shart boʻlmasa — «Javob shart emas».",
      "Ota-onalar ilovasi yangilandi: farzandining 30 kunlik davomati, dars bahosi, offline test natijalari, siz baholagan esselar (izohingiz bilan) va toʻlov holati. Ilovaning oʻzidan ham sizga yozishi mumkin.",
      "Eslatma: bu yangilanishdan oldin botga yozilgan xabarlar saqlanmagan — ularni tiklab boʻlmaydi.",
    ],
  },
];
