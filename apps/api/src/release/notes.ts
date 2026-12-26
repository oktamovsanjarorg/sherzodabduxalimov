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
    id: "2026-12-26-yangi-korinish",
    title: "Panel va ilovalar yangilandi",
    items: [
      "<b>Toʻlov</b>: «falon kuni toʻlayman» degan oʻquvchiga kun belgilaysiz, ungacha eslatma bormaydi. Oylik tushumga boshqa oyning puli qoʻshilmaydi.",
      "<b>Oʻquvchilar</b>: guruhga bitta havola yoki QR kod yuborasiz. Telefoni roʻyxatda bor oʻquvchi oʻzi qoʻshiladi, qolganini siz tasdiqlaysiz.",
      "<b>Oʻquvchi sahifasi</b>: qarzi, natijalari va ota-onasiga qoʻngʻiroq bir joyda.",
      "<b>Xabarlar</b>: eʼlonlar ham shu yerda. Faqat qarzdorlarga yuborsa ham boʻladi, nechta kishiga borishi oldindan koʻrinadi.",
      "<b>Bugun</b>, <b>Baholash</b>, <b>Testlar</b>, <b>Statistika</b>: sahifalar qisqardi, kerakli ish tepada turadi.",
      "<b>Ota-ona ilovasi</b>: toʻlov muddati oʻtsa, qancha toʻlash kerakligi eng tepada chiqadi, karta raqami bir bosishda.",
      "<b>Oʻquvchi ilovasi</b>: darslar va testlar endi <b>Mashq</b> boʻlimida. Testni darsni koʻrmasdan ham ishlasa boʻladi.",
    ],
  },
  {
    id: "2026-12-21-sinov-ikki-qism",
    title: "Sinov: test natijasini yozma ishni kutmasdan yuborasiz",
    items: [
      "<b>Testlar</b> boʻlimida sinovni oching, «Natijani yuborish» kartasida endi ikki tugma bor. <b>Test natijasini yuborish</b>: test qismi oʻquvchi va ota-onalarga darhol boradi, yozma ishlar tekshirilmagan boʻlsa ham.",
      "Yozma ishlar baholangach, <b>Umumiy natijani yuborish</b>ni bosasiz. Ungacha oʻquvchi yozma ish balini koʻrmaydi. Hammasi baholanishini kutish shart emas: qolganlariga keyin yuborasiz.",
      "Har qism har oʻquvchiga bir marta boradi: tugma qayta bosilsa ham xabar takrorlanmaydi.",
    ],
  },
  {
    id: "2026-12-20-yangi-panel",
    title: "Panel yangilandi: menyu boshqacha joylashgan",
    items: [
      "Asosiy menyu: <b>Bugun</b>, <b>Davomat</b>, <b>Baholash</b>, <b>Toʻlov</b>, <b>Oʻquvchilar</b>. «Esselar» endi <b>Baholash</b>, «Offline testlar» endi <b>Testlar</b>. Qolgan boʻlimlar telefonda tepadagi ☰ ichida, kompyuterda chapdagi menyuda va «Sozlamalar»da.",
      "<b>Davomat</b>: bitta tugma ham saqlaydi, ham ota-onalarga yuboradi. <b>Toʻlov</b>: qarzdorlar birinchi, kelgan cheklar doim tepada. Guruh oʻquvchisi endi oylik toʻlov chekini ilovadan yubora oladi.",
      "Oʻquvchi va ota-ona ilovasi ham yangi koʻrinishda. Eski havolalar va botdagi eski tugmalar ishlayveradi.",
    ],
  },
  {
    id: "2026-12-19-sinov",
    title: "Sinov: 4 qadam bitta sahifada",
    items: [
      "<b>Testlar</b> boʻlimida sinov sahifasi tepasida 4 qadam: fayl, ismlar, yozma ish, eʼlon. Har birining tagida nima qolgani yozilgan.",
      "<b>Ismlarni bogʻlash</b>: topilmagan ismlar birma-bir ochiladi. Kompyuterda <b>1</b> bogʻlash, <b>2</b> yangi oʻquvchi qoʻshish, <b>3</b> roʻyxatda yoʻq (begona: sinovga tashqaridan kelgan odam, xabar bormaydi).",
      "<b>Eʼlon qilish</b> tugmasi nechta yozma ish baholanmaganini aytadi va kimga xabar borishi oldindan koʻrinadi. Yozma ishda AI taklifi har sinovda alohida yoqiladi, taxminiy narxi koʻrinadi.",
    ],
  },
  {
    id: "2026-12-19-grading",
    title: "Baholash: bitta navbat, bitta ekran",
    items: [
      "<b>Baholash</b> boʻlimida endi hamma esse bitta roʻyxatda: sinov yozma ishi, guruh essesi, ustozga yuborilgan va ilovadagi esselar. <b>Navbatdan boshlash</b> eng eskisini ochadi, <b>Saqlash va keyingisi</b> keyingisiga oʻtkazadi.",
      "Bir esseni ikki xodim ochsa, roʻyxatda <b>«Kim oldi»</b> chiqadi: ochilgan ish 10 daqiqa band turadi. Yarim toʻldirilgan baho sahifa yangilansa ham saqlanib qoladi.",
      "AI taklifi uzuq ramkada (qalamda), siz bosgan baho toʻla rangda. Kompyuterda klaviatura: <b>Tab</b> keyingi band, <b>0 1 2</b> ball, <b>Ctrl+Enter</b> saqlash. Yangi qogʻoz sinovlarda AI taklifi standart oʻchiq: kerak boʻlsa sinov sozlamasidan yoqasiz.",
    ],
  },
  {
    id: "2026-12-18-view-as",
    title: "Koʻrish rejimi: ilovani oʻquvchi koʻzi bilan",
    items: [
      "<b>Boshqaruv → Koʻrish rejimi</b> (faqat ega): oʻquvchi yoki ota-onani qidirib, ularning ilovasini <b>aynan oʻzi koʻrgandek</b> ochasiz. Xato yoki shikoyat boʻlsa, oʻquvchi nimani koʻrayotganini haqiqiy holida koʻrasiz.",
      "<b>Faqat koʻrish</b>: test topshirish, esse, toʻlov, xabar yuborish bloklangan, oʻquvchiga hech narsa bormaydi. Tepada «👁 Koʻrish rejimi» tasmasi turadi, 25 daqiqada oʻzi yopiladi, har ochilish yozib boriladi.",
    ],
  },
  {
    id: "2026-12-18-excel-to-bot",
    title: "Excel yuklash: botga ham keladi",
    items: [
      "<b>Offline testlar → Natijalar → Excel</b> va <b>Oʻquvchilar → «Hamma maʼlumot Excel»</b> tugmalari endi faylni yuklab olish bilan birga <b>shu botga, sizning chatingizga ham</b> yuboradi (toʻgʻri fayl nomi bilan). Yuklash tugagach «Botga ham yuborildi ✅» chiqadi.",
      "Telefon va Edgeʼda yuklash ishonchliroq boʻldi. Fayl 20 MB dan katta boʻlsa botga yuborilmaydi, faqat yuklanadi.",
    ],
  },
  {
    id: "2026-12-14-external-key-edit",
    title: "Offline test: kalitni keyin tuzatish",
    items: [
      "<b>Offline testlar → test → «Kalitni tahrirlash»</b>: savol kalitini oʻzgartirish yoki savolni bekor qilish mumkin. Test bali qayta hisoblanadi, kiritilgan esse ballari saqlanadi, oʻquvchilarga xabar bormaydi.",
      "<b>«Natijalarni import qilish»</b>da «Qaysi testga» tanlansa, fayl nomi boshqacha boʻlsa ham oʻsha test yangilanadi, esse yoʻqolmaydi.",
      "Bir test ikki marta yuklanib qolsa, <b>«Takror testni birlashtirish»</b> bilan essalar bitta testga yigʻiladi.",
    ],
  },
  {
    id: "2026-12-14-external-regrade",
    title: "Offline Milliy testni qayta hisoblash",
    items: [
      "<b>Offline testlar → test → «Qayta hisoblash»</b>: test bali yangi formula bilan (oddiy foizdan past emas), umumiy ball esa kiritilgan esse ballari bilan qayta hisoblanadi.",
      "Hech kimning bali pasaymaydi, oʻquvchilarga xabar bormaydi. Esse ballarini kiritib boʻlgach bir marta bosing.",
    ],
  },
  {
    id: "2026-12-14-milliy-softer-scores",
    title: "Milliy sertifikat bali: oddiy foizdan past chiqmaydi",
    items: [
      "Ball hisoblash yangilandi: endi <b>hech kimning bali oddiy foizdan past chiqmaydi</b>. Qiyin savollarni yechgan oʻquvchi baribir qoʻshimcha ball oladi.",
      "Test topshirilgan paytdagi ball saqlanadi: keyin boshqa oʻquvchilar natijasi qoʻshilganda <b>ball pasaymaydi</b>.",
    ],
  },
  {
    id: "2026-12-14-admin-mobile-fit",
    title: "Panel telefonda qulayroq",
    items: [
      "<b>Offline testlar</b> natijalarida «Karta», «Rasm» va «Bogʻlash» tugmalari endi ekranga toʻliq sigʻadi, ism yonida foiz, ostida ballar koʻrinadi.",
      "Sahifa tepasidagi tugmalar (masalan <b>Oʻquvchilar</b>da «Excelʼga yuklash», «Guruhlar», «Oʻquvchi qoʻshish») telefonda yashirinib qolmaydi: sigʻmasa keyingi qatorga oʻtadi. Guruhlar qatori yonga surilishi chetdagi xiralikdan bilinadi.",
    ],
  },
  {
    id: "2026-12-14-merge-telegram-duplicate",
    title: "Bitta oʻquvchining ikki Telegram hisobini birlashtirish",
    items: [
      "Oʻquvchi ikki xil telefondan (ikki Telegram hisobidan) kirgan boʻlsa, natijasi bir hisobda, ota-onasi esa boshqasida qolib ketardi. Endi <b>Oʻquvchi → Sozlamalar → Ikkinchi Telegram hisobini qoʻshish</b>da ikkinchi hisobni tanlang: natijalar, davomat, toʻlovlar va ota-onalar bitta hisobga oʻtadi.",
    ],
  },
  {
    id: "2026-12-12-desktop-fullscreen-fix",
    title: "Kompyuterdagi Telegramʼda kattalashtirish tugmasi ishlaydi",
    items: [
      "Telegram Desktopʼda ilovani ochganda yuqoridagi <b>kattalashtirish / kichraytirish</b> tugmasi va <b>F11</b> endi ishlaydi. Oldin Telegram buyruqni qabul qilmayotgan edi.",
    ],
  },
  {
    id: "2026-12-12-gpt-only",
    title: "AI endi faqat GPTʼda",
    items: [
      "Esse tekshiruvi va toʻlovlar boʻyicha AI xulosa endi faqat <b>GPT</b>da. OpenRouter uzildi, DeepSeek vaqtincha oʻchirildi (kerak boʻlsa qayta yoqiladi).",
      "<b>Hisob-kitob → AI hisoblari</b>da ishlatilmayotgan hisoblar koʻrinmaydi.",
    ],
  },
  {
    id: "2026-12-12-window-and-month-pay",
    title: "Oynani oʻzingiz kattalashtirasiz; toʻlov aynan tanlangan oyga yoziladi",
    items: [
      "Kompyuterda yuqorida <b>kattalashtirish / kichraytirish</b> tugmasi bor (klaviaturada <b>F11</b>). Ilova oynani oʻzi oʻzgartirmaydi.",
      "Oʻquvchi sahifasida oy yonidagi «Toʻladi» endi <b>aynan oʻsha oyni</b> ochadi. Oldin noyabrni bossangiz ham keyingi oy qoʻyilib ketardi.",
      "Davr hali boshlanmagan boʻlsa, oyna ogohlantiradi. Oldindan yozilgan toʻlovlar oʻquvchi sahifasida koʻrinadi, xato boʻlsa «Qaytarish» bilan olib tashlaysiz.",
    ],
  },
  {
    id: "2026-12-11-payment-truth",
    title: "Toʻlovlar: endi hamma sahifada bir xil va aniq",
    items: [
      "<b>Qarzdor</b> — toʻlov kunidan 5 kun oʻtib ham toʻlamagan oʻquvchi. Yangi kelgan va davri endi tugaganlar «Kutilmoqda» boʻlib alohida turadi. Toʻlovlar, Tahlil va Statistikada son bir xil.",
      "Bepul oʻqiydiganga endi 1 soʻm yozish shart emas: Toʻlovlar → Offline → oʻquvchi yonidagi <b>«Narxi» → «Bepul»</b>. Chegirma narxi ham shu yerda. Bepul oʻquvchi qarzdorlarga qoʻshilmaydi, unga eslatma bormaydi.",
      "Eslatmadan oldin <b>kimlarga borishi koʻrinadi</b>: keraksizini belgidan chiqarasiz.",
      "<b>«Shu oyda qoʻlga tushdi»</b> — pul olingan kun boʻyicha haqiqiy tushum. Pulni oldinroq olgan boʻlsangiz, «Pul olingan kun»ni toʻgʻrilab kiriting.",
      "Iltimos, har guruhda <b>«Qarzdor»</b> va <b>«Sanasi yoʻq»</b> roʻyxatini bir marta koʻrib chiqing: toʻlaganlarni kiriting, bepullarini belgilang, ketganlarini guruhdan chiqaring.",
    ],
  },
  {
    id: "2026-12-11-desktop-window",
    title: "Kompyuterda ilova yana oddiy oynada ochiladi",
    items: [
      "Telegramʼning kompyuter ilovasida platforma endi <b>oʻzi toʻliq ekranga oʻtmaydi</b>: avvalgidek alohida oynada ochiladi, yoniga boshqa oynalarni qoʻyib ishlasa boʻladi.",
    ],
  },
  {
    id: "2026-12-11-openrouter",
    title: "AI esse tekshiruvi arzonroq hisobga ulandi",
    items: [
      "Esse taqrizini yozadigan DeepSeek modeli endi avval <b>OpenRouter</b> orqali ishlaydi: narxi pastroq. U javob bermasa, avvalgidek DeepSeekʼning oʻzi ishlaydi.",
      "OpenRouter qoldigʻi va sarfi: <b>Hisob-kitob → AI hisoblari</b>.",
    ],
  },
  {
    id: "2026-12-11-student-self-name",
    title: "Oʻquvchi ismini oʻzi tuzata oladi",
    items: [
      "Oʻquvchi ism-familiyasini xato yozgan boʻlsa, endi oʻzi tuzatadi: ilovada Profil → Sozlamalar → <b>«Oʻzgartirish»</b>. Kim qaysi ismga oʻzgartirgani sizga Telegramʼda xabar boʻlib keladi.",
      "Oʻquvchi va ota-ona ilovasining foni yana oq/kulrang: yashil faqat tugma va belgilarda qoldi. Admin panel oʻzgarmadi.",
    ],
  },
  {
    id: "2026-12-11-parent-phones-list",
    title: "Ota-ona raqamlarini roʻyxat bilan kiritish",
    items: [
      "Hamma ota-ona raqamini <b>bir yoʻla</b> kiritasiz: Oʻquvchilar → «Roʻyxat bilan» → <b>«Ota-ona raqamlari»</b>. Excel faylni tanlang yoki roʻyxatni joylang. Avval kimga mos kelgani koʻrsatiladi, bir xil ismlilarni oʻzingiz tanlaysiz.",
      "Yangi oʻquvchi qoʻshayotganda ota-ona raqamini ham darhol yozasiz.",
      "Oʻquvchi kartasining tepasida <b>ota-onasiga qoʻngʻiroq</b> tugmasi bor.",
      "Notanish raqam qoʻngʻiroq qilsa, Oʻquvchilar boʻlimidagi qidiruvga yozing: ota-onasining raqami boʻyicha ham oʻquvchi topiladi.",
    ],
  },
  {
    id: "2026-12-11-student-info",
    title: "Oʻquvchi maʼlumotlarini toʻliq tahrirlash",
    items: [
      "Oʻquvchi kartasida ism yonida <b>«Tahrirlash»</b> tugmasi bor: ism, familiya va telefon shu yerda oʻzgaradi.",
      "<b>Ota-ona raqamini</b> endi oʻzingiz kiritasiz (oʻquvchi → Ota-ona → «Raqam kiritish»), bosilsa qoʻngʻiroq ochiladi. Davomat va natija xabarlari avvalgidek faqat botga ulangan ota-onaga boradi.",
      "Tugʻilgan sana, maktab, manzil va izoh ham yoziladi. Ularni faqat ustoz va yordamchilar koʻradi.",
      "Ilova va admin panel ochilayotganda platforma <b>logosi</b> chiqadi.",
    ],
  },
  {
    id: "2026-12-11-desktop-parent-profile",
    title: "Kompyuterda toʻliq ekran, ota-onaga profil, tezroq ochilish",
    items: [
      "Telegramʼning kompyuter ilovasida platforma endi <b>toʻliq ekranda</b> ochiladi (Telegramʼning yangi versiyasi kerak).",
      "Ota-ona ilovasida pastki menyu paydo boʻldi: <b>Ustozga yozish, Farzandim, Profil</b>. Profilda barcha farzandlari roʻyxati bor.",
      "Admin panel birinchi ochilishda ikki barobar kam maʼlumot yuklaydi, kutish paytida boʻsh ekran oʻrniga yuklanish belgisi chiqadi.",
    ],
  },
  {
    id: "2026-12-10-miniapp-brand-colors",
    title: "Oʻquvchi va ota-ona ilovasi yashil rangga oʻtdi",
    items: [
      "Ilova foni endi admin paneldagi kabi <b>yashil</b>: oldin oʻquvchining Telegram mavzusiga qarab koʻk yoki kulrang chiqardi. Tungi rejimda fon toʻq yashil, mayda izohlar aniqroq oʻqiladi.",
      "Admin panelda oʻchirishni tasdiqlash savoli telefonda toʻliq koʻrinadi: <b>«Ha» va «Yoʻq»</b> ekrandan chiqib ketmaydi.",
    ],
  },
  {
    id: "2026-12-10-phone-inputs",
    title: "Telefonda yozish maydonlari qulaylashdi",
    items: [
      "Admin panelda yozish maydonlarining harflari telefonda kattaroq boʻldi: iPhoneʼda maydonni bosganda sahifa oʻzi kattalashib ketmasligi kerak.",
      "<b>Oʻquvchi → Sozlamalar</b>dagi bloklash sababi va oʻchirishni tasdiqlash maydonlari telefonda siqilib qolmaydi.",
    ],
  },
  {
    id: "2026-12-10-view-switch",
    title: "Ilovani oʻquvchi va ota-ona koʻzi bilan koʻrish",
    items: [
      "Telegramʼda admin panel menyusining (☰) pastida <b>«Ilovani koʻrish»: Oʻquvchi / Ota-ona</b> tugmalari bor. Ilova tepasidagi <b>Admin</b> tugmasi panelga qaytaradi. Huquqlaringiz oʻzgarmaydi.",
      "<b>Ota-ona</b> koʻrinishida istalgan oʻquvchini ismi boʻyicha tanlaysiz va uning ota-onasi nimani koʻrishini koʻrasiz.",
    ],
  },
  {
    id: "2026-12-10-essay-zoom",
    title: "Oʻquvchi esse varogʻini kattalashtirib koʻradi",
    items: [
      "Oʻquvchi esse natijasida istalgan varoqni bosib <b>toʻliq ekranda</b> ochadi va ikki barmoq bilan yoki + tugmasi bilan kattalashtiradi. Bot orqali yuborilgan esselarda ham, offline test esselarida ham ishlaydi.",
      "OpenAI hisobida ham taxminan <b>$1 qolganda</b> bir marta xabar keladi. Hisob toʻgʻri chiqishi uchun toʻldirgach yangi qoldiqni <b>Hisob-kitob → AI hisoblari</b>da kiriting.",
    ],
  },
  {
    id: "2026-12-09-ai-balance-alerts",
    title: "AI hisobi haqida eslatmalar kamaydi",
    items: [
      "DeepSeek hisobi boʻyicha endi faqat ikki marta xabar keladi: <b>$1 qolganda</b> va <b>mablagʻ tugaganda</b>. Har kungi takroriy eslatmalar yoʻq. Qoldiqni istalgan payt <b>Hisob-kitob → AI hisoblari</b>da koʻrasiz.",
    ],
  },
  {
    id: "2026-12-09-finance-expenses",
    title: "Hisob-kitob: chiqim nazorati va OpenAI qoldigʻi",
    items: [
      "<b>Hisob-kitob → Umumiy</b> endi chiqimga qaratilgan: shu oy qancha ketdi, oʻtgan oyga nisbatan koʻpmi-kammi, nimaga qancha (ulushi bilan). Kirim faqat esse tekshiruvi toʻlovlari.",
      "<b>AI hisoblari</b>: OpenAI va Gemini kartasida qoldiqni toʻgʻridan-toʻgʻri kiritasiz (kabinetga havola bor). Keyin toʻldirishlar qoʻshiladi, sarf ayriladi.",
    ],
  },
  {
    id: "2026-12-09-doc-camera",
    title: "Esse varogʻini suratga olish uchun kamera",
    items: [
      "Esse varogʻini qoʻshganda endi <b>«Varoq» (kamera)</b> tugmasi toʻgʻridan-toʻgʻri kamerani ochadi: Androidʼda galereya ochilib qolmaydi. Galereyadan yuklash ham bor.",
      "Kamerada A4 ramka chiqadi va maslahat beradi: qorongʻi boʻlsa, telefon qiyshiq boʻlsa aytadi. Ramka yashil boʻlganda suratga oling. Har suratni koʻrib, «Qayta olish» yoki «Qabul qilish» mumkin; bir necha varoqni ketma-ket olasiz.",
      "Offline esse, guruh essesi, esse kiritish oynasida va oʻquvchilarning botidagi esse yuborishda ishlaydi.",
    ],
  },
  {
    id: "2026-12-09-finance",
    title: "Yangi boʻlim: Hisob-kitob",
    items: [
      "Menyuda <b>Tahlil → Hisob-kitob</b> (faqat sizga koʻrinadi): oyning kirimi, chiqimi va foydasi, oxirgi 6 oy diagrammasi.",
      "<b>Chiqimlar</b>: server, reklama, maosh, ijara, AI hisobini toʻldirish — soʻmda yoki dollarda yozasiz. Dollar Markaziy bank kursida hisoblanadi.",
      "<b>AI hisoblari</b>: har bir AI (OpenAI, DeepSeek, Gemini) uchun qoldiq, bugun/7/30 kunlik sarf, qancha kunga yetishi. DeepSeek qoldigʻi hisobdan avtomatik; OpenAI va Gemini uchun kabinetdagi qoldiqni bir marta kiriting.",
    ],
  },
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
