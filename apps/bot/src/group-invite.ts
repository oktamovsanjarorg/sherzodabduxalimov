/**
 * Guruh havolasi (t.me/bot?start=g_<kod>) va QR. Havolaning o'zi guruhga qo'shmaydi: avval raqam so'raladi, chunki faqat
 * tugma orqali kelgan raqam shu Telegram hisobiniki ekani aniq. Raqam ustoz ro'yxatida bo'lsa, o'quvchi tasdiqsiz tushadi.
 */
import { esc, type fromOf } from "./util";

type Internal = <T>(path: string, body: object) => Promise<T>;
type From = ReturnType<typeof fromOf>;

interface JoinReply {
  status: "ask_phone" | "already" | "other_group" | "parent" | "staff" | "blocked" | "invalid";
  groupName?: string;
}
/** user-phone javobidagi qism: guruh havolasidan kelgan odam raqamini ulashgach */
export interface JoinOutcome {
  status: "joined" | "review" | "blocked";
  groupName: string;
  name: string;
  needsName: boolean;
}
interface Reply {
  text: string;
  askPhone?: boolean;
  openApp?: boolean;
}

const BLOCKED = "Hisobingiz yopilgan. Savolingiz boʻlsa, ustozga murojaat qiling.";

function joinReply(r: JoinReply): Reply {
  const group = `<b>${esc(r.groupName ?? "")}</b>`;
  switch (r.status) {
    case "ask_phone":
      return {
        text:
          `Assalomu alaykum! 👋\n\nSizni ${group} guruhiga taklif qilishdi.\n\n` +
          "Pastdagi tugmani bosib, <b>oʻz telefon raqamingizni</b> ulashing. Raqamingiz ustozning roʻyxatida boʻlsa, darhol guruhga qoʻshilasiz.",
        askPhone: true,
      };
    case "already":
      return { text: `Siz allaqachon ${group} guruhidasiz ✅`, openApp: true };
    case "other_group":
      return { text: `Siz hozir ${group} guruhidasiz. Boshqa guruhga oʻtmoqchi boʻlsangiz, ustozga ayting.`, openApp: true };
    case "parent":
      return { text: "Siz ota-ona sifatida ulangansiz, bu havola esa oʻquvchilar uchun. Uni farzandingizga yuboring: oʻz telefonida ochsin." };
    case "staff":
      return { text: "Siz xodimsiz, bu havola esa oʻquvchilar uchun. Uni oʻquvchilaringizga yuboring." };
    case "blocked":
      return { text: BLOCKED };
    default:
      return { text: "Bu havola endi ishlamaydi. Ustozdan yangisini soʻrang." };
  }
}

export async function startGroupInvite(payload: string, from: From, internal: Internal, redact: (e: unknown) => string): Promise<Reply> {
  const code = /^g_([A-Za-z0-9_-]{1,62})$/.exec(payload)?.[1];
  if (!code) return joinReply({ status: "invalid" });
  try {
    return joinReply(await internal<JoinReply>("join-group", { code, from }));
  } catch (e) {
    console.error("join-group:", redact(e));
    return { text: "Hozir ulab boʻlmadi, birozdan keyin havolani qayta oching." };
  }
}

export function groupPhoneReply(j: JoinOutcome): Reply {
  const group = `<b>${esc(j.groupName)}</b>`;
  if (j.status === "blocked") return { text: BLOCKED };
  if (j.status === "joined")
    return {
      text: `✅ Xush kelibsiz, <b>${esc(j.name)}</b>! Siz ${group} guruhidasiz.\n\nIlovani oching: darslar, testlar va natijalaringiz shu yerda.`,
      openApp: true,
    };
  const wait = `Raqamingiz ustozning roʻyxatida topilmadi. Xavotir olmang: ustoz soʻrovingizni koʻrib chiqib, sizni ${group} guruhiga qoʻshadi.`;
  if (!j.needsName) return { text: `✅ Rahmat, soʻrovingiz ustozga yuborildi.\n\n${wait}`, openApp: true };
  return { text: `${wait}\n\nUstoz sizni tanishi uchun <b>ism va familiyangizni</b> yozing, hujjatdagidek.\n\nMasalan: <i>Dilnura Allayarova</i>` };
}
