import { MONTHS_UZ } from "./format";
import { type DateRange, inRange, moneyDay } from "./date-range";
import { addMonths, daysBetween, monthBounds, monthOfYmd } from "./period";

/**
 * Oy tushumi: hamma joyda (To'lovlar, Statistika, Tahlil, Hisob-kitob, Excel, AI) bitta hisob.
 * Oylik to'lov QAYSI OY UCHUN bo'lsa, o'sha oyga qo'shiladi (`OfflinePayment.month`), kiritilgan kuniga emas: noyabr puli
 * dekabrda kiritilsa ham noyabrniki. Online obuna va esse puli chek yuborilgan oyda. Bir pul faqat bitta oyda sanaladi.
 */
export interface MonthIncome {
  month: string;
  /** Guruh o'quvchilarining shu oy uchun oylik to'lovlari */
  groupsUzs: number;
  onlineUzs: number;
  essaysUzs: number;
  essaysCount: number;
  /** Asosiy son: guruhlar + online + esse */
  totalUzs: number;
  /**
   * `groupsUzs` ichidan: hozir guruhda o'qimaydigan (chiqarilgan, tugatgan, bloklangan) o'quvchilarning to'lovi. Pul o'z oyida
   * qoladi, lekin guruhlar ro'yxatida bu o'quvchilar yo'q: guruhlar yig'indisi bilan umumiy son farqi shu
   */
  left: { students: number; amountUzs: number };
  /** Shu oyda olingan, lekin boshqa oylar uchun pul. Jamiga KIRMAYDI: u o'z oyida sanalgan */
  otherMonths: { month: string; amountUzs: number }[];
}

/** receivedOn: pul olingan kun (YYYY-MM-DD) */
export interface GroupMoney {
  month: string;
  receivedOn: string;
  amountUzs: number;
  /** O'quvchi hozir faol guruhda o'qiydi va bloklanmagan */
  studying: boolean;
  /** Bir oyga pul bo'lib berilsa bir o'quvchidan bir necha yozuv keladi: odam bir marta sanaladi */
  studentId?: string;
}
/** Ilovadagi tasdiqlangan chek. Guruh oyligi cheki (GROUP) sanalmaydi: u tasdiqlanganda oylik to'lov yozuvi yaratiladi */
export interface AppMoney {
  /** Chek yuborilgan kun (YYYY-MM-DD) */
  day: string;
  kind: "ONLINE" | "ESSAY" | "GROUP";
  amountUzs: number;
}

const total = (xs: { amountUzs: number }[]) => xs.reduce((t, x) => t + x.amountUzs, 0);

export function monthIncome(month: string, groups: GroupMoney[], app: AppMoney[]): MonthIncome {
  const { start, end } = monthBounds(month);
  return rangeIncome({ from: start, to: end }, groups, app);
}

/** Istalgan davr tushumi. Har bir pul bitta kunda sanaladi (`moneyDay`): davrni bo'laklarga bo'lsa, yig'indisi o'zgarmaydi. `month` — davr oxiri oyi */
export function rangeIncome(range: DateRange, groups: GroupMoney[], app: AppMoney[]): MonthIncome {
  const month = monthOfYmd(range.to);
  const paid = app.filter((x) => inRange(x.day, range));
  const essays = paid.filter((x) => x.kind === "ESSAY");
  const counted = (x: GroupMoney) => inRange(moneyDay(x.month, x.receivedOn), range);
  const mine = groups.filter(counted);
  const gone = mine.filter((x) => !x.studying);
  const groupsUzs = total(mine);
  const onlineUzs = total(paid.filter((x) => x.kind === "ONLINE"));
  const essaysUzs = total(essays);
  const other = new Map<string, number>();
  for (const x of groups) {
    if (!counted(x) && x.amountUzs && inRange(x.receivedOn, range)) other.set(x.month, (other.get(x.month) ?? 0) + x.amountUzs);
  }
  return {
    month,
    groupsUzs,
    onlineUzs,
    essaysUzs,
    essaysCount: essays.length,
    totalUzs: groupsUzs + onlineUzs + essaysUzs,
    left: { students: new Set(gone.map((x, i) => x.studentId ?? i)).size, amountUzs: total(gone) },
    otherMonths: [...other].map(([m, amountUzs]) => ({ month: m, amountUzs })).sort((a, b) => a.month.localeCompare(b.month)),
  };
}

