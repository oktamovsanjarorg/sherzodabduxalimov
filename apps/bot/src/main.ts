import { Agent } from "node:https";
import { studentNameInput } from "@onatili/shared";
import { internalKey } from "@onatili/shared/server";
import { Bot, type Context, InlineKeyboard, Keyboard } from "grammy";
import { registerAbsence } from "./absence";
import { groupPhoneReply, type JoinOutcome, startGroupInvite } from "./group-invite";
import { registerInbox } from "./inbox";
import { registerTypedPhone } from "./typed-phone";
import { esc, fromOf } from "./util";
import { registerMirror } from "./mirror";
import { registerStaff } from "./staff";

// Serverda IPv6 ishlamaydi (ENETUNREACH), standart ulanish esa ETIMEDOUT bilan osilib qoladi.
// Shuning uchun Telegram API'ga faqat IPv4 orqali ulanamiz.
const ipv4Agent = new Agent({ keepAlive: true, family: 4 });

const token = process.env.BOT_TOKEN;
const miniAppUrl = process.env.MINIAPP_URL;
if (!token) throw new Error("BOT_TOKEN kerak");
if (!miniAppUrl?.startsWith("https://")) throw new Error("MINIAPP_URL https:// bilan boshlanishi kerak");

const apiUrl = (process.env.API_INTERNAL_URL ?? "http://127.0.0.1:4100/api").replace(/\/$/, "");
const bot = new Bot(token, { client: { baseFetchConfig: { agent: ipv4Agent } } });

// Botning har bir jarayoni ustozning «Xabarlar» bo'limida ko'rinsin: boshqa ishlovchilardan OLDIN ulanadi
registerMirror(bot, (path, body) => internal(path, body));

const openAppKeyboard = () => new InlineKeyboard().webApp("📚 Ilovani ochish", miniAppUrl);

// ---------------- Ota-onani ulash ----------------

const contactKeyboard = (text: string) => new Keyboard().requestContact(text).resized().oneTime();

