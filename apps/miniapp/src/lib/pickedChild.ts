const KEY = "parent-child";

/** Ota-ona oxirgi tanlagan farzand: bosh sahifa va profil bir xil farzandni ko'rsatadi */
export function pickedChild(): string | null {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null;
  }
}

export function pickChild(id: string) {
  try {
    localStorage.setItem(KEY, id);
  } catch {
    /* maxfiy rejim */
  }
}
