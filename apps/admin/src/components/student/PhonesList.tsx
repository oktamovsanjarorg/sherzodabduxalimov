import { CONTACT_RELATIONS, type ContactRelation, type ContactsPreview, type ContactsPreviewInput } from "@onatili/shared";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, FileUp, Search } from "lucide-react";
import { useRef, useState } from "react";
import { api, errMsg } from "../../lib/api";
import { fileBase64 } from "../../lib/file-base64";
import { useToast } from "../../lib/toast";
import { Field, Modal, Spinner } from "../ui";
import { GroupSelect } from "./GroupSelect";
import type { ListProps } from "./ListModal";

type Row = ContactsPreview["rows"][number];
type Source = Pick<ContactsPreviewInput, "text" | "file">;

/** Bor o'quvchilarning ota-ona raqamlari: ro'yxat yoki Excel → kimga mos kelgani → tasdiqlab saqlash */
export function PhonesList({ groupId: initial, onClose, tabs }: ListProps) {
  const toast = useToast();
  const [groupId, setGroupId] = useState(initial);
  const [text, setText] = useState("");
  const [found, setFound] = useState<ContactsPreview | null>(null);
  const check = useMutation({
    mutationFn: (src: Source) => api.previewContacts({ ...src, groupId: groupId || null }),
    onSuccess: (r) => (r.rows.length ? setFound(r) : toast("Ro'yxatda ism va telefon raqami topilmadi", "error")),
    onError: (e) => toast(errMsg(e), "error"),
  });
  if (found)
    return (
      <Review
        found={found}
        onClose={onClose}
        // Qolgan qatorlar matnga qaytadi: ismni tuzatib, yana yuborsa bo'ladi
        onBack={(left) => {
          if (left !== null) setText(left.join("\n"));
          setFound(null);
        }}
      />
    );
  const lines = text.split("\n").filter((l) => l.trim()).length;
  return (
    <Modal
      title="Ro'yxat bilan kiritish"
      onClose={onClose}
      footer={
        <>
          <button className="btn-secondary" onClick={onClose}>
            Yopish
          </button>
          <button className="btn-primary" disabled={!lines || check.isPending} onClick={() => check.mutate({ text })}>
            {check.isPending ? <Spinner /> : <Search size={16} />} Tekshirish{lines ? ` (${lines})` : ""}
          </button>
        </>
      }
    >
      <div className="space-y-4">
        {tabs}
        <p className="text-sm text-ink-3">
          Platformada bor o'quvchilarga ota-ona raqamini bir yo'la qo'shadi. Avval kimga mos kelgani ko'rsatiladi, siz tasdiqlagach saqlanadi.
        </p>
        <Field label="Qaysi guruh">
          <GroupSelect value={groupId} onChange={setGroupId} empty="Hamma o'quvchilar" />
        </Field>
        <FilePick busy={check.isPending} onPick={async (f) => check.mutate({ file: await fileBase64(f) })} />
        <Field
          label="yoki ro'yxatni shu yerga qo'ying"
          hint="Har qatorda: o'quvchining ism-familiyasi, keyin raqam. «onasi», «otasi» deb yozilsa, shunday saqlanadi."
        >
          <textarea
            className="input min-h-[180px] py-2 font-mono text-[16px] sm:text-sm"
            placeholder={"Aziz Karimov, 90 123 45 67\nMadina Aliyeva onasi 91 234 56 78, otasi 93 111 22 33"}
            value={text}
            onChange={(e) => setText(e.target.value)}
          />
        </Field>
      </div>
    </Modal>
  );
}

function FilePick({ busy, onPick }: { busy: boolean; onPick: (f: File) => void }) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <div>
      <input
        ref={input}
        type="file"
        accept=".xlsx,.csv,text/csv"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = ""; // o'sha faylni tuzatib, qayta tanlasa ham ishlasin
          if (f) onPick(f);
        }}
      />
      <button type="button" className="btn-secondary h-auto min-h-11 w-full whitespace-normal py-2" disabled={busy} onClick={() => input.current?.click()}>
        {busy ? <Spinner /> : <FileUp size={16} />} Excel yoki CSV fayldan olish
      </button>
    </div>
  );
}