async function internal<T>(path: string, body: object): Promise<T> {
  const res = await fetch(`${apiUrl}/internal/${path}`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-internal-key": internalKey(token!) },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) throw new Error(`API ${res.status}`);
  return (await res.json()) as T;
}

bot.command("start", async (ctx) => {
  const payload = ctx.match?.trim() ?? "";
  if (ctx.chat.type !== "private" || !ctx.from) return;

  // Ota-ona: o'quvchi yuborgan havola orqali keldi
  const m = /^p_([0-9A-Fa-f]{8})$/.exec(payload);
  if (m) {
    // Kod bazada saqlanadi: bot qayta ishga tushsa (har deploy) ham ota-ona keyinroq raqam ulashishi mumkin
    let status: string;
    try {
      ({ status } = await internal<{ status: string }>("parent-pending", { from: fromOf(ctx.from), code: m[1] }));
    } catch (e) {
      console.error("parent-pending:", redact(e));
      await ctx.reply("Hozir ulab boʻlmadi, birozdan keyin havolani qayta oching.");
      return;
    }
    if (status === "self") {
      await ctx.reply("Bu sizning shaxsiy havolangiz. Uni ota-onangizga yuboring: ular bosib, oʻz raqamini ulashadi.", { reply_markup: openAppKeyboard() });
      return;
    }
    if (status !== "ok") {
      await ctx.reply("Havola notoʻgʻri yoki eskirgan. Farzandingizdan havolani qayta yuborishini soʻrang.");
      return;
    }
    await ctx.reply(
      "Assalomu alaykum! 👋\n\nFarzandingiz sizni ota-onasi sifatida ulamoqchi. Ulangandan keyin farzandingizning darsdagi davomati haqidagi xabarlar shu yerga keladi.\n\n" +
        "Tasdiqlash uchun pastdagi tugma orqali <b>oʻz telefon raqamingizni</b> ulashing. Ustoz yoki yordamchi raqamingizni tekshirib tasdiqlaydi.",
      { parse_mode: "HTML", reply_markup: contactKeyboard("📱 Raqamni ulashish") },
    );
    return;
  }

  // O'quvchi: ustoz qo'lda kiritgan, shaxsiy havola orqali keldi
  const sm = /^s_([A-Za-z0-9_-]{6,16})$/.exec(payload);
  if (sm) {
    try {
      const r = await internal<{ status: string; name?: string; groupName?: string }>("claim-student", { code: sm[1], from: fromOf(ctx.from) });
      const msg: Record<string, string> = {
        claimed: `✅ Xush kelibsiz, <b>${esc(r.name ?? "")}</b>!${r.groupName ? ` Siz <b>${esc(r.groupName)}</b> guruhidasiz.` : ""}\n\nIlovani oching: darslar, testlar va natijalaringiz shu yerda.`,
        used: "Bu havola boshqa Telegram hisobiga bogʻlangan. Xato boʻlsa, ustozga yozing.",
        busy: `Bu Telegramʼga <b>${esc(r.name ?? "")}</b> ulangan. Har bir oʻquvchi havolani oʻz Telegramʼidan ochishi kerak. Xato boʻlsa, ustozga yozing.`,
        staff: "Siz xodimsiz: bu havola oʻquvchi uchun.",
        parent: "Siz ota-ona sifatida ulangansiz: bu havola oʻquvchi uchun. Uni farzandingizga yuboring.",
        invalid: "Havola eskirgan. Ustozdan yangisini soʻrang.",
      };
      await ctx.reply(msg[r.status] ?? msg.invalid, { parse_mode: "HTML", reply_markup: r.status === "claimed" ? openAppKeyboard() : undefined });
    } catch (e) {
      console.error("claim-student:", redact(e));
      await ctx.reply("Hozir bogʻlab boʻlmadi, birozdan keyin havolani qayta bosing.");
    }
    return;
  }

  // O'quvchi: guruh havolasi yoki QR orqali keldi
  if (payload.startsWith("g_")) {
    const reply = await startGroupInvite(payload, fromOf(ctx.from), internal, (e) => redact(e));
    await ctx.reply(reply.text, {
      parse_mode: "HTML",
      reply_markup: reply.askPhone ? contactKeyboard("📱 Raqamni ulashish") : reply.openApp ? openAppKeyboard() : undefined,
    });
    return;
  }

  // O'quvchi: o'z raqamini ulashish (Mini App'dan zaxira yo'l)
  if (payload === "phone") {
    await ctx.reply("Telefon raqamingizni ulashish uchun pastdagi tugmani bosing 👇", {
      reply_markup: contactKeyboard("📱 Raqamimni ulashish"),
    });
    return;
  }

  // Botga kirgan har bir kishi admin panelda ko'rinadi. Xato bo'lsa ham salomlashuv chiqadi
  const visit = await internal<{ needsName?: boolean; role?: string }>("visit", fromOf(ctx.from)).catch((e) => {
    console.error("visit:", redact(e));
    return { needsName: false, role: undefined };
  });
  // Ism-familiyasi hali yo'q: darhol so'raymiz. Ota-onalar botga faqat farzandining havolasi orqali keladi, ularga bu yerda izoh kerak emas
  if (visit.needsName) {
    nameFlow.set(ctx.from.id, { at: Date.now() });
    await ctx.reply(
      "Assalomu alaykum! 👋\n\nUstoz sizni tanishi uchun <b>ism va familiyangizni</b> yozing, hujjatdagidek.\n\nMasalan: <i>Dilnura Allayarova</i>",
      {
        parse_mode: "HTML",
      },
    );
    return;
  }

  const name = ctx.from?.first_name ?? "";
  if (visit.role === "PARENT") {
    await ctx.reply(
      `Assalomu alaykum, ${esc(name)}!\n\nFarzandingizning davomati, test va esse natijalari, toʻlovlari — ilovada.\n\n` +
        "💬 Ustozga savolingiz boʻlsa, shu yerga yozing (matn, rasm yoki ovozli xabar): xabaringiz ustozga yetadi, javob shu chatga keladi.",
      { parse_mode: "HTML", reply_markup: new InlineKeyboard().webApp("👨‍👩‍👦 Farzandim", miniAppUrl) },
    );
    return;
  }
  await ctx.reply(
    `Assalomu alaykum, ${name}!\n\n` +
      "Ona tili va adabiyot boʻyicha darslar, mavzulashtirilgan testlar va milliy sertifikat " +
      "formatidagi mock imtihonlar shu yerda.\n\nBoshlash uchun pastdagi tugmani bosing 👇",
    { reply_markup: openAppKeyboard() },
  );
});

// Admin panelga kirish: faqat xodimlar uchun, faqat shaxsiy chatda. Havola 5 daqiqa amal qiladi va bir marta ishlaydi.
bot.command("admin", async (ctx) => {
  if (ctx.chat.type !== "private" || !ctx.from) return;
  try {
    const { url } = await internal<{ url: string | null }>("admin-login-link", fromOf(ctx.from));
    if (!url) {
      await ctx.reply("Admin panel faqat ustoz va yordamchilar uchun.");
      return;
    }
    await ctx.reply("🔐 Admin panelga kirish havolasi.\n\nHavola 5 daqiqa amal qiladi va faqat bir marta ishlaydi. Uni hech kimga yubormang.", {
      reply_markup: new InlineKeyboard().url("Admin panelni ochish", url),
    });
  } catch (e) {
    console.error("admin link:", redact(e));
    await ctx.reply("Hozir havola yaratib boʻlmadi, birozdan keyin urinib koʻring.");
  }
});

// Kontakt keldi: ota-ona ulanishi yoki foydalanuvchining o'z raqami
bot.on("message:contact", async (ctx) => {
  const c = ctx.message.contact;
  const from = ctx.from;
  const done = { reply_markup: { remove_keyboard: true as const } };
  // Faqat o'z kontakti: boshqaning kontaktini forward qilish qabul qilinmaydi
  if (!c.user_id || c.user_id !== from.id) {
    await ctx.reply("Iltimos, boshqa odamning kontaktini emas, pastdagi tugma orqali oʻz raqamingizni ulashing.");
    return;
  }
  try {
    const pending = await internal<{ code: string | null; expired?: boolean }>("parent-pending/take", { telegramId: from.id });
    if (pending.expired) {
      await ctx.reply("Havola muddati oʻtgan (24 soat). Farzandingizdan havolani qayta yuborishini soʻrang va uni qaytadan oching.", done);
      return;
    }
    if (pending.code) {
      const r = await internal<{ status: string; studentName?: string; linkStatus?: string }>("parent-link", {
        code: pending.code,
        from: fromOf(from),
        contact: { phone_number: c.phone_number, user_id: c.user_id },
      });
      const msg: Record<string, string> = {
        created: `✅ Soʻrov yuborildi. Siz <b>${esc(r.studentName ?? "")}</b>ning ota-onasi sifatida ulanyapsiz.

Ustoz yoki yordamchi tasdiqlagach, sizga xabar keladi.`,
        exists:
          r.linkStatus === "APPROVED" ? "Siz allaqachon ulangansiz va tasdiqlangansiz ✅" : "Soʻrovingiz allaqachon yuborilgan, tasdiqlanishini kuting ⏳",
        invalid_code: "Havola notoʻgʻri yoki eskirgan. Farzandingizdan havolani qayta yuborishini soʻrang.",
        self: "Bu sizning shaxsiy havolangiz. Uni ota-onangizga yuboring: oʻzingizni ulab boʻlmaydi.",
        limit: "Bu oʻquvchiga allaqachon 2 ta ota-ona ulangan.",
        rejected_before: "Avvalgi soʻrovingiz rad etilgan. Savollar boʻlsa, ustozga murojaat qiling.",
        not_own_contact: "Iltimos, oʻz raqamingizni ulashing.",
        is_student: "Siz oʻquvchi sifatida roʻyxatdasiz, shuning uchun ota-ona boʻla olmaysiz. Bu havolani ota-onangizga yuboring.",
      };
      await ctx.reply(msg[r.status] ?? "Xatolik yuz berdi", { parse_mode: "HTML", ...done });
      return;
    }
    const r = await internal<{ status: string; join?: JoinOutcome }>("user-phone", {
      from: fromOf(from),
      contact: { phone_number: c.phone_number, user_id: c.user_id },
    });
    if (r.join) {
      const { text, openApp } = groupPhoneReply(r.join);
      if (r.join.status === "review" && r.join.needsName) nameFlow.set(from.id, { at: Date.now() });
      await ctx.reply(text, { parse_mode: "HTML", reply_markup: openApp ? openAppKeyboard() : done.reply_markup });
      return;
    }
    const ok = r.status === "saved" || r.status === "merged";
    const text =
      r.status === "merged"
        ? "✅ Raqamingiz saqlandi. Ustoz sizni roʻyxatga kiritgan ekan: guruhingiz, davomat va toʻlovlaringiz hisobingizga bogʻlandi. Ilovaga qaytishingiz mumkin."
        : ok
          ? "✅ Raqamingiz saqlandi. Ilovaga qaytishingiz mumkin."
          : "Iltimos, oʻz raqamingizni ulashing.";
    await ctx.reply(text, { ...done, ...(ok ? { reply_markup: openAppKeyboard() } : {}) });
  } catch (e) {
    console.error("contact:", redact(e));
    await ctx.reply("Hozir saqlab boʻlmadi, birozdan keyin qayta urinib koʻring.", done);
  }
});

// ---------------- O'quvchi ism-familiyasi (botning o'zida) ----------------

/** Ism so'ralayotganlar: telegramId -> yozilgan ism. Bot qayta ishga tushsa yo'qoladi: /start qaytadan so'raydi */
const nameFlow = new Map<number, { firstName?: string; at: number }>();
const NAME_FLOW_TTL_MS = 60 * 60 * 1000;
const issue = (e: { issues: { message: string }[] }) => e.issues[0]?.message ?? "Tekshirib qayta yozing";

async function saveName(ctx: Context, firstName: string, lastName: string) {
  const from = ctx.from!;
  const r = await internal<{ status: string; name?: string; message?: string }>("student-name", { from: fromOf(from), firstName, lastName });
  console.log(`[name] ${from.id}: ${r.status}`);
  if (r.status === "invalid") {
    nameFlow.set(from.id, { at: Date.now() });
    await ctx.reply(`${r.message ?? "Ism-familiyani tekshiring"}.\n\nIsmingizni qaytadan yozing:`);
    return;
  }
  nameFlow.delete(from.id);
  const text: Record<string, string> = {
    saved: `✅ Rahmat, <b>${esc(r.name ?? "")}</b>! Ustoz sizni roʻyxatga qoʻshadi.\n\nIlovani ochishingiz mumkin: darslar, testlar va natijalaringiz shu yerda.`,
    locked: `Ismingiz allaqachon saqlangan: <b>${esc(r.name ?? "")}</b>. Xato boʻlsa, ustozga ayting.`,
  };
  await ctx.reply(text[r.status] ?? "Ilovani ochishingiz mumkin 👇", { parse_mode: "HTML", reply_markup: openAppKeyboard() });
}

registerTypedPhone(bot, internal);

bot.on("message:text", async (ctx, next) => {
  if (ctx.chat.type !== "private" || ctx.message.text.startsWith("/")) return next();
  let flow = nameFlow.get(ctx.from.id);
  if (flow && Date.now() - flow.at > NAME_FLOW_TTL_MS) {
    nameFlow.delete(ctx.from.id);
    flow = undefined;
  }
  // Bot qayta ishga tushgan (deploy) yoki o'quvchi /start bosmay to'g'ridan-to'g'ri yozgan: ismi yo'q bo'lsa, yozganini ism deb qabul qilamiz
  if (!flow) {
    const visit = await internal<{ needsName?: boolean }>("visit", fromOf(ctx.from)).catch(() => ({ needsName: false }));
    if (!visit.needsName) return next();
    flow = { at: Date.now() };
    nameFlow.set(ctx.from.id, flow);
  }
  try {
    const text = ctx.message.text;
    if (!flow.firstName) {
      // Bir xabarda ikkalasini yozgan bo'lsa ("Dilnura Allayarova"): ikkinchi savol berilmaydi
      const words = text.trim().split(/\s+/);
      if (words.length >= 2 && words.length <= 4) return await saveName(ctx, words[0]!, words.slice(1).join(" "));
      const first = studentNameInput.shape.firstName.safeParse(text);
      if (!first.success) {
        await ctx.reply(`${issue(first.error)}. Ismingizni qaytadan yozing:`);
        return;
      }
      nameFlow.set(ctx.from.id, { firstName: first.data, at: Date.now() });
      await ctx.reply("Endi <b>familiyangizni</b> yozing.\n\nMasalan: <i>Allayarova</i>", { parse_mode: "HTML" });
      return;
    }
    const last = studentNameInput.shape.lastName.safeParse(text);
    if (!last.success) {
      await ctx.reply(`${issue(last.error)}. Familiyangizni qaytadan yozing:`);
      return;
    }
    await saveName(ctx, flow.firstName, last.data);
  } catch (e) {
    console.error("name:", redact(e));
    await ctx.reply("Hozir saqlab boʻlmadi, birozdan keyin qayta yozib koʻring.");
  }
});

// Avval yuborilgan xabarlardagi tugmalar uchun qoldirilgan
bot.callbackQuery(/^me:(st|pa)$/, async (ctx) => {
  await ctx.answerCallbackQuery();
  if (ctx.match[1] === "st") {
    nameFlow.set(ctx.from.id, { at: Date.now() });
    await ctx.editMessageText("✍️ <b>Ism va familiyangizni</b> yozing, hujjatdagidek.\n\nMasalan: <i>Dilnura Allayarova</i>", { parse_mode: "HTML" });
    return;
  }
  nameFlow.delete(ctx.from.id);
  await ctx.editMessageText(
    "👨‍👩‍👦 Ota-onalar farzandining shaxsiy havolasi orqali ulanadi.\n\n" +
      "Farzandingiz ilovada <b>Profil → Ota-onam</b> boʻlimidagi havolani sizga yuborsin. Siz oʻsha havolani bosib, telefon raqamingizni ulashasiz. " +
      "Ustoz tasdiqlagach, farzandingiz davomati haqidagi xabarlar shu yerga keladi.\n\nAdashib bosgan boʻlsangiz: /start",
    { parse_mode: "HTML" },
  );
});

// Ota-ona va o'quvchi: «Nega kelmadi?» tugmalari
registerAbsence(bot, internal, (e) => redact(e));

// Ustoz: /navbat va xabarlardagi tugmalar
registerStaff(bot, internal, (e) => redact(e));

bot.command("help", (ctx) => ctx.reply("Savolingiz boʻlsa, shu yerga yozing: xabaringiz ustozga yetadi. Ilovani ochish uchun /start bosing."));

// Qolgan hamma xabar: ota-ona/o'quvchi yozgani ustozga, ustozning Reply'i egasiga. Oxirida turadi
registerInbox(bot, internal, (e) => redact(e));

// Xato xabarlarida URL bilan birga bot tokeni chiqmasligi uchun uni yashiramiz
const redact = (e: unknown) => String(e instanceof Error ? e.message : e).replace(/bot\d+:[\w-]+/g, "bot***");

bot.catch((err) => console.error("Bot xatosi:", redact(err.error)));

async function main() {
  // Chat pastidagi "menu" tugmasini ham Mini App'ga bog'laymiz
  await bot.api.setChatMenuButton({
    menu_button: { type: "web_app", text: "Ilova", web_app: { url: miniAppUrl! } },
  });
  const common = [
    { command: "start", description: "Boshlash" },
    { command: "help", description: "Yordam" },
  ];
  await bot.api.setMyCommands(common);
  // Ustozlar menyusida qo'shimcha /navbat. Xato bo'lsa ham bot ishga tushaveradi
  await internal<{ chatIds: number[] }>("staff-chats", {})
    .then(({ chatIds }) =>
      Promise.all(
        chatIds.map((chat_id) =>
          bot.api.setMyCommands([{ command: "navbat", description: "Kutayotgan soʻrovlar" }, ...common], { scope: { type: "chat", chat_id } }).catch(() => {}),
        ),
      ),
    )
    .catch((e) => console.error("staff-chats:", redact(e)));
  await bot.start({ onStart: (me) => console.log(`Bot ishga tushdi: @${me.username}`) });
}

main().catch((e) => {
  console.error("Bot ishga tushmadi:", redact(e));
  process.exit(1);
});
