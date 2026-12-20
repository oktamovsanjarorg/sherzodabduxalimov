import { useState } from "react";
import { Blocker, Lock, StaleBar } from "../components/Blocker";
import { Button } from "../components/Button";
import { DateField } from "../components/DateField";
import { Flow } from "../components/Flow";
import { Card, CardHead } from "../components/layout";
import { Pane, Stat } from "../components/Pane";
import { Tabs } from "../components/Tabs";
import { Check, Kbd, Switch } from "../components/Toggles";

const TABS = [
  { value: "staff", label: "Xodimlar" },
  { value: "groups", label: "Guruhlar" },
  { value: "rights", label: "Ruxsatlar" },
] as const;
const STEPS = [
  { label: "Tayyorlash", left: "Hammasi tayyor" },
  { label: "Yigʻish", left: "12 ta qoldi" },
  { label: "Baholash", left: "31 ta qoldi" },
  { label: "Yuborish", left: "43 ta qoldi" },
];

function Switches() {
  const [send, setSend] = useState(true);
  const [a, setA] = useState(true);
  const [b, setB] = useState(false);
  return (
    <Card data-testid="kit-switches">
      <CardHead title="Switch, Check, Kbd" />
      <Switch
        label="Natijani ota-onaga yuborish"
        result={send ? "Saqlangach ota-onalarga yuboriladi" : "Ota-onalarga yuborilmaydi"}
        checked={send}
        onChange={setSend}
      />
      <div className="flex items-center gap-1">
        <Check label="Baholash ruxsati" checked={a} onChange={setA} />
        <Check label="Toʻlov ruxsati" checked={b} onChange={setB} />
        <span className="text-ds-sm text-ds-ink2">Ruxsatlar</span>
      </div>
      <div className="flex items-center gap-2">
        <Button size="sm">Saqlash</Button>
        <Kbd>Ctrl</Kbd>
        <Kbd>Enter</Kbd>
      </div>
    </Card>
  );
}

function Dates() {
  const [d, setD] = useState("2026-12-18");
  return (
    <Card data-testid="kit-dates">
      <CardHead title="Sana maydoni" />
      <DateField label="Toʻlov sanasi" value={d} onChange={setD} />
      <DateField label="Tugʻilgan kun" value="" onChange={setD} error="Sanani tanlang." />
    </Card>
  );
}

export function PanelSection() {
  const [tab, setTab] = useState<(typeof TABS)[number]["value"]>("staff");
  return (
    <div className="grid items-start gap-3 lg:grid-cols-2" data-testid="kit-panel-parts">
      <Card className="lg:col-span-2" data-testid="kit-tabs">
        <Tabs label="Sozlamalar boʻlimlari" options={TABS} value={tab} onChange={setTab} />
        <Flow label="Sinov qadamlari" steps={STEPS} current={1} />
      </Card>
      <div className="grid gap-3 lg:col-span-2 lg:grid-cols-[1fr_2fr]" data-testid="kit-panes">
        <Pane title="Koʻrsatkich">
          <Stat label="Davomat" value="92%" note="oʻtgan oy 88%" big />
          <Stat label="Qarzdorlar" value="7" note="oʻtgan oy 9" />
        </Pane>
        <Pane title="Tafsilot" actions={<Lock who="Nodira" />}>
          <StaleBar since="14:02" />
          <Blocker
            icon={<span>🔒</span>}
            title="Ish band"
            text="Nodira shu varaqni ochgan. 10 daqiqadan keyin oʻzi boʻshaydi."
            action={<Button variant="sec">Keyingisiga oʻtish</Button>}
          />
        </Pane>
      </div>
      <Switches />
      <Dates />
    </div>
  );
}