/** Saqlashdan oldin: aniq mos kelganlar tanlab qo'yilgan, shubhalisini ustoz tanlaydi */
function Review({ found, onClose, onBack }: { found: ContactsPreview; onClose: () => void; onBack: (left: string[] | null) => void }) {
  const toast = useToast();
  const qc = useQueryClient();
  const [pick, setPick] = useState<Record<number, string>>(() =>
    Object.fromEntries(found.rows.flatMap((r, i) => (r.sure && r.candidates[0] ? [[i, r.candidates[0].studentId]] : []))),
  );
  // Ro'yxatda kimniki ekani yozilmagan raqamlar uchun
  const [relation, setRelation] = useState<ContactRelation>("Ota-ona");
  const chosen = found.rows.flatMap((r, i) => (pick[i] ? [{ studentId: pick[i], phones: r.phones }] : []));
  const left = [...found.rows.filter((_, i) => !pick[i]).map((r) => r.line), ...found.unread];
  const save = useMutation({
    mutationFn: () =>
      api.saveContacts({
        items: chosen.map((c) => ({
          studentId: c.studentId,
          contacts: c.phones.map((p) => ({ relation: p.relation === "Ota-ona" ? relation : p.relation, name: null, phone: p.phone })),
        })),
      }),
    onSuccess: (r) => {
      toast(`${r.students} ta o'quvchiga ${r.added} ta raqam qo'shildi${r.skipped ? `, ${r.skipped} tasi oldindan bor edi` : ""}`);
      for (const k of ["roster", "users", "student"]) void qc.invalidateQueries({ queryKey: [k] });
      if (left.length) onBack(left);
      else onClose();
    },
    onError: (e) => toast(errMsg(e), "error"),
  });
  const indexed = found.rows.map((r, i) => ({ r, i }));
  const group = (title: string, tone: string, list: typeof indexed) =>
    list.length > 0 && (
      <section>
        <h3 className={`mb-1.5 text-sm font-bold ${tone}`}>
          {title}: {list.length} ta
        </h3>
        <ul className="divide-y divide-line rounded-xl border border-line">
          {list.map(({ r, i }) => (
            <ReviewRow key={i} r={r} value={pick[i] ?? ""} onChange={(v) => setPick((p) => ({ ...p, [i]: v }))} />
          ))}
        </ul>
      </section>
    );
  return (
    <Modal
      title="Kimga mos keldi"
      onClose={onClose}
      footer={
        <>
          <button className="btn-secondary" onClick={() => onBack(null)}>
            <ArrowLeft size={16} /> Orqaga
          </button>
          <button className="btn-primary" disabled={!chosen.length || save.isPending} onClick={() => save.mutate()}>
            {save.isPending && <Spinner />} Saqlash ({chosen.length})
          </button>
        </>
      }
    >
      <div className="space-y-4">
        {found.rows.some((r) => r.phones.some((p) => p.relation === "Ota-ona")) && (
          <Field label="Kimniki ekani yozilmagan raqamlar">
            <select className="input" value={relation} onChange={(e) => setRelation(e.target.value as ContactRelation)}>
              {CONTACT_RELATIONS.map((r) => (
                <option key={r}>{r}</option>
              ))}
            </select>
          </Field>
        )}
        {group(
          "O'zingiz tanlang",
          "text-amber-700",
          indexed.filter(({ r }) => !r.sure && r.candidates.length),
        )}
        {group(
          "Topilmadi",
          "text-red-600",
          indexed.filter(({ r }) => !r.candidates.length),
        )}
        {found.unread.length > 0 && (
          <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-800">
            Ismi yoki raqami o'qilmadi ({found.unread.length} ta): {found.unread.slice(0, 5).join(" · ")}
            {found.unread.length > 5 && " …"}
          </p>
        )}
        {group(
          "Aniq mos keldi",
          "text-emerald-700",
          indexed.filter(({ r }) => r.sure),
        )}
        {left.length > 0 && (
          <p className="text-xs text-ink-3">Saqlangandan keyin qolgan {left.length} ta qator matnda qoladi: ismini tuzatib, qayta tekshirasiz.</p>
        )}
      </div>
    </Modal>
  );
}

function ReviewRow({ r, value, onChange }: { r: Row; value: string; onChange: (v: string) => void }) {
  const current = r.candidates.find((c) => c.studentId === value);
  return (
    <li className="space-y-1.5 px-3 py-2 text-sm">
      <p className="font-semibold">{r.name}</p>
      <p className="text-xs tabular-nums text-ink-3">{r.phones.map((p) => `${p.relation} ${p.phone}`).join(" · ")}</p>
      {r.candidates.length > 0 && (
        <select className="input" aria-label={`${r.name}: o'quvchi`} value={value} onChange={(e) => onChange(e.target.value)}>
          <option value="">Hech kimga (o'tkazib yuborish)</option>
          {r.candidates.map((c) => (
            <option key={c.studentId} value={c.studentId}>
              {[c.name, c.groupName ?? "guruhsiz", c.phone].filter(Boolean).join(" · ")}
            </option>
          ))}
        </select>
      )}
      {current?.fresh === 0 && <p className="text-xs font-semibold text-ink-3">Bu raqam kartasida bor, qayta qo'shilmaydi</p>}
    </li>
  );
}
