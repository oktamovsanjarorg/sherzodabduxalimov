import { canPreviewParents, type ChildView } from "@onatili/shared";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { api } from "../../lib/api";
import { pickChild, pickedChild } from "../../lib/pickedChild";
import { useAuth } from "../../store/auth";

const PREVIEW_KEY = "parent-preview";

/** Xodim tanlagan oʻquvchi: ichki sahifadan qaytganda yoʻqolmasin */
function readPreview(): ChildView | null {
  try {
    return JSON.parse(sessionStorage.getItem(PREVIEW_KEY) ?? "null") as ChildView | null;
  } catch {
    return null;
  }
}

/**
 * Ota-onaning farzandlari va hozir tanlangani. Tanlov qurilmada saqlanadi: «Farzandim», ichki sahifalar va profil
 * bir xil farzandni koʻrsatadi. Xodim («ota-ona koʻrinishi») istalgan oʻquvchini qidirib qoʻshadi.
 */
export function useChildren() {
  const user = useAuth((s) => s.user);
  const query = useQuery({ queryKey: ["children"], queryFn: api.myChildren });
  const [picked, setPicked] = useState(pickedChild);
  const canPreview = user ? canPreviewParents(user) : false;
  const [preview, setPreviewState] = useState<ChildView | null>(readPreview);
  const own = query.data ?? [];
  const list = canPreview && preview && !own.some((c) => c.id === preview.id) ? [...own, preview] : own;
  const current = list.find((c) => c.id === picked) ?? list[0];
  const pick = (id: string) => {
    setPicked(id);
    pickChild(id);
  };
  const setPreview = (c: ChildView) => {
    setPreviewState(c);
    sessionStorage.setItem(PREVIEW_KEY, JSON.stringify(c));
    pick(c.id);
  };
  return { query, list, current, pick, canPreview, setPreview };
}

/** Bitta farzand haqida hamma narsa (GET /me/children/:id): bosh sahifa va ichki sahifalar bitta soʻrovdan */
export function useChild(id: string | undefined) {
  return useQuery({ queryKey: ["child", id], queryFn: () => api.child(id ?? ""), enabled: Boolean(id), refetchInterval: 60_000 });
}