export interface DayMoney {
  day: string;
  amountUzs: number;
}
/** Davr puli (`rangeIncome` jamiga kirgani) qaysi kuni olingan. list + outsideUzs = totalUzs */
export function receivedDays(range: DateRange, groups: GroupMoney[], app: AppMoney[]): { list: DayMoney[]; outsideUzs: number } {
  const all = [
    ...groups.filter((x) => inRange(moneyDay(x.month, x.receivedOn), range)).map((x) => ({ day: x.receivedOn, amountUzs: x.amountUzs })),
    ...app.filter((x) => x.kind !== "GROUP" && inRange(x.day, range)),
  ];
  const days = new Map<string, number>();
  for (const x of all) if (x.amountUzs && inRange(x.day, range)) days.set(x.day, (days.get(x.day) ?? 0) + x.amountUzs);
  const list = [...days].map(([day, amountUzs]) => ({ day, amountUzs })).sort((a, b) => a.day.localeCompare(b.day));
  return { list, outsideUzs: total(all) - total(list) };
}

/** "2026-12" -> "dekabr" */
export const monthName = (month: string) => MONTHS_UZ[Number(month.slice(5, 7)) - 1] ?? month;
/** "2026-12" -> "Dekabr" */
export const monthTitle = (month: string) => monthName(month).replace(/^./, (c) => c.toUpperCase());

/** Boshqa oy nomi; yarim yildan uzoq bo'lsa yili bilan (2027-yil noyabr shu yilgi noyabrga o'xshab qolmasin) */
function nearName(month: string, from: string): string {
  const index = (m: string) => Number(m.slice(0, 4)) * 12 + Number(m.slice(5, 7));
  return Math.abs(index(month) - index(from)) > 6 ? `${month.slice(0, 4)}-yil ${monthName(month)}` : monthName(month);
}

/** Satr sinsa ham summaning o'zi bo'linmasin */
const sum = (n: number) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, "\u00a0");

/** «Dekabrda yana olingan: noyabr uchun 53 650 000, keyingi oylar uchun 2 500 000»; boshqa oy puli bo'lmasa null */
export function otherMonthsLine({ month, otherMonths }: Pick<MonthIncome, "month" | "otherMonths">, when = `${monthTitle(month)}da`): string | null {
  const part = (list: MonthIncome["otherMonths"], many: string) => {
    const [one] = list;
    if (!one) return [];
    return [`${list.length > 1 ? many : nearName(one.month, month)} uchun ${sum(total(list))}`];
  };
  const parts = [
    ...part(
      otherMonths.filter((x) => x.month < month),
      "oldingi oylar",
    ),
    ...part(
      otherMonths.filter((x) => x.month > month),
      "keyingi oylar",
    ),
  ];
  return parts.length ? `${when} yana olingan: ${parts.join(", ")}` : null;
}

/** «Guruhlar 71 600 000, online obuna 150 000, esse 40 000»; faqat guruh puli bo'lsa null */
export function incomePartsLine(i: Pick<MonthIncome, "groupsUzs" | "onlineUzs" | "essaysUzs">): string | null {
  if (!i.onlineUzs && !i.essaysUzs) return null;
  const parts = [i.onlineUzs && `online obuna ${sum(i.onlineUzs)}`, i.essaysUzs && `esse ${sum(i.essaysUzs)}`].filter(Boolean);
  return `Guruhlar ${sum(i.groupsUzs)}, ${parts.join(", ")}`;
}

/** «Shundan hozir guruhda yoʻq 3 oʻquvchidan 1 500 000»; bunday to'lov bo'lmasa null */
export const leftLine = ({ left }: Pick<MonthIncome, "left">): string | null =>
  left.amountUzs ? `Shundan hozir guruhda yoʻq ${left.students} oʻquvchidan ${sum(left.amountUzs)}` : null;

const longDay = (ymd: string) => `${ymd.slice(0, 4)}-yil ${Number(ymd.slice(8, 10))}-${monthName(ymd)}`;

/**
 * To'lov kiritishda shubhali joylar: ustozdan «Toʻgʻrimi?» deb so'raladi, taqiqlanmaydi. Prod'da 1 so'mlik uchta yozuv va
 * yili adashgan (2027-yil noyabr) to'lov bo'lgan.
 */
export function paymentDoubts(d: { amountUzs: number; start: string; end: string; today: string }): string[] {
  const out: string[] = [];
  if (d.amountUzs > 0 && d.amountUzs < 1000) out.push(`Summa juda kichik: ${d.amountUzs} soʻm`);
  if (d.start > addMonths(d.today, 6)) out.push(`Davr uzoq kelajakda: ${longDay(d.start)}dan`);
  else if (d.end < addMonths(d.today, -6)) out.push(`Davr ancha oldin tugagan: ${longDay(d.end)}da`);
  if (d.end >= addMonths(d.start, 6)) out.push(`Davr juda uzun: ${daysBetween(d.start, d.end) + 1} kun`);
  return out;
}
