import type { StudentDetail } from "@onatili/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Trash2 } from "lucide-react";
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { api, errMsg } from "../../lib/api";
import { can } from "../../lib/session";
import { useToast } from "../../lib/toast";
import { Field } from "../ui";
import { StudentInfoCard } from "./Info";
import { StudentMerge } from "./Merge";
import { Section } from "./shared";

/** Sozlash: ism va ma'lumotlar, guruh, boshlagan sana, ilovaga kirish, bloklash, o'chirish. Kirish va bloklash faqat egaga */
export function StudentSettings({ s }: { s: StudentDetail }) {
  const isTeacher = can("STUDENT_ACCESS");
  return (
    <div className="space-y-4">
      <StudentInfoCard s={s} />
      <Basics s={s} />
      {isTeacher && <Access s={s} />}
      {isTeacher && <Block s={s} />}
      {isTeacher && s.telegramLinked && <StudentMerge s={s} />}
      <Delete s={s} isTeacher={isTeacher} />
    </div>
  );
}

function useRefresh(s: StudentDetail) {
  const qc = useQueryClient();
  return (d?: StudentDetail) => {
    if (d) qc.setQueryData(["student", s.studentId], d);
    else qc.invalidateQueries({ queryKey: ["student", s.studentId] });
    qc.invalidateQueries({ queryKey: ["roster"] });
    qc.invalidateQueries({ queryKey: ["groups"] });
  };
}

/** Guruh va o'qishni boshlagan sana (birinchi to'lov davri shundan) */
function Basics({ s }: { s: StudentDetail }) {
  const toast = useToast();
  const refresh = useRefresh(s);
  const groups = useQuery({ queryKey: ["groups"], queryFn: api.groups });
  const save = useMutation({
    mutationFn: (d: { groupId?: string | null; startedOn?: string | null }) => api.updateStudent(s.studentId, d),
    onSuccess: (_r, d) => {
      toast("groupId" in d ? "Guruh oʻzgartirildi" : "Oʻqishni boshlagan sana saqlandi");
      refresh();
    },
    onError: (e) => toast(errMsg(e), "error"),
  });
  return (
    <Section title="Guruh va boshlagan sana">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Guruh">
          <select
            className="input"
            value={s.group?.id ?? ""}
            disabled={save.isPending || !groups.data}
            onChange={(e) => save.mutate({ groupId: e.target.value || null })}
          >
            <option value="">Guruhsiz (online)</option>
            {/* Roʻyxat kelguncha ham oʻz guruhi koʻrinsin, «Guruhsiz» emas */}
            {!groups.data && s.group && <option value={s.group.id}>{s.group.name}</option>}
            {groups.data
              ?.filter((g) => g.isActive || g.id === s.group?.id)
              .map((g) => (
                <option key={g.id} value={g.id}>
                  {g.name}
                </option>
              ))}
          </select>
        </Field>
        <Field
          label="Oʻqishni boshlagan sana"
          hint={s.startedOn ? "Birinchi toʻlov davri shu sanadan boshlanadi" : "Kiritilmagan: toʻlov davri va qarz hisoblanmaydi"}
        >
          <input
            type="date"
            className={`input ${s.startedOn ? "" : "border-amber-400"}`}
            value={s.startedOn ?? ""}
            disabled={save.isPending}
            onChange={(e) => save.mutate({ startedOn: e.target.value || null })}
          />
        </Field>
      </div>
    </Section>
  );
}

const MODES = [
  ["AUTO", "Avtomatik", "Obuna yoki offline guruh boʻyicha"],
  ["FREE", "Bepul ochiq", "Toʻlovsiz va tasdiqsiz hamma narsa ochiq"],
  ["CLOSED", "Yopiq", "Pullik kontent yopiq (obuna/guruh boʻlsa ham)"],
] as const;

function Access({ s }: { s: StudentDetail }) {
  const toast = useToast();
  const refresh = useRefresh(s);
  const access = useMutation({
    mutationFn: (mode: "AUTO" | "FREE" | "CLOSED") => api.setStudentAccess(s.studentId, mode),
    onSuccess: (d) => {
      toast("Saqlandi");
      refresh(d);
    },
    onError: (e) => toast(errMsg(e), "error"),
  });
  return (
    <Section
      title="Ilovaga kirish"
      hint={<>Hozir: {s.hasAccess ? <b className="text-emerald-700">darslar ochiq</b> : <b className="text-red-600">darslar yopiq</b>}</>}
    >
      <div className="grid gap-2 sm:grid-cols-3">
        {MODES.map(([m, label, hint]) => (
          <button
            key={m}
            disabled={access.isPending}
            onClick={() => m !== s.accessMode && access.mutate(m)}
            className={`flex items-start gap-2 rounded-lg border px-3 py-2 text-left text-sm ${s.accessMode === m ? "border-brand bg-brand-soft" : "border-line hover:bg-surface-2"}`}
          >
            <span className={`mt-1 h-3 w-3 shrink-0 rounded-full border-2 ${s.accessMode === m ? "border-brand bg-brand" : "border-line-strong"}`} />
            <span>
              <span className="block font-semibold">{label}</span>
              <span className="block text-xs text-ink-3">{hint}</span>
            </span>
          </button>
        ))}
      </div>
    </Section>
  );
}

