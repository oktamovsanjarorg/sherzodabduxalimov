import { type ExternalTestDetail, formatScore, nameMatchScore, type RosterRow } from "@onatili/shared";
import { Button, Card, Kbd, Note, Search, Skeleton, Tag } from "@onatili/ui";
import { useMutation, useQuery } from "@tanstack/react-query";
import { ArrowLeft } from "lucide-react";
import { useEffect, useState } from "react";
import { api, errMsg } from "../../lib/api";
import { useToast } from "../../lib/toast";
import { SEARCH_LOOK } from "./parts";
import { NewStudentModal } from "./NewStudentModal";

type Row = ExternalTestDetail["rows"][number];

/** Eng mos 3 o'quvchi: ism o'xshashligi bo'yicha; qidiruv yozilsa — so'zlar bo'yicha */
export function suggest(name: string, roster: RosterRow[], q: string): { s: RosterRow; score: number }[] {
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  const pool = words.length ? roster.filter((s) => words.every((w) => `${s.name} ${s.username ?? ""}`.toLowerCase().includes(w))) : roster;
  return pool
    .map((s) => ({ s, score: nameMatchScore(name, s.name) }))
    .filter((x) => words.length || x.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 3);
}

const typing = (e: KeyboardEvent) => e.target instanceof HTMLElement && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName);

/**
 * Ismlarni bog'lash (2-qadam): topilmagan ism birma-bir ochiladi. 1 — tanlangan o'quvchiga bog'lash,
 * 2 — yangi o'quvchi qilib qo'shish, 3 — ro'yxatda yo'q (begona); S — o'tkazib yuborish. Bog'langach keyingisi o'zi ochiladi
 */
