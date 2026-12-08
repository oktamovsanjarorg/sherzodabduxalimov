/**
 * Platformadagi yangiliklar: deploy'dan keyin ustozlarga (TEACHER) Telegram orqali bir marta boradi.
 * Yangi funksiya qo'shilganda shu ro'yxatning BOSHIGA yozuv qo'shiladi. id o'zgarmaydi (qayta yuborilmasligi shunga bog'liq).
 * Matn ustoz uchun: oddiy tilda, nima o'zgardi va qayerda topiladi. HTML: faqat <b>, <i>.
 */
export interface ReleaseNote {
  id: string;
  title: string;
  items: string[];
}

export const RELEASE_NOTES: ReleaseNote[] = [
  {
    id: "2026-12-09-parent-chat",
    title: "Ota-onalar xabari endi yo'qolmaydi + yangi ota-ona paneli",
    items: [
      "Ota-ona (yoki o'quvchi) botga nima yozsa — matn, rasm, ovozli xabar, fayl — sizga shu botda karta bo'lib keladi. Javob berish: kartani bosib ushlab, <b>«Ответить / Reply»</b> qilib yozing (ovozli javob ham bo'ladi). Javob ota-onaga bot orqali boradi.",
      "Hamma yozishmalar admin panelda: <b>Xabarlar</b> bo'limi. Javob kutayotganlar tepada va «Bugun» sahifasida ko'rinadi; javob shart bo'lmasa — «Javob shart emas».",
      "Ota-onalar ilovasi yangilandi: farzandining 30 kunlik davomati, dars bahosi, offline test natijalari, siz baholagan esselar (izohingiz bilan) va to'lov holati. Ilovaning o'zidan ham sizga yozishi mumkin.",
      "Eslatma: bu yangilanishdan oldin botga yozilgan xabarlar saqlanmagan — ularni tiklab bo'lmaydi.",
    ],
  },
  {
    id: "2026-12-07-offline-essay-voice",
    title: "Offline esselarga ovozli izoh",
    items: [
      "Offline test essesini baholaganda endi ovozli izoh ham yozish mumkin: <b>Offline testlar → Esselar</b>, esse oynasida «Ovoz yozish» yoki «Fayl yuklash».",
      "Natija hali e'lon qilinmagan bo'lsa ovoz o'quvchiga bormaydi. «Xabar yuborish» bosilganda Telegram'da ovozli xabar bo'lib boradi va ilovadagi natija sahifasida ham eshitiladi.",
      "Baholangan essega keyin ham bahoni o'zgartirmasdan faqat ovoz yuborsa bo'ladi.",
    ],
  },
];
