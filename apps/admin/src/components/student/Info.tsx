import { phoneKey, type StudentDetail } from "@onatili/shared";
import { Pencil, Phone, Plus } from "lucide-react";
import { type ReactNode, useState } from "react";
import { Badge } from "../ui";
import { EditStudent } from "./EditStudent";
import { Section } from "./shared";

/** «Tahrirlash» tugmasi va oynasi: karta tepasida, Umumiy'da va Sozlamalar'da bir xil */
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

/** Umumiy: ustoz kiritgan qo'shimcha ma'lumot. Hech narsa yo'q bo'lsa, nima kiritish mumkinligi aytiladi */
export function StudentInfoCard({ s }: { s: StudentDetail }) {
  const i = s.info;
  const rows = [
    ["Tug'ilgan sana", i.birthDate && dmy(i.birthDate)],
    ["Maktab, sinf", i.school],
    ["Manzil", i.address],
    ["Izoh", i.note],
  ].filter((r): r is [string, string] => !!r[1]);
  return (
    <Section title="Ma'lumotlar">
      {rows.length || i.contacts.length ? (
        <div className="space-y-3">
          <ContactList s={s} />
          {rows.length > 0 && (
            <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
              {rows.map(([k, v]) => (
                <div key={k} className="min-w-0">
                  <dt className="text-xs text-ink-3">{k}</dt>
                  <dd className="whitespace-pre-line break-words font-semibold">{v}</dd>
                </div>
              ))}
            </dl>
          )}
        </div>
      ) : (
        <p className="text-sm text-ink-3">Ota-ona raqami, tug'ilgan sana, maktab, manzil va izoh kiritishingiz mumkin.</p>
      )}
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

/** Karta tepasida: ota-onaga bir bosishda qo'ng'iroq. Qo'lda kiritilgan va botga ulangan raqamlar, takrorsiz */
export function ParentCalls({ s }: { s: StudentDetail }) {
  const linked = s.parentList.flatMap((p) => (p.status === "APPROVED" && p.phone ? [{ relation: p.relation ?? "Ota-ona", phone: p.phone }] : []));
  const known = new Set(s.info.contacts.map((c) => phoneKey(c.phone)));
  const calls = [...s.info.contacts, ...linked.filter((p) => !known.has(phoneKey(p.phone)))];
  return (
    <div className="mt-2 flex flex-wrap gap-2">
      {calls.map((c) => (
        <a key={c.phone} data-button href={`tel:${c.phone}`} className="btn btn-sm bg-brand-soft text-brand-dark hover:bg-surface-4">
          <Phone size={13} /> {c.relation} <span className="tabular-nums max-sm:hidden">{c.phone}</span>
        </a>
      ))}
      {!calls.length && (
        <EditButton s={s} addContact className="btn-secondary btn-sm">
          <Plus size={13} /> Ota-ona raqami
        </EditButton>
      )}
    </div>
  );
}

/** Ota-ona bo'limi: qo'ng'iroq uchun raqamlar */
export function ParentContacts({ s }: { s: StudentDetail }) {
  return (
    <Section title="Ota-ona raqamlari" hint="Qo'ng'iroq uchun, o'zingiz kiritasiz. Davomat va natija xabarlari faqat botga ulangan ota-onaga boradi.">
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
