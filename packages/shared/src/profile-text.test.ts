import { describe, expect, it } from "vitest";
import { profilePayLine, profileSub } from "./profile-text";

const online = { offlineGroup: null, subscription: null, accessMode: "AUTO" as const };
const inGroup = { ...online, offlineGroup: { name: "Du-Chor-Ju 14:00" } };
// 2027-01-10 01:00 Toshkent (UTC bo'yicha hali 9-yanvar)
const subscribed = { ...online, subscription: { planName: "Oylik", endsAt: "2027-01-09T20:00:00.000Z" } };
const pay = (state: "FREE" | "PAID" | "NEW" | "DUE" | "DEBTOR" | "NO_START", feeUzs: number | null = 350_000, coveredUntil: string | null = "2027-01-10") => ({
  state,
  feeUzs,
  coveredUntil,
});

describe("profileSub", () => {
  it("guruhdagi o'quvchida guruh nomi, «guruh» so'zi takrorlanmaydi", () => {
    expect(profileSub(inGroup)).toBe("Du-Chor-Ju 14:00 guruhi");
    expect(profileSub({ ...online, offlineGroup: { name: "4-GURUH (600)" } })).toBe("4-GURUH (600)");
  });
  it("«Obuna olinmagan» faqat guruhsiz va obunasiz o'quvchida", () => {
    expect(profileSub(online)).toBe("Obuna olinmagan");
    expect(profileSub(subscribed)).toBe("Online oʻquvchi");
    expect(profileSub({ ...online, accessMode: "FREE" })).toBe("Online oʻquvchi");
  });
});

describe("profilePayLine", () => {
  it("guruh o'quvchisi: to'langan sana, qarz, bepul", () => {
    expect(profilePayLine(inGroup, pay("PAID"), false)).toEqual({ text: "10-yanvargacha toʻlangan", tone: "plain" });
    expect(profilePayLine(inGroup, pay("DUE"), false)).toEqual({ text: "350 000 soʻm toʻlashingiz kerak", tone: "warn" });
    expect(profilePayLine(inGroup, pay("DEBTOR"), false)).toEqual({ text: "350 000 soʻm toʻlashingiz kerak", tone: "bad" });
    expect(profilePayLine(inGroup, pay("DEBTOR", null, null), false).text).toBe("Oylik toʻlovni toʻlashingiz kerak");
    expect(profilePayLine(inGroup, pay("FREE", 0, null), false).text).toBe("Bepul oʻqiysiz");
  });
  it("hech to'lamagan yangi o'quvchi qarzdor deyilmaydi", () => {
    for (const s of ["NEW", "NO_START"] as const)
      expect(profilePayLine(inGroup, pay(s, 350_000, null), false)).toEqual({ text: "Toʻlov hali kiritilmagan", tone: "plain" });
  });
  it("chek tekshirilayotganda yana to'lashga undalmaydi", () => {
    expect(profilePayLine(inGroup, pay("DEBTOR"), true)).toEqual({ text: "Chekingiz tekshirilmoqda", tone: "plain" });
  });
  it("holat hali kelmagan bo'lsa, taxmin qilinmaydi", () => {
    expect(profilePayLine(inGroup, undefined, false)).toEqual({ text: "Oylik toʻlov holati", tone: "plain" });
  });
  it("guruhsiz o'quvchi: obuna muddati (Toshkent sanasi), bepul, yopiq, obunasiz", () => {
    expect(profilePayLine(subscribed, null, false).text).toBe("Obuna 10-yanvargacha toʻlangan");
    expect(profilePayLine({ ...online, accessMode: "FREE" }, null, false).text).toBe("Ustoz siz uchun bepul ochgan");
    expect(profilePayLine({ ...online, accessMode: "CLOSED" }, null, false).tone).toBe("bad");
    expect(profilePayLine(online, null, false).text).toBe("Tariflar va obuna olish");
  });
});