function Block({ s }: { s: StudentDetail }) {
  const toast = useToast();
  const refresh = useRefresh(s);
  const [reason, setReason] = useState("");
  const block = useMutation({
    mutationFn: (blocked: boolean) => api.blockStudent(s.studentId, blocked, reason.trim() || null),
    onSuccess: (d) => {
      toast(d.blocked ? "Bloklandi" : "Blokdan chiqarildi");
      setReason("");
      refresh(d);
    },
    onError: (e) => toast(errMsg(e), "error"),
  });
  return (
    <Section title="Bloklash" hint="Bloklangan oʻquvchi ilovani umuman ocha olmaydi. Maʼlumotlari saqlanadi. Sabab yozsangiz, uni oʻquvchi koʻradi.">
      {s.blocked ? (
        <div className="flex flex-wrap items-center gap-3">
          <p className="rounded-lg border border-red-500/20 bg-red-50 px-3 py-2 text-sm text-red-700">
            Bloklangan{s.blockedReason ? `: ${s.blockedReason}` : ""}
          </p>
          <button className="btn-secondary btn-sm" disabled={block.isPending} onClick={() => block.mutate(false)}>
            Blokdan chiqarish
          </button>
        </div>
      ) : (
        <div className="flex flex-col gap-2 sm:flex-row">
          <input
            aria-label="Bloklash sababi"
            className="input h-10 sm:h-9 sm:flex-1"
            placeholder="Sababi (ixtiyoriy)"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          />
          <button className="btn-danger btn-sm" disabled={block.isPending} onClick={() => block.mutate(true)}>
            Bloklash
          </button>
        </div>
      )}
    </Section>
  );
}

function Delete({ s, isTeacher }: { s: StudentDetail; isTeacher: boolean }) {
  const toast = useToast();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [confirm, setConfirm] = useState("");
  const first = s.name.split(" ")[0];
  const del = useMutation({
    mutationFn: () => api.deleteStudent(s.studentId, true), // ism yozib tasdiqlangan
    onSuccess: () => {
      toast("Oʻquvchi oʻchirildi. Oʻchirilganlardan 30 kun ichida tiklash mumkin");
      qc.invalidateQueries({ queryKey: ["roster"] });
      qc.invalidateQueries({ queryKey: ["groups"] });
      navigate("/students", { replace: true });
    },
    onError: (e) => toast(errMsg(e), "error"),
  });
  if (s.telegramLinked && !isTeacher)
    return (
      <Section title="Oʻchirish">
        <p className="text-sm text-ink-3">
          Botdan foydalanayotgan oʻquvchini faqat ustoz oʻchira oladi. Guruhdan chiqarish uchun yuqoridagi guruh tanlovidan foydalaning.
        </p>
      </Section>
    );
  return (
    <Section
      title="Oʻchirish"
      hint={
        <>
          Barcha natijalari, davomati va toʻlovlari bilan oʻchirilganlarga oʻtadi: 30 kun ichida «Yana» (kompyuterda «Sozlamalar») → «Oʻchirilganlar»dan tiklash
          mumkin.
          {s.telegramLinked && " Vaqtincha toʻxtatish uchun bloklash yaxshiroq."}
        </>
      }
    >
      <p className="mb-2 break-words text-sm">Tasdiqlash uchun «{first}» deb yozing:</p>
      <div className="flex flex-col gap-2 sm:flex-row">
        <input
          aria-label="Oʻchirishni tasdiqlash"
          className="input h-10 sm:h-9 sm:flex-1"
          placeholder={first}
          value={confirm}
          onChange={(e) => setConfirm(e.target.value)}
        />
        <button className="btn-danger btn-sm" disabled={confirm.trim().toLowerCase() !== first.toLowerCase() || del.isPending} onClick={() => del.mutate()}>
          <Trash2 size={13} /> Oʻchirish
        </button>
      </div>
    </Section>
  );
}
