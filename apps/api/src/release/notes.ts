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
    id: "2026-12-07-offline-essay-voice",
    title: "Offline esselarga ovozli izoh",
    items: [
      "Offline test essesini baholaganda endi ovozli izoh ham yozish mumkin: <b>Offline testlar → Esselar</b>, esse oynasida «Ovoz yozish» yoki «Fayl yuklash».",
      "Natija hali e'lon qilinmagan bo'lsa ovoz o'quvchiga bormaydi. «Xabar yuborish» bosilganda Telegram'da ovozli xabar bo'lib boradi va ilovadagi natija sahifasida ham eshitiladi.",
      "Baholangan essega keyin ham bahoni o'zgartirmasdan faqat ovoz yuborsa bo'ladi.",
    ],
  },
];
