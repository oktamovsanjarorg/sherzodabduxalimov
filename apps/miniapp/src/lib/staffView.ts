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
