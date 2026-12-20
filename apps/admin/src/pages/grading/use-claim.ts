import { useEffect, useState } from "react";
import { claimKey, gradingApi, type GradeKind } from "../../lib/grading-api";

const REFRESH_MS = 4 * 60_000;

/**
 * Ochilgan ishni band qiladi (F-06): boshqa xodim ochgan bo'lsa uning ismi qaytadi. 10 daqiqadan keyin o'zi bo'shaydi,
 * shuning uchun ochiq turgan ish har 4 daqiqada yangilanadi. Chiqqanda bo'shatiladi.
 * Qulf emas: `override` bilan baribir ochish mumkin.
 */
export function useClaim(kind: GradeKind, id: string) {
  const [by, setBy] = useState<string | null>(null);
  const [override, setOverride] = useState(false);
  useEffect(() => {
    const key = claimKey(kind, id);
    let mine = false;
    const take = () =>
      gradingApi
        .claim(key)
        .then((r) => {
          mine = r.ok;
          setBy(r.ok ? null : r.by);
        })
        .catch(() => undefined);
    void take();
    const t = setInterval(take, REFRESH_MS);
    return () => {
      clearInterval(t);
      if (mine) void gradingApi.release(key).catch(() => undefined);
    };
  }, [kind, id]);
  return { by: override ? null : by, takeOver: () => setOverride(true) };
}
