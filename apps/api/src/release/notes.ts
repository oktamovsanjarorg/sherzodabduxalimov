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
    id: "2026-12-18-view-as",
    title: "Ko'rish rejimi: ilovani o'quvchi ko'zi bilan",
    items: [
      "<b>Boshqaruv → Ko'rish rejimi</b> (faqat ega): o'quvchi yoki ota-onani qidirib, ularning ilovasini <b>aynan o'zi ko'rgandek</b> ochasiz. Xato yoki shikoyat bo'lsa, o'quvchi nimani ko'rayotganini haqiqiy holida ko'rasiz.",
      "<b>Faqat ko'rish</b>: test topshirish, esse, to'lov, xabar yuborish bloklangan, o'quvchiga hech narsa bormaydi. Tepada «👁 Ko'rish rejimi» tasmasi turadi, 25 daqiqada o'zi yopiladi, har ochilish yozib boriladi.",
    ],
  },
  {
    id: "2026-12-18-excel-to-bot",
    title: "Excel yuklash: botga ham keladi",
    items: [
      "<b>Offline testlar → Natijalar → Excel</b> va <b>O'quvchilar → «Hamma ma'lumot Excel»</b> tugmalari endi faylni yuklab olish bilan birga <b>shu botga, sizning chatingizga ham</b> yuboradi (to'g'ri fayl nomi bilan). Yuklash tugagach «Botga ham yuborildi ✅» chiqadi.",
      "Telefon va Edge'da yuklash ishonchliroq bo'ldi. Fayl 20 MB dan katta bo'lsa botga yuborilmaydi, faqat yuklanadi.",
    ],
  },
  {
    id: "2026-12-14-external-key-edit",
    title: "Offline test: kalitni keyin tuzatish",
    items: [
      "<b>Offline testlar → test → «Kalitni tahrirlash»</b>: savol kalitini o'zgartirish yoki savolni bekor qilish mumkin. Test bali qayta hisoblanadi, kiritilgan esse ballari saqlanadi, o'quvchilarga xabar bormaydi.",
      "<b>«Natijalarni import qilish»</b>da «Qaysi testga» tanlansa, fayl nomi boshqacha bo'lsa ham o'sha test yangilanadi, esse yo'qolmaydi.",
      "Bir test ikki marta yuklanib qolsa, <b>«Takror testni birlashtirish»</b> bilan essalar bitta testga yig'iladi.",
    ],
  },
  {
    id: "2026-12-14-external-regrade",
    title: "Offline Milliy testni qayta hisoblash",
    items: [
      "<b>Offline testlar → test → «Qayta hisoblash»</b>: test bali yangi formula bilan (oddiy foizdan past emas), umumiy ball esa kiritilgan esse ballari bilan qayta hisoblanadi.",
      "Hech kimning bali pasaymaydi, o'quvchilarga xabar bormaydi. Esse ballarini kiritib bo'lgach bir marta bosing.",
    ],
  },
  {
    id: "2026-12-14-milliy-softer-scores",
    title: "Milliy sertifikat bali: oddiy foizdan past chiqmaydi",
    items: [
      "Ball hisoblash yangilandi: endi <b>hech kimning bali oddiy foizdan past chiqmaydi</b>. Qiyin savollarni yechgan o'quvchi baribir qo'shimcha ball oladi.",
      "Test topshirilgan paytdagi ball saqlanadi: keyin boshqa o'quvchilar natijasi qo'shilganda <b>ball pasaymaydi</b>.",
    ],
  },
  {
    id: "2026-12-14-admin-mobile-fit",
    title: "Panel telefonda qulayroq",
    items: [
      "<b>Offline testlar</b> natijalarida «Karta», «Rasm» va «Bog'lash» tugmalari endi ekranga to'liq sig'adi, ism yonida foiz, ostida ballar ko'rinadi.",
      "Sahifa tepasidagi tugmalar (masalan <b>O'quvchilar</b>da «Excel'ga yuklash», «Guruhlar», «O'quvchi qo'shish») telefonda yashirinib qolmaydi: sig'masa keyingi qatorga o'tadi. Guruhlar qatori yonga surilishi chetdagi xiralikdan bilinadi.",
    ],
  },
  {
    id: "2026-12-14-merge-telegram-duplicate",
    title: "Bitta o'quvchining ikki Telegram hisobini birlashtirish",
    items: [
      "O'quvchi ikki xil telefondan (ikki Telegram hisobidan) kirgan bo'lsa, natijasi bir hisobda, ota-onasi esa boshqasida qolib ketardi. Endi <b>O'quvchi → Sozlamalar → Ikkinchi Telegram hisobini qo'shish</b>da ikkinchi hisobni tanlang: natijalar, davomat, to'lovlar va ota-onalar bitta hisobga o'tadi.",
    ],
  },
  {
    id: "2026-12-12-desktop-fullscreen-fix",
    title: "Kompyuterdagi Telegram'da kattalashtirish tugmasi ishlaydi",
    items: [
      "Telegram Desktop'da ilovani ochganda yuqoridagi <b>kattalashtirish / kichraytirish</b> tugmasi va <b>F11</b> endi ishlaydi. Oldin Telegram buyruqni qabul qilmayotgan edi.",
    ],
  },
  {
    id: "2026-12-12-gpt-only",
    title: "AI endi faqat GPT'da",
    items: [
      "Esse tekshiruvi va to'lovlar bo'yicha AI xulosa endi faqat <b>GPT</b>da. OpenRouter uzildi, DeepSeek vaqtincha o'chirildi (kerak bo'lsa qayta yoqiladi).",
      "<b>Hisob-kitob → AI hisoblari</b>da ishlatilmayotgan hisoblar ko'rinmaydi.",
    ],
  },
  {
    id: "2026-12-12-window-and-month-pay",
    title: "Oynani o'zingiz kattalashtirasiz; to'lov aynan tanlangan oyga yoziladi",
    items: [
      "Kompyuterda yuqorida <b>kattalashtirish / kichraytirish</b> tugmasi bor (klaviaturada <b>F11</b>). Ilova oynani o'zi o'zgartirmaydi.",
      "O'quvchi sahifasida oy yonidagi «To'ladi» endi <b>aynan o'sha oyni</b> ochadi. Oldin noyabrni bossangiz ham keyingi oy qo'yilib ketardi.",
      "Davr hali boshlanmagan bo'lsa, oyna ogohlantiradi. Oldindan yozilgan to'lovlar o'quvchi sahifasida ko'rinadi, xato bo'lsa «Qaytarish» bilan olib tashlaysiz.",
    ],
  },
  {
    id: "2026-12-11-payment-truth",
    title: "To'lovlar: endi hamma sahifada bir xil va aniq",
    items: [
      "<b>Qarzdor</b> — to'lov kunidan 5 kun o'tib ham to'lamagan o'quvchi. Yangi kelgan va davri endi tugaganlar «Kutilmoqda» bo'lib alohida turadi. To'lovlar, Tahlil va Statistikada son bir xil.",
      "Bepul o'qiydiganga endi 1 so'm yozish shart emas: To'lovlar → Offline → o'quvchi yonidagi <b>«Narxi» → «Bepul»</b>. Chegirma narxi ham shu yerda. Bepul o'quvchi qarzdorlarga qo'shilmaydi, unga eslatma bormaydi.",
      "Eslatmadan oldin <b>kimlarga borishi ko'rinadi</b>: keraksizini belgidan chiqarasiz.",
      "<b>«Shu oyda qo'lga tushdi»</b> — pul olingan kun bo'yicha haqiqiy tushum. Pulni oldinroq olgan bo'lsangiz, «Pul olingan kun»ni to'g'rilab kiriting.",
      "Iltimos, har guruhda <b>«Qarzdor»</b> va <b>«Sanasi yo'q»</b> ro'yxatini bir marta ko'rib chiqing: to'laganlarni kiriting, bepullarini belgilang, ketganlarini guruhdan chiqaring.",
    ],
  },
  {
    id: "2026-12-11-desktop-window",
    title: "Kompyuterda ilova yana oddiy oynada ochiladi",
    items: [
      "Telegram'ning kompyuter ilovasida platforma endi <b>o'zi to'liq ekranga o'tmaydi</b>: avvalgidek alohida oynada ochiladi, yoniga boshqa oynalarni qo'yib ishlasa bo'ladi.",
    ],
  },
  {
    id: "2026-12-11-openrouter",
    title: "AI esse tekshiruvi arzonroq hisobga ulandi",
    items: [
      "Esse taqrizini yozadigan DeepSeek modeli endi avval <b>OpenRouter</b> orqali ishlaydi: narxi pastroq. U javob bermasa, avvalgidek DeepSeek'ning o'zi ishlaydi.",
      "OpenRouter qoldig'i va sarfi: <b>Hisob-kitob → AI hisoblari</b>.",
    ],
  },
  {
    id: "2026-12-11-student-self-name",
    title: "O'quvchi ismini o'zi tuzata oladi",
    items: [
      "O'quvchi ism-familiyasini xato yozgan bo'lsa, endi o'zi tuzatadi: ilovada Profil → Sozlamalar → <b>«O'zgartirish»</b>. Kim qaysi ismga o'zgartirgani sizga Telegram'da xabar bo'lib keladi.",
      "O'quvchi va ota-ona ilovasining foni yana oq/kulrang: yashil faqat tugma va belgilarda qoldi. Admin panel o'zgarmadi.",
    ],
  },
  {
    id: "2026-12-11-parent-phones-list",
    title: "Ota-ona raqamlarini ro'yxat bilan kiritish",
    items: [
      "Hamma ota-ona raqamini <b>bir yo'la</b> kiritasiz: O'quvchilar → «Ro'yxat bilan» → <b>«Ota-ona raqamlari»</b>. Excel faylni tanlang yoki ro'yxatni joylang. Avval kimga mos kelgani ko'rsatiladi, bir xil ismlilarni o'zingiz tanlaysiz.",
      "Yangi o'quvchi qo'shayotganda ota-ona raqamini ham darhol yozasiz.",
      "O'quvchi kartasining tepasida <b>ota-onasiga qo'ng'iroq</b> tugmasi bor.",
      "Notanish raqam qo'ng'iroq qilsa, O'quvchilar bo'limidagi qidiruvga yozing: ota-onasining raqami bo'yicha ham o'quvchi topiladi.",
    ],
  },
  {
    id: "2026-12-11-student-info",
    title: "O'quvchi ma'lumotlarini to'liq tahrirlash",
    items: [
      "O'quvchi kartasida ism yonida <b>«Tahrirlash»</b> tugmasi bor: ism, familiya va telefon shu yerda o'zgaradi.",
      "<b>Ota-ona raqamini</b> endi o'zingiz kiritasiz (o'quvchi → Ota-ona → «Raqam kiritish»), bosilsa qo'ng'iroq ochiladi. Davomat va natija xabarlari avvalgidek faqat botga ulangan ota-onaga boradi.",
      "Tug'ilgan sana, maktab, manzil va izoh ham yoziladi. Ularni faqat ustoz va yordamchilar ko'radi.",
      "Ilova va admin panel ochilayotganda platforma <b>logosi</b> chiqadi.",
    ],
  },
  {
    id: "2026-12-11-desktop-parent-profile",
    title: "Kompyuterda to'liq ekran, ota-onaga profil, tezroq ochilish",
    items: [
      "Telegram'ning kompyuter ilovasida platforma endi <b>to'liq ekranda</b> ochiladi (Telegram'ning yangi versiyasi kerak).",
      "Ota-ona ilovasida pastki menyu paydo bo'ldi: <b>Ustozga yozish, Farzandim, Profil</b>. Profilda barcha farzandlari ro'yxati bor.",
      "Admin panel birinchi ochilishda ikki barobar kam ma'lumot yuklaydi, kutish paytida bo'sh ekran o'rniga yuklanish belgisi chiqadi.",
    ],
  },
  {
    id: "2026-12-10-miniapp-brand-colors",
    title: "O'quvchi va ota-ona ilovasi yashil rangga o'tdi",
    items: [
      "Ilova foni endi admin paneldagi kabi <b>yashil</b>: oldin o'quvchining Telegram mavzusiga qarab ko'k yoki kulrang chiqardi. Tungi rejimda fon to'q yashil, mayda izohlar aniqroq o'qiladi.",
      "Admin panelda o'chirishni tasdiqlash savoli telefonda to'liq ko'rinadi: <b>«Ha» va «Yo'q»</b> ekrandan chiqib ketmaydi.",
    ],
  },
  {
    id: "2026-12-10-phone-inputs",
    title: "Telefonda yozish maydonlari qulaylashdi",
    items: [
      "Admin panelda yozish maydonlarining harflari telefonda kattaroq bo'ldi: iPhone'da maydonni bosganda sahifa o'zi kattalashib ketmasligi kerak.",
      "<b>O'quvchi → Sozlamalar</b>dagi bloklash sababi va o'chirishni tasdiqlash maydonlari telefonda siqilib qolmaydi.",
    ],
  },
  {
    id: "2026-12-10-view-switch",
    title: "Ilovani o'quvchi va ota-ona ko'zi bilan ko'rish",
    items: [
      "Telegram'da admin panel menyusining (☰) pastida <b>«Ilovani ko'rish»: O'quvchi / Ota-ona</b> tugmalari bor. Ilova tepasidagi <b>Admin</b> tugmasi panelga qaytaradi. Huquqlaringiz o'zgarmaydi.",
      "<b>Ota-ona</b> ko'rinishida istalgan o'quvchini ismi bo'yicha tanlaysiz va uning ota-onasi nimani ko'rishini ko'rasiz.",
    ],
  },
  {
    id: "2026-12-10-essay-zoom",
    title: "O'quvchi esse varog'ini kattalashtirib ko'radi",
    items: [
      "O'quvchi esse natijasida istalgan varoqni bosib <b>to'liq ekranda</b> ochadi va ikki barmoq bilan yoki + tugmasi bilan kattalashtiradi. Bot orqali yuborilgan esselarda ham, offline test esselarida ham ishlaydi.",
      "OpenAI hisobida ham taxminan <b>$1 qolganda</b> bir marta xabar keladi. Hisob to'g'ri chiqishi uchun to'ldirgach yangi qoldiqni <b>Hisob-kitob → AI hisoblari</b>da kiriting.",
    ],
  },
  {
    id: "2026-12-09-ai-balance-alerts",
    title: "AI hisobi haqida eslatmalar kamaydi",
    items: [
      "DeepSeek hisobi bo'yicha endi faqat ikki marta xabar keladi: <b>$1 qolganda</b> va <b>mablag' tugaganda</b>. Har kungi takroriy eslatmalar yo'q. Qoldiqni istalgan payt <b>Hisob-kitob → AI hisoblari</b>da ko'rasiz.",
    ],
  },
  {
    id: "2026-12-09-finance-expenses",
    title: "Hisob-kitob: chiqim nazorati va OpenAI qoldig'i",
    items: [
      "<b>Hisob-kitob → Umumiy</b> endi chiqimga qaratilgan: shu oy qancha ketdi, o'tgan oyga nisbatan ko'pmi-kammi, nimaga qancha (ulushi bilan). Kirim faqat esse tekshiruvi to'lovlari.",
      "<b>AI hisoblari</b>: OpenAI va Gemini kartasida qoldiqni to'g'ridan-to'g'ri kiritasiz (kabinetga havola bor). Keyin to'ldirishlar qo'shiladi, sarf ayriladi.",
    ],
  },
  {
    id: "2026-12-09-doc-camera",
    title: "Esse varog'ini suratga olish uchun kamera",
    items: [
      "Esse varog'ini qo'shganda endi <b>«Varoq» (kamera)</b> tugmasi to'g'ridan-to'g'ri kamerani ochadi: Android'da galereya ochilib qolmaydi. Galereyadan yuklash ham bor.",
      "Kamerada A4 ramka chiqadi va maslahat beradi: qorong'i bo'lsa, telefon qiyshiq bo'lsa aytadi. Ramka yashil bo'lganda suratga oling. Har suratni ko'rib, «Qayta olish» yoki «Qabul qilish» mumkin; bir necha varoqni ketma-ket olasiz.",
      "Offline esse, guruh essesi, esse kiritish oynasida va o'quvchilarning botidagi esse yuborishda ishlaydi.",
    ],
  },
  {
    id: "2026-12-09-finance",
    title: "Yangi bo'lim: Hisob-kitob",
    items: [
      "Menyuda <b>Tahlil → Hisob-kitob</b> (faqat sizga ko'rinadi): oyning kirimi, chiqimi va foydasi, oxirgi 6 oy diagrammasi.",
      "<b>Chiqimlar</b>: server, reklama, maosh, ijara, AI hisobini to'ldirish — so'mda yoki dollarda yozasiz. Dollar Markaziy bank kursida hisoblanadi.",
      "<b>AI hisoblari</b>: har bir AI (OpenAI, DeepSeek, Gemini) uchun qoldiq, bugun/7/30 kunlik sarf, qancha kunga yetishi. DeepSeek qoldig'i hisobdan avtomatik; OpenAI va Gemini uchun kabinetdagi qoldiqni bir marta kiriting.",
    ],
  },
  {
    id: "2026-12-09-telegram-inbox",
    title: "«Xabarlar» endi Telegram'dek",
    items: [
      "<b>Xabarlar</b> bo'limi Telegram ko'rinishida: chapda hamma suhbatlar, o'ngda chat.",
      "Har bir odamning chatida botdagi butun jarayon: u yozgani, bot yuborgani (🤖), ilovadagi ishlari — esse yubordi, test ishladi, dars ochdi, to'lov cheki — o'tmishdagilari ham.",
      "<b>⚠️ Muammolar</b> filtri: botni bloklaganlar, yetkazilmagan xabarlar, AI xatolari, botning «hozir bo'lmadi» javoblari. Qizil belgi bilan ko'rinadi.",
    ],
  },
  {
    id: "2026-12-09-group-essay-daily",
    title: "Guruh o'quvchilari to'lov kechiksa ham esse tekshirtira oladi",
    items: [
      "Guruhga biriktirilgan o'quvchi to'lovi kechikkan bo'lsa ham botda <b>kuniga 1 ta</b> esseni AI'ga tekshirtira oladi (avval faqat bir marta mumkin edi).",
      "Online va guruhsiz o'quvchilar uchun hech narsa o'zgarmadi. Siz «yopiq» qilgan o'quvchiga bu imtiyoz berilmaydi. To'lovi joyida o'quvchilar avvalgidek kuniga 2 ta.",
    ],
  },
  {
    id: "2026-12-09-bot-mirror",
    title: "«Xabarlar» — botdagi hamma jarayon bir joyda",
    items: [
      "<b>Xabarlar</b> bo'limida endi har bir ota-ona va o'quvchi bilan botning butun yozishmasi ko'rinadi: bot yuborgan davomat, natija, e'lonlar (🤖 belgisi bilan), odam bosgan /start, raqam ulashish va hokazo.",
      "<b>Yangi xabar</b> tugmasi: istalgan ota-ona yoki o'quvchini (ism, telefon yoki farzand ismi bo'yicha) topib, botdan yozing.",
      "Ota-onalar ilovasida endi e'lon qilinmagan test ham «Tekshirilmoqda» bo'lib, AI tekshirgan esselar esa «AI taxmini · ustoz hali ko'rmagan» yorlig'i bilan ko'rinadi. Test natijalari siz <b>Offline testlar</b>da «Xabar yuborish»ni bosgandan keyin ochiladi.",
    ],
  },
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
