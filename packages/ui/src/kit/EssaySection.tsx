import { useState } from "react";
import { Bands, type Band } from "../components/Bands";
import { Tag } from "../components/bits";
import { AiNote, Score, TeacherNote } from "../components/Ink";
import { Card, CardHead, Hero } from "../components/layout";
import { List, Row } from "../components/List";
import { AttendanceStrip, Grade, type AttendanceDay } from "../components/Marks";
import { SheetAdd, SheetImage } from "../components/SheetImage";

const GROUPS = ["Topshiriq", "Topshiriq", "Topshiriq", "Yaxlitlik", "Yaxlitlik", "Yaxlitlik", "Savod", "Savod", "Uslub", "Uslub", "Lugʻat", "Lugʻat"];
const bands = (scores: number[]): Band[] => scores.map((score, i) => ({ score, max: 2, group: GROUPS[i] ?? "" }));
const sum = (b: Band[]) => b.reduce((s, x) => s + x.score, 0);

const TEACHER = bands([2, 2, 1.5, 2, 2, 1.5, 1.5, 1, 2, 1.5, 2, 2]);
const AI = bands([2, 1.5, 1, 2, 1.5, 1.5, 1, 0.5, 1.5, 1.5, 2, 1.5]);
const WEAK = bands([1.5, 1.5, 1, 2, 1.5, 1.5, 1, 0.5, 1.5, 1.5, 2, 1.5]);
const MARKS = [
  { x: 0.3, y: 0.205, width: 0.22, label: "vergul" },
  { x: 0.52, y: 0.41, width: 0.18, label: "imlo" },
  { x: 0.2, y: 0.565, width: 0.3, label: "takror" },
  { x: 0.7, y: 0.77, width: 0.2, label: "vergul" },
];

const DAYS: AttendanceDay[] = [4, 5, 4, 5, 4, 0, 5, 5].map((g) => (g ? { status: "present", grade: g } : { status: "absent" }));

/** Daraja va davomat chizigʻi: "Bugun", "Natijalar" va ota-ona ekranida bir xil */
function Marks() {
  return (
    <Card data-testid="kit-marks">
      <CardHead title="Daraja va davomat" />
      <div className="flex items-center gap-3">
        <Grade value="B+" />
        <div className="min-w-0 flex-1">
          <p className="font-[550]">Milliy sinov, 13-dekabr</p>
          <p className="text-ds-sm text-ds-ink2">216 kishidan 41-oʻrin</p>
        </div>
      </div>
      <AttendanceStrip className="mt-3" label="8 darsdan 7 tasiga keldi" days={[...DAYS, { status: "late", grade: 4 }, { status: "none" }]} />
    </Card>
  );
}

function Sheets() {
  const [opened, setOpened] = useState(0);
  return (
    <Card data-testid="kit-sheet">
      <CardHead title="Varaq va belgilar" right={opened ? <Tag tone="mute">{opened}-varaq ochildi</Tag> : undefined} />
      <div className="mx-auto max-w-[300px]">
        <SheetImage alt="1-varaq" marks={MARKS} />
      </div>
      <div className="mt-3 flex gap-2">
        <SheetImage thumb alt="1-varaq" onClick={() => setOpened(1)} />
        <SheetImage thumb alt="2-varaq" onClick={() => setOpened(2)} />
        <SheetAdd thumb onClick={() => setOpened(3)} />
      </div>
    </Card>
  );
}

/** Siyoh va qalam: ustoz bahosi va AI taxmini hech qachon bir xil koʻrinmaydi */
export function EssaySection() {
  return (
    <div className="grid items-start gap-3 lg:grid-cols-2">
      <Hero data-testid="kit-ink">
        <div className="flex items-center justify-between gap-2.5">
          <Score value={sum(TEACHER)} max={24} size="xl" />
          <p className="text-ds-sm text-ds-on-deep">Ustoz bahosi</p>
        </div>
        <Bands bands={TEACHER} showKey />
      </Hero>
      <Card data-testid="kit-pencil">
        <CardHead title="AI taxmini" right={<Tag tone="ai">Yakuniy baho emas</Tag>} />
        <div className="mb-3 flex items-end justify-between gap-2.5">
          <Score value={sum(AI)} max={24} ai size="lg" />
          <p className="text-ds-sm text-ds-ink2">Ustoz koʻrib chiqadi</p>
        </div>
        <Bands bands={AI} ai showKey />
        <AiNote className="mt-3.5">5 ta vergul qoʻyilmagan: kirish soʻzlardan keyin.</AiNote>
      </Card>
      <Card data-testid="kit-teacher">
        <CardHead title="Ustoz soʻzi va zaif band" />
        <TeacherNote who="Sherzod Abduxalimov" when="bugun 16:40">
          Xulosa qismi kuchli chiqibdi. Punktuatsiyaga eʼtibor bering: ergash gapli qoʻshma gaplarda vergul tushib qolgan.
        </TeacherNote>
        <div className="mt-3.5">
          <Bands bands={WEAK} size="wide" showKey />
        </div>
      </Card>
      <Card flush data-testid="kit-bands-list">
        <CardHead title="Roʻyxatda" className="!mb-0 px-4 pb-0.5 pt-3.5" />
        <List>
          <Row title="Texnologiya va muloqot" sub="Bugun, ustoz baholadi" value={<Bands bands={TEACHER} size="mini" />} chevron onClick={() => undefined} />
          <Row title="Kitob oʻqish foydasi" sub="Kecha, AI taxmini" value={<Bands bands={AI} size="mini" ai />} chevron onClick={() => undefined} />
          <Row
            title="AI taxmini bilan farq"
            sub="Ustoz 3,5 ball koʻp qoʻydi"
            value={
              <span className="flex items-center gap-2.5">
                <Bands bands={WEAK} size="mid" className="max-lg:hidden" />
                <Score value={sum(AI)} max={24} ai />
              </span>
            }
          />
        </List>
      </Card>
      <Marks />
      <Sheets />
    </div>
  );
}
