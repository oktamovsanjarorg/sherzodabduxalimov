import { STAFF_VIEWS, type StaffView } from "@onatili/shared";
import { create } from "zustand";

const KEY = "onatili-staff-view";
const valid = (v: string | null): StaffView | null => STAFF_VIEWS.find((x) => x === v) ?? null;

/** Admin paneldan ?view=student bilan kelinadi. Tanlov shu oyna yopilguncha saqlanadi: ilova keyin yana admin panelda ochiladi */
function initial(): StaffView {
  try {
    const url = new URL(location.href);
    const asked = valid(url.searchParams.get("view"));
    if (asked) {
      sessionStorage.setItem(KEY, asked);
      url.searchParams.delete("view");
      history.replaceState(history.state, "", url);
    }
    return asked ?? valid(sessionStorage.getItem(KEY)) ?? "admin";
  } catch {
    return "admin";
  }
}

const STAFF_KEY = "onatili-staff-admin";

/**
 * Shu qurilmada xodim kirganini eslab qolamiz (admin panel domeni): keyingi ochilishda index.html birinchi kadrdanoq
 * admin rangini qo'yadi. Faqat ko'rinish uchun, ruxsat bermaydi. null: xodim emas
 */
export function rememberStaff(adminUrl: string | null) {
  try {
    if (adminUrl) localStorage.setItem(STAFF_KEY, new URL(adminUrl).origin);
    else localStorage.removeItem(STAFF_KEY);
  } catch {
    /* maxfiy rejim */
  }
}

export const useStaffView = create<{ view: StaffView; setView: (v: StaffView) => void }>((set) => ({
  view: initial(),
  setView: (view) => {
    try {
      sessionStorage.setItem(KEY, view);
    } catch {
      /* maxfiy rejim */
    }
    set({ view });
  },
}));
