import { ESSAY_REQUIREMENTS, essayTrend, formatWhen, type MyEssaySummary } from "@onatili/shared";
import { Bands, Button, Card, CardHead, ErrorState, List, Page, PageHead, Row, Score, Skeleton, Tag, fmtScore } from "@onatili/ui";
import { useQuery } from "@tanstack/react-query";
import { Camera } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { api } from "../../lib/api";
import { R } from "../../lib/routes";
import { haptic } from "../../lib/telegram";
import { TrialUsed } from "./TrialUsed";
import { averageBands, emptyBands } from "./trend";

/** Qatorning oʻng tomoni: ball (siyoh yoki qalam) yoki holat belgisi */
function Value({ e }: { e: MyEssaySummary }) {
  if (e.status === "AI_CHECKING") return <Tag tone="mute">Tekshirilmoqda</Tag>;
  if (e.status === "AI_FAILED") return <Tag tone="bad">Tekshirilmadi</Tag>;
  if (e.status === "AWAITING_PAYMENT") return <Tag tone="warn">Toʻlov kutilmoqda</Tag>;
  if (e.status === "SUBMITTED") return <Tag tone="mute">Ustoz tekshirmoqda</Tag>;
  if (e.status === "DRAFT") return <Tag tone="warn">Qoralama</Tag>;
  return e.score ? <Score value={e.score.total} max={e.score.max} ai={e.source === "AI"} /> : null;
}

function whoLine(e: MyEssaySummary): string {
  const when = formatWhen(Date.parse(e.createdAt)).toLowerCase();
  if (e.source === "TEACHER") return `${e.groupEssay ? "Guruh essesi, ustoz" : "Ustoz"} bahosi, ${when}`;
  if (e.source === "AI") return `AI taxmini, ${when}`;
  return `${e.mode === "AI" ? "AI" : "Ustoz"}, ${when}`;
}

function EssayRow({ e }: { e: MyEssaySummary }) {
  const navigate = useNavigate();
  const graded = e.bands.length > 0 && (e.status === "AI_CHECKED" || e.status === "REVIEWED");
  return (
    <Row
      title={<span className="line-clamp-2">{e.prompt}</span>}
      sub={
        <>
          <span className="block">{whoLine(e)}</span>
          {graded && <Bands bands={e.bands} ai={e.source === "AI"} size="mini" className="mt-1.5" />}
        </>
      }
      value={<Value e={e} />}
      href={R.essay(e.id)}
      onClick={(ev) => {
        ev.preventDefault();
        haptic();
        navigate(R.essay(e.id));
      }}
    />
  );
}

/** Oxirgi esselarning oʻrtachasi: 12 ustun va eng zaif band */
function TrendCard({ list }: { list: MyEssaySummary[] }) {
  const t = essayTrend(list);
  if (!t || t.count < 2) return null;
  return (
    <Card data-testid="essay-trend">
      <CardHead
        title={`Oxirgi ${t.count} esse oʻrtachasi`}
        right={
          <span className="font-ds-serif text-[26px] font-semibold leading-none">
            {fmtScore(t.avgTotal)}
            <small className="font-ds text-[14px] font-medium text-ds-ink2"> / 24</small>
          </span>
        }
      />
      <Bands bands={averageBands(list)} showKey />
      {t.weakest && (
        <p className="mt-2.5 text-ds-sm">
          Eng zaif band: <b className="text-ds-pen">{t.weakest.label.toLowerCase()}</b>. Oxirgi {t.count} esseda oʻrtacha {fmtScore(t.weakest.avg)}.
        </p>
      )}
    </Card>
  );
}

function FirstEssay({ onSend }: { onSend: () => void }) {
  return (
    <>
      <Card className="flex flex-col items-center gap-3 text-center" data-testid="essay-empty">
        <Bands bands={emptyBands()} ai size="md" className="w-full" />
        <h2 className="text-ds-h2 font-[650]">Birinchi essengizni yuboring</h2>
        <p className="max-w-xs text-ds-sm text-ds-ink2">
          Qogʻozga yozing va suratga oling. AI har bandga taxminiy ball qoʻyadi, xatolarni varaqning oʻzida koʻrsatadi.
        </p>
        <Button full onClick={onSend}>
          <Camera size={20} aria-hidden="true" /> Esse yuborish
        </Button>
      </Card>
      <Card>
        <CardHead title="Esse talablari" />
        <ol className="list-decimal space-y-1 pl-5 text-ds-sm text-ds-ink2">
          {ESSAY_REQUIREMENTS.map((r) => (
            <li key={r}>{r}</li>
          ))}
        </ol>
      </Card>
    </>
  );
}

/** Esse tabi (maket ilova-03): yangi esse tugmasi, oxirgi esselar oʻrtachasi, esselar roʻyxati */
export function EssaysPage() {
  const navigate = useNavigate();
  const list = useQuery({
    queryKey: ["essays"],
    queryFn: api.essays,
    refetchInterval: (q) => (q.state.data?.some((e) => e.status === "AI_CHECKING") ? 5000 : false),
  });
  const cfg = useQuery({ queryKey: ["essay-config"], queryFn: api.essayConfig });
  const blocked = !!cfg.data?.aiTrialUsed;
  const left = cfg.data?.aiEnabled && !blocked ? cfg.data.aiDailyLimit - cfg.data.aiUsedToday : 0;
  const empty = list.data?.length === 0;
  const send = () => {
    haptic();
    navigate(R.essayNew);
  };
  const sub = empty ? "Milliy sertifikat mezoni boʻyicha: 12 band, 24 ball" : left > 0 ? `Bugun yana ${left} ta bepul AI tekshiruv` : undefined;

  return (
    <Page className="mx-auto w-full max-w-xl lg:max-w-5xl" data-testid="essays">
      <PageHead title="Esse" sub={sub} />
      {list.isError && !list.data && <ErrorState text="Internetni tekshirib, qayta urinib koʻring." onRetry={() => void list.refetch()} />}
      {list.isPending && (
        <Card aria-busy="true" aria-label="Yuklanmoqda">
          <Skeleton className="w-1/3" />
          <Skeleton className="mt-3 h-10" />
          <Skeleton className="mt-3 w-4/5" />
        </Card>
      )}
      {empty && <FirstEssay onSend={send} />}
      {list.data && !empty && (
        <div className="grid items-start gap-3 lg:grid-cols-2">
          <div className="flex min-w-0 flex-col gap-3">
            {blocked ? (
              <TrialUsed teacherPrice={cfg.data?.teacherPriceUzs ?? null} />
            ) : (
              <Button full onClick={send}>
                <Camera size={20} aria-hidden="true" /> Yangi esse
              </Button>
            )}
            <TrendCard list={list.data} />
          </div>
          <Card flush data-testid="essay-list">
            <List>
              {list.data.map((e) => (
                <EssayRow key={e.id} e={e} />
              ))}
            </List>
          </Card>
        </div>
      )}
    </Page>
  );
}
