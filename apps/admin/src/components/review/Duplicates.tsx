import { type DuplicateRow, formatPhone } from "@onatili/shared";
import { Button, Card, EmptyState } from "@onatili/ui";
import { useState } from "react";
import { Link } from "react-router-dom";
import { R } from "../../lib/routes";
import { useDuplicates } from "../../lib/students";
import { MergeSheet } from "./MergeSheet";

/** «Ikki marta kiritilganlar»: qabul qilingan oʻquvchi va qoʻlda kiritilgan oʻxshash yozuv */
export function Duplicates() {
  const rows = useDuplicates().data ?? [];
  if (!rows.length) return <EmptyState title="Takroriy yozuv yoʻq" text="Hamma oʻquvchi bir martadan kiritilgan." />;
  return (
    <>
      <p className="px-1 text-ds-sm text-ds-ink2">Botga kirgan hisob va siz qoʻlda kiritgan yozuv oʻxshash. Bitta odam boʻlsa, birlashtiring.</p>
      {rows.map((r) => (
        <Duplicate key={r.placeholder.id} r={r} />
      ))}
    </>
  );
}

function Duplicate({ r: { student: s, placeholder: p } }: { r: DuplicateRow }) {
  const [open, setOpen] = useState(false);
  const bot = ["Botga kirgan", s.groupName ?? "Guruhsiz", s.phone && formatPhone(s.phone), s.username && `@${s.username}`].filter(Boolean).join(", ");
  const own = ["Siz kiritgan", p.groupName ?? "Guruhsiz", p.attendance > 0 && `davomati ${p.attendance} ta`].filter(Boolean).join(", ");
  // Birlashtirilganda qoʻlda kiritilgan yozuvning guruhi ustun (ustoz oʻzi yozgan)
  const moves = p.groupName && s.groupName && p.groupName !== s.groupName;
  return (
    <Card className="flex flex-col gap-3">
      <Who id={s.id} name={s.name} about={bot} />
      <Who id={p.id} name={p.name} about={own} />
      {moves && <p className="text-ds-sm text-ds-gold">Birlashsa, {p.groupName} guruhiga oʻtadi.</p>}
      <Button size="sm" full className="min-h-ds-tap sm:max-w-md" onClick={() => setOpen(true)}>
        Birlashtirish
      </Button>
      {open && (
        <MergeSheet
          who={{ id: s.id, name: s.name, about: bot, label: "Botga kirgan" }}
          targets={[{ kind: "link", id: p.id, name: p.name, about: own }]}
          onClose={() => setOpen(false)}
        />
      )}
    </Card>
  );
}

const Who = ({ id, name, about }: { id: string; name: string; about: string }) => (
  <Link to={R.student(id)} className="block min-w-0">
    <span className="block break-words font-[650]">{name}</span>
    <span className="block break-words text-ds-sm text-ds-ink2">{about}</span>
  </Link>
);
