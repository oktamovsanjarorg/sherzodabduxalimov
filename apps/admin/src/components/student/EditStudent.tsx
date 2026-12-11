import { CONTACT_RELATIONS, type ContactRelation, MAX_CONTACTS, type StudentDetail } from "@onatili/shared";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { api, errMsg } from "../../lib/api";
import { useToast } from "../../lib/toast";
import { Field, Modal, Spinner } from "../ui";

interface Contact {
  /** Faqat ro'yxat kaliti */
  key: number;
  relation: ContactRelation;
  name: string;
  phone: string;
}

function initial(s: StudentDetail) {
  const [firstName = "", ...rest] = s.name.split(" ");
  return {
    firstName,
    lastName: rest.join(" "),
    phone: s.phone ?? "",
    birthDate: s.info.birthDate ?? "",
    school: s.info.school ?? "",
    address: s.info.address ?? "",
    note: s.info.note ?? "",
  };
}
type Form = ReturnType<typeof initial>;

/** Saqlash: ism/telefon faqat o'zgargan bo'lsa yuboriladi (Telegram'dagi ism bekorga qotib qolmasin) */
function useSave(s: StudentDetail, onClose: () => void) {
  const toast = useToast();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ f, contacts }: { f: Form; contacts: Contact[] }) => {
      const was = initial(s);
      const renamed = f.firstName.trim() !== was.firstName || f.lastName.trim() !== was.lastName;
      const rephoned = f.phone.trim() !== was.phone;
      if (renamed || rephoned)
        await api.updateStudent(s.studentId, {
          ...(renamed ? { firstName: f.firstName.trim(), lastName: f.lastName.trim() || null } : {}),
          ...(rephoned ? { phone: f.phone.trim() || null } : {}),
        });
      return api.saveStudentInfo(s.studentId, {
        birthDate: f.birthDate || null,
        school: f.school,
        address: f.address,
        note: f.note,
        contacts: contacts.filter((c) => c.phone.trim() || c.name.trim()).map(({ relation, name, phone }) => ({ relation, name, phone })),
      });
    },
    onSuccess: (d) => {
      toast("Saqlandi");
      qc.setQueryData(["student", s.studentId], d);
      for (const k of ["roster", "groups", "users"]) void qc.invalidateQueries({ queryKey: [k] });
      onClose();
    },
    // Ism saqlanib, qo'shimcha ma'lumot o'tmagan bo'lishi mumkin: kartada haqiqiy holat ko'rinsin
    onError: (e) => {
      toast(errMsg(e), "error");
      void qc.invalidateQueries({ queryKey: ["student", s.studentId] });
    },
  });
}

/** O'quvchining hamma ma'lumoti bitta oynada: ism, telefon, ota-ona raqamlari va qo'shimcha */
export function EditStudent({ s, onClose, addContact = false }: { s: StudentDetail; onClose: () => void; addContact?: boolean }) {
  const [f, setF] = useState(() => initial(s));
  const [contacts, setContacts] = useState<Contact[]>(() => {
    const list = s.info.contacts.map((c, key) => ({ key, relation: c.relation, name: c.name ?? "", phone: c.phone }));
    return addContact || !list.length ? [...list, blank(list)] : list;
  });
  const save = useSave(s, onClose);
  const set = (k: keyof Form) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  return (
    <Modal
      title="O'quvchi ma'lumotlari"
      onClose={onClose}
      footer={
        <>
          <button className="btn-secondary" onClick={onClose}>
            Bekor qilish
          </button>
          <button className="btn-primary" disabled={f.firstName.trim().length < 2 || save.isPending} onClick={() => save.mutate({ f, contacts })}>
            {save.isPending && <Spinner />} Saqlash
          </button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <Field label="Ism">
            <input className="input" value={f.firstName} onChange={set("firstName")} />
          </Field>
          <Field label="Familiya">
            <input className="input" value={f.lastName} onChange={set("lastName")} />
          </Field>
        </div>
        <Field label="O'quvchi telefoni">
          <input className="input" type="tel" inputMode="tel" placeholder="90 123 45 67" value={f.phone} onChange={set("phone")} />
        </Field>
        <Contacts list={contacts} onChange={setContacts} focusLast={addContact} />
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Tug'ilgan sana">
            <input className="input" type="date" value={f.birthDate} onChange={set("birthDate")} />
          </Field>
          <Field label="Maktab, sinf">
            <input className="input" placeholder="Masalan: 12-maktab, 10-sinf" maxLength={120} value={f.school} onChange={set("school")} />
          </Field>
        </div>
        <Field label="Manzil">
          <input className="input" maxLength={200} value={f.address} onChange={set("address")} />
        </Field>
        <Field label="Izoh" hint="Faqat ustoz va yordamchilarga ko'rinadi">
          <textarea className="textarea min-h-[80px]" maxLength={1000} value={f.note} onChange={set("note")} />
        </Field>
      </div>
    </Modal>
  );
}

const blank = (list: Contact[]): Contact => ({
  key: Math.max(-1, ...list.map((c) => c.key)) + 1,
  relation: list.some((c) => c.relation === "Onasi") ? (list.some((c) => c.relation === "Otasi") ? "Boshqa" : "Otasi") : "Onasi",
  name: "",
  phone: "",
});

function Contacts({ list, onChange, focusLast }: { list: Contact[]; onChange: (l: Contact[]) => void; focusLast: boolean }) {
  const patch = (key: number, d: Partial<Contact>) => onChange(list.map((c) => (c.key === key ? { ...c, ...d } : c)));
  return (
    <fieldset>
      <legend className="label">Ota-ona raqamlari</legend>
      <div className="space-y-2">
        {list.map((c, i) => (
          <div key={c.key} className="grid grid-cols-[7rem_1fr_auto] gap-2 rounded-xl border border-line p-2">
            <select className="input px-2" aria-label="Kimi" value={c.relation} onChange={(e) => patch(c.key, { relation: e.target.value as ContactRelation })}>
              {CONTACT_RELATIONS.map((r) => (
                <option key={r}>{r}</option>
              ))}
            </select>
            <input
              className="input"
              aria-label="Ismi (ixtiyoriy)"
              placeholder="Ismi (ixtiyoriy)"
              maxLength={120}
              value={c.name}
              onChange={(e) => patch(c.key, { name: e.target.value })}
            />
            <button
              type="button"
              className="btn-ghost h-11 px-3 sm:h-10"
              aria-label="Raqamni olib tashlash"
              onClick={() => onChange(list.filter((x) => x.key !== c.key))}
            >
              <Trash2 size={15} />
            </button>
            <input
              className="input col-span-3"
              type="tel"
              inputMode="tel"
              aria-label="Telefon raqami"
              placeholder="Telefon: 90 123 45 67"
              autoFocus={focusLast && i === list.length - 1}
              value={c.phone}
              onChange={(e) => patch(c.key, { phone: e.target.value })}
            />
          </div>
        ))}
      </div>
      {list.length < MAX_CONTACTS && (
        <button type="button" className="btn-secondary btn-sm mt-2" onClick={() => onChange([...list, blank(list)])}>
          <Plus size={14} /> Raqam qo'shish
        </button>
      )}
    </fieldset>
  );
}
