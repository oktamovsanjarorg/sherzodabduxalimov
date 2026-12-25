import { describe, expect, it } from "vitest";
import { placeLabel, studentState } from "./student-state";

const at = (p: Partial<Parameters<typeof studentState>[0]> = {}) => studentState({ inGroup: false, subscribed: false, reviewed: true, ...p });

describe("o'quvchi holati", () => {
  it("guruhi bor: obunasi bo'lsa ham guruhda", () => {
    expect(at({ inGroup: true })).toBe("GROUP");
    expect(at({ inGroup: true, subscribed: true, finished: true })).toBe("GROUP");
  });
  it("online faqat obunaga to'lagan, guruhsiz esa ikkalasi ham yo'q", () => {
    expect(at({ subscribed: true })).toBe("ONLINE");
    expect(at()).toBe("NO_GROUP");
  });
  it("ko'rib chiqilmagan yangi o'quvchi obuna olsa ham online yoki guruhsiz emas", () => {
    expect(at({ reviewed: false })).toBe("NEW");
    expect(at({ reviewed: false, subscribed: true })).toBe("NEW");
  });
  it("tugatgan o'quvchi guruhsizlarga ham, onlinega ham kirmaydi", () => {
    expect(at({ finished: true })).toBe("FINISHED");
    expect(at({ finished: true, subscribed: true })).toBe("FINISHED");
  });
  it("yozuv: guruh nomi yoki holat", () => {
    expect(placeLabel({ group: { name: "Du-Chor-Ju 9:00" }, state: "GROUP" })).toBe("Du-Chor-Ju 9:00");
    expect(placeLabel({ group: null, state: "NO_GROUP" })).toBe("Guruhsiz");
    expect(placeLabel({ group: null, state: "ONLINE" })).toBe("Online");
  });
});
