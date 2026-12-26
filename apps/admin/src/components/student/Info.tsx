import { phoneKey, type StudentDetail } from "@onatili/shared";
import { Pencil, Phone, Plus } from "lucide-react";
import { type ReactNode, useState } from "react";
import { Badge } from "../ui";
import { EditStudent } from "./EditStudent";
import { Section } from "./shared";

/** «Tahrirlash» tugmasi va oynasi: raqam qo'shishda va «Sozlash»da bir xil */
export function EditButton({ s, children, className = "btn-secondary btn-sm", addContact }: EditButtonProps) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button className={className} onClick={() => setOpen(true)}>
        {children ?? (
          <>
            <Pencil size={13} /> Tahrirlash
          </>
        )}
      </button>
      {open && <EditStudent s={s} addContact={addContact} onClose={() => setOpen(false)} />}
    </>
  );
}
interface EditButtonProps {
  s: StudentDetail;
  children?: ReactNode;
  className?: string;
  addContact?: boolean;
}

const dmy = (d: string) => d.split("-").reverse().join(".");

/** «Sozlash»: ismi, raqami va ustoz kiritgan qo'shimcha ma'lumot */
export function StudentInfoCard({ s }: { s: StudentDetail }) {
  const i = s.info;
  const rows = [
    ["Ism", s.name],
    ["Telefon", s.phone],
    ["Telegram", s.username && `@${s.username}`],
    ["Tugʻilgan sana", i.birthDate && dmy(i.birthDate)],
    ["Maktab, sinf", i.school],
    ["Manzil", i.address],
    ["Izoh", i.note],
  ].filter((r): r is [string, string] => !!r[1]);
  return (
    <Section title="Maʼlumotlar">
      <div className="space-y-3">
        <dl className="grid gap-x-6 gap-y-2.5 sm:grid-cols-2">
          {rows.map(([k, v]) => (
            <div key={k} className="min-w-0">
              <dt className="text-ds-sm text-ds-ink2">{k}</dt>
              <dd className="whitespace-pre-line break-words font-semibold">{v}</dd>
            </div>
          ))}
        </dl>
        <ContactList s={s} />
      </div>
      <EditButton s={s} className="btn-secondary btn-sm mt-3" />
    </Section>
  );
}

/** Qo'lda kiritilgan raqamlar: bosilsa qo'ng'iroq. Shu raqam botda ham ulangan bo'lsa, belgi chiqadi */
export function ContactList({ s }: { s: StudentDetail }) {
  if (!s.info.contacts.length) return null;
  const linked = new Set(s.parentList.filter((p) => p.status === "APPROVED" && p.phone).map((p) => phoneKey(p.phone)));
  return (
    <ul className="space-y-2">
      {s.info.contacts.map((c, i) => (
        <li key={i} className="flex items-center gap-3 rounded-xl border border-line px-3 py-2 text-sm">
          <span className="min-w-0 flex-1">
            <span className="block truncate font-semibold">{[c.relation, c.name].filter(Boolean).join(" · ")}</span>
            <a href={`tel:${c.phone}`} className="inline-flex items-center gap-1 font-semibold text-brand">
              <Phone size={13} /> {c.phone}
            </a>
          </span>
          {linked.has(phoneKey(c.phone)) && <Badge tone="green">botda ulangan</Badge>}
        </li>
      ))}
    </ul>
  );
}

/** Ota-ona bo'limi: qo'ng'iroq uchun raqamlar */
export function ParentContacts({ s }: { s: StudentDetail }) {
  return (
    <Section title="Ota-ona raqamlari" hint="Qoʻngʻiroq uchun, oʻzingiz kiritasiz. Davomat va natija xabarlari faqat botga ulangan ota-onaga boradi.">
      <ContactList s={s} />
      <div className={`flex flex-wrap gap-2 ${s.info.contacts.length ? "mt-3" : ""}`}>
        <EditButton s={s} addContact className="btn-primary btn-sm">
          <Plus size={14} /> Raqam kiritish
        </EditButton>
        {s.info.contacts.length > 0 && <EditButton s={s} />}
      </div>
    </Section>
  );
}