export function LinkNames({ t, onChanged, onClose }: { t: ExternalTestDetail; onChanged: () => void; onClose: () => void }) {
  const toast = useToast();
  const [skipped, setSkipped] = useState<string[]>([]);
  const [q, setQ] = useState("");
  const [pick, setPick] = useState(0);
  const [adding, setAdding] = useState(false);
  const todo = t.rows.filter((r) => !r.student && !r.outsider);
  const queue = todo.filter((r) => !skipped.includes(r.id));
  const row: Row | undefined = queue[0];
  const roster = useQuery({ queryKey: ["roster", "", ""], queryFn: () => api.roster("", "") });
  const list = row ? suggest(row.name, roster.data ?? [], q) : [];
  const chosen = list[Math.min(pick, list.length - 1)]?.s;
  const save = useMutation({
    mutationFn: (v: { studentId: string | null; outsider?: boolean }) => api.externalLink(t.id, row?.id ?? "", v.studentId, v.outsider),
    onSuccess: () => (setQ(""), setPick(0), onChanged()),
    onError: (e) => toast(errMsg(e), "error"),
  });
  const link = () => chosen && save.mutate({ studentId: chosen.studentId });
  const outsider = () => save.mutate({ studentId: null, outsider: true });
  const skip = () => row && (setSkipped([...skipped, row.id]), setQ(""), setPick(0));

  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      if (!row || adding || save.isPending || typing(e) || e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === "1") link();
      else if (e.key === "2") setAdding(true);
      else if (e.key === "3") outsider();
      else if (e.key.toLowerCase() === "s") skip();
      else if (e.key === "ArrowDown") setPick((p) => Math.min(p + 1, list.length - 1));
      else if (e.key === "ArrowUp") setPick((p) => Math.max(p - 1, 0));
      else return;
      e.preventDefault();
    };
    window.addEventListener("keydown", on);
    return () => window.removeEventListener("keydown", on);
  });

  const head = (
    <div className="flex items-center gap-3">
      <button className="tap inline-flex items-center gap-1 text-[15px] font-semibold text-ds-brand-ink" onClick={onClose}>
        <ArrowLeft size={18} aria-hidden="true" /> Sinovga qaytish
      </button>
      <span className="flex-1" />
      {row && (
        <Button variant="sec" size="sm" onClick={skip} disabled={queue.length < 2}>
          Oʻtkazib yuborish <Kbd>S</Kbd>
        </Button>
      )}
    </div>
  );

  if (!row)
    return (
      <Card className="space-y-4 md:p-5">
        {head}
        <Note tone="ok">{todo.length ? `${todo.length} ta ism oʻtkazib yuborilgan.` : "Hamma ism bogʻlangan."}</Note>
        {todo.length > 0 && (
          <Button variant="sec" onClick={() => setSkipped([])}>
            Oʻtkazib yuborilganlarni qayta koʻrish
          </Button>
        )}
      </Card>
    );

  const pos = t.participants - t.matched - t.outsiders - todo.length + 1;
  return (
    <Card className="space-y-4 md:p-5" aria-label="Ismlarni bogʻlash">
      {head}
      <div>
        <h2 className="text-[19px] font-[650]">Ismlarni bogʻlash</h2>
        <p className="text-ds-sm text-ds-ink2">
          {t.title}. {todo.length} tadan {Math.max(1, pos)}-chisi
        </p>
      </div>
      <div className="rounded-ds-ctl bg-ds-mute p-3.5">
        <p className="text-ds-xs font-semibold uppercase tracking-wide text-ds-ink2">Varaqda yozilgan</p>
        <p className="text-[19px] font-[650]" data-testid="sheet-name">
          {row.name}
        </p>
        <p className="text-ds-sm text-ds-ink2">
          Test {row.correct} / {row.correct + row.wrong + row.blank}
          {row.essayScore != null ? ` · yozma ish ${formatScore(row.essayScore)}/24` : ""}
        </p>
      </div>
      <div className="space-y-2">
        <p className="text-ds-sm font-semibold">Oʻxshash oʻquvchilar</p>
        <Search
          className={SEARCH_LOOK}
          label="Boshqa ism bilan qidirish"
          value={q}
          onChange={(e) => (setQ(e.target.value), setPick(0))}
          placeholder="Boshqa ism bilan qidirish"
        />
        {roster.isPending && <Skeleton className="h-14 w-full" />}
        {!roster.isPending && !list.length && (
          <p className="text-ds-sm text-ds-ink2">Oʻxshash oʻquvchi topilmadi. Qidirib koʻring yoki pastdagi amallardan birini tanlang.</p>
        )}
        <ul className="space-y-2">
          {list.map(({ s, score }, i) => (
            <li key={s.studentId}>
              <button
                type="button"
                aria-pressed={i === pick}
                onClick={() => setPick(i)}
                className={`flex min-h-[56px] w-full items-center gap-3 rounded-ds-ctl px-3.5 py-2 text-left ${i === pick ? "bg-ds-soft shadow-[inset_0_0_0_1.5px_rgb(var(--ds-brand-ink))]" : "bg-ds-mute"}`}
              >
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-[600]">{s.name}</span>
                  <span className="block truncate text-ds-sm text-ds-ink2">{s.group?.name ?? "Online, guruhsiz"}</span>
                </span>
                {score > 0 && <Tag tone={score >= 0.9 ? "ok" : "warn"}>Ism {Math.round(score * 100)}% mos</Tag>}
              </button>
            </li>
          ))}
        </ul>
      </div>
      <div className="grid gap-2 md:grid-cols-3">
        <Button full onClick={link} disabled={!chosen || save.isPending}>
          {chosen ? `${chosen.name.split(" ").slice(0, 2).join(" ")}ga bogʻlash` : "Bogʻlash"} <Kbd>1</Kbd>
        </Button>
        <Button full variant="sec" onClick={() => setAdding(true)} disabled={save.isPending}>
          Yangi oʻquvchi qilib qoʻshish <Kbd>2</Kbd>
        </Button>
        <Button full variant="sec" onClick={outsider} disabled={save.isPending}>
          Roʻyxatda yoʻq (begona) <Kbd>3</Kbd>
        </Button>
      </div>
      <p className="text-ds-sm text-ds-ink2">
        «Begona» — sinovga tashqaridan kelgan odam: bazaga qoʻshilmaydi, xabar bormaydi. Xato bogʻlansa: natijalar jadvalida «Bogʻlanishni uzish».
      </p>
      {adding && <NewStudentModal name={row.name} onClose={() => setAdding(false)} onCreated={(studentId) => (setAdding(false), save.mutate({ studentId }))} />}
    </Card>
  );
}
