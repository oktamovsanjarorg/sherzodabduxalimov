import { useState } from "react";
import { BottomNav } from "../components/BottomNav";
import { Button } from "../components/Button";
import { Chips, Segment } from "../components/Choice";
import { Field, Input, Search, Textarea } from "../components/Field";
import { Card, CardHead } from "../components/layout";
import { Sheet } from "../components/Sheet";
import { EmptyState, ErrorState } from "../components/States";
import { IconBars, IconHome, IconPen, IconUser } from "./icons";

const SEG = [
  { value: "all", label: "Hammasi" },
  { value: "wait", label: "Kutilmoqda" },
  { value: "done", label: "Baholangan" },
] as const;
const CHIPS = [
  { value: "all", label: "Hammasi", count: 43 },
  { value: "debt", label: "Qarzdor", count: 7 },
  { value: "9a", label: "9-A guruh" },
  { value: "9b", label: "9-B guruh" },
  { value: "10a", label: "10-A guruh" },
] as const;
const NAV = [
  { key: "today", label: "Bugun", icon: <IconHome /> },
  { key: "essay", label: "Esse", icon: <IconPen />, badge: 2 },
  { key: "results", label: "Natijalar", icon: <IconBars /> },
  { key: "profile", label: "Profil", icon: <IconUser /> },
] as const;

function Fields() {
  const [seg, setSeg] = useState<(typeof SEG)[number]["value"]>("all");
  const [chip, setChip] = useState<(typeof CHIPS)[number]["value"]>("all");
  const [name, setName] = useState("");
  return (
    <Card data-testid="kit-fields">
      <CardHead title="Maydon va filtr" />
      <div className="flex flex-col gap-3">
        <Segment label="Esse holati" options={SEG} value={seg} onChange={setSeg} />
        <Chips label="Guruh" options={CHIPS} value={chip} onChange={setChip} />
        <Search label="Ism boʻyicha qidirish" />
        <Field label="Ism va familiya" hint="Guvohnomadagidek yozing.">
          <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Masalan, Dilnoza Karimova" />
        </Field>
        <Field label="Telefon" error="Raqam 9 ta belgidan iborat boʻlishi kerak.">
          <Input invalid defaultValue="90 123 45" inputMode="tel" />
        </Field>
        <Field label="Izoh">
          <Textarea placeholder="Ustozga nima demoqchisiz?" />
        </Field>
      </div>
    </Card>
  );
}

function States() {
  const [open, setOpen] = useState(false);
  const [retried, setRetried] = useState(0);
  return (
    <Card data-testid="kit-states">
      <CardHead title="Holatlar va oyna" />
      <div className="flex flex-col gap-3">
        <ErrorState text={retried ? `Qayta urinildi: ${retried} marta.` : "Internetni tekshirib, qayta urining."} onRetry={() => setRetried((n) => n + 1)} />
        <EmptyState
          title="Hali esse yoʻq"
          text="Birinchi esseni yuborsangiz, ustoz bahosi shu yerda chiqadi."
          action={<Button onClick={() => setOpen(true)}>Toʻlovni belgilash</Button>}
        />
      </div>
      <Sheet open={open} onClose={() => setOpen(false)} title="Dilnoza Karimova, dekabr">
        <Field label="Summa">
          <Input defaultValue="350 000" inputMode="numeric" />
        </Field>
        <Button full onClick={() => setOpen(false)}>
          350 000 soʻm qabul qilindi
        </Button>
        <Button full variant="sec" onClick={() => setOpen(false)}>
          Bekor qilish
        </Button>
      </Sheet>
    </Card>
  );
}

export function FormsSection() {
  const [tab, setTab] = useState<(typeof NAV)[number]["key"]>("today");
  return (
    <div className="grid items-start gap-3 lg:grid-cols-2">
      <Fields />
      <States />
      <div className="overflow-hidden rounded-ds-card lg:col-span-2" data-testid="kit-nav">
        <BottomNav items={NAV} active={tab} onChange={setTab} />
      </div>
    </div>
  );
}
