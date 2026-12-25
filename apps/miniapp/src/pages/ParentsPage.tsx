import { Button, Card, CardHead, ErrorState, List, PageHead, Row, Skeleton, Tag } from "@onatili/ui";
import { useQuery } from "@tanstack/react-query";
import { CheckCircle2, Copy, Phone, Send } from "lucide-react";
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Initials } from "../components/Initials";
import { InnerPage } from "../components/InnerPage";
import { QrCode } from "../components/QrCode";
import { api, type MyParents } from "../lib/api";
import { hapticResult, openExternal, requestOwnPhone } from "../lib/telegram";
import { R } from "../lib/routes";
import { useAuth } from "../store/auth";

type Parent = MyParents["parents"][number];
const STATUS = {
  APPROVED: { tone: "ok", label: "Tasdiqlangan" },
  PENDING: { tone: "warn", label: "Kutilmoqda" },
  REJECTED: { tone: "bad", label: "Rad etilgan" },
} as const;

/** Bot raqamni yoki ota-ona soʻrovini qabul qilgach, sahifa oʻzi yangilanadi */
function useMePoll() {
  const { token, user, setSession } = useAuth();
  const me = useQuery({ queryKey: ["me-poll"], queryFn: api.me, refetchInterval: 3000 });
  useEffect(() => {
    if (!me.data || !token) return;
    if (me.data.phone !== user?.phone || me.data.parentStatus !== user?.parentStatus || me.data.trial.limited !== user?.trial.limited) {
      if (me.data.parentStatus !== "NONE" && user?.parentStatus === "NONE") hapticResult("success");
      setSession(token, me.data);
    }
  }, [me.data, token, user, setSession]);
}

function Connected({ parents }: { parents: Parent[] }) {
  return (
    <Card flush data-testid="parents-list">
      <CardHead title="Ulanganlar" className="!mb-0 px-4 pb-1 pt-4" />
      <List>
        {parents.map((p) => (
          <Row
            key={p.id}
            // Qatorda belgi joyi 30px: manfiy chet 40px doirani oʻrtada ushlaydi
            icon={<Initials name={p.name} className="-my-[5px] size-10 text-[15px]" />}
            title={<span className="[overflow-wrap:anywhere]">{p.name}</span>}
            // Sabab oʻsha rad etilgan ota-onaning oʻzi tagida
            sub={p.status === "REJECTED" && p.rejectReason ? `Sabab: ${p.rejectReason}` : p.status === "PENDING" ? "Ustoz tasdiqlaydi" : undefined}
            value={<Tag tone={STATUS[p.status].tone}>{STATUS[p.status].label}</Tag>}
          />
        ))}
      </List>
    </Card>
  );
}

/** Raqami yoʻq oʻquvchi: ustoz ota-onani tekshira olishi uchun avval oʻz raqami kerak */
function PhoneStep({ botUrl }: { botUrl: string }) {
  const [asked, setAsked] = useState(false);
  return (
    <Card data-testid="parents-phone">
      <CardHead title="Avval oʻz raqamingizni ulashing" className="!mb-1" />
      <p className="text-ds-sm text-ds-ink2">Telegramʼdagi raqamingiz ustozga boradi. Keyin ota-onangizga havola yuborasiz.</p>
      <Button
        full
        className="mt-3"
        onClick={() => {
          setAsked(true);
          void requestOwnPhone(`${botUrl}?start=phone`);
        }}
      >
        <Phone size={20} aria-hidden="true" /> Raqamni ulashish
      </Button>
      {asked && <p className="mt-2 text-ds-sm text-ds-ink2">Raqam yuborilgach, bu yer oʻzi yangilanadi.</p>}
    </Card>
  );
}

/** Taklif: Telegram, nusxa va QR — uchalasida bitta havola */
function Invite({ data, first }: { data: MyParents; first: boolean }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(data.inviteUrl);
      hapticResult("success");
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      /* Baʼzi webviewʼlarda nusxalash yopiq: Telegramʼda yuborish va QR ishlaydi */
    }
  };
  return (
    <>
      <Card data-testid="parents-invite">
        <CardHead title={first ? "Ota-onangizni ulang" : "Yana bir kishini ulash"} className="!mb-1" />
        <p className="text-ds-sm text-ds-ink2">Havolani otangiz yoki onangizga yuboring. Ular raqamini ulashadi, ustoz tasdiqlaydi.</p>
        <Button full className="mt-3" onClick={() => openExternal(data.shareUrl)}>
          <Send size={20} aria-hidden="true" /> Telegramʼda yuborish
        </Button>
        <Button full variant="sec" className="mt-2" onClick={() => void copy()}>
          {copied ? <CheckCircle2 size={20} aria-hidden="true" /> : <Copy size={20} aria-hidden="true" />} {copied ? "Nusxalandi" : "Havolani nusxalash"}
        </Button>
        <div className="mt-4 flex items-center gap-3 border-t border-ds-line pt-4">
          <QrCode text={data.inviteUrl} label="Taklif havolasining QR kodi" className="size-36 flex-none" />
          <div className="min-w-0 flex-1">
            <p className="font-[650]">Yoningizdami?</p>
            <p className="mt-1 text-ds-sm text-ds-ink2">Telefoni kamerasini shu kodga tutsin, bot oʻzi ochiladi.</p>
          </div>
        </div>
      </Card>
      <p className="px-1.5 text-ds-sm text-ds-ink2">Havolani oʻzingizning boshqa hisobingizga yubormang: ustoz rad etadi.</p>
    </>
  );
}

/** Profil → Ota-onam: kim ulangani va yana bir kishini ulash (havola yoki QR) */
export function ParentsPage() {
  const navigate = useNavigate();
  const hasPhone = useAuth((s) => Boolean(s.user?.phone));
  useMePoll();
  const query = useQuery({ queryKey: ["my-parents"], queryFn: api.myParents, refetchInterval: hasPhone ? 3000 : false });
  const data = query.data;
  const active = data?.parents.filter((p) => p.status !== "REJECTED").length ?? 0;
  return (
    <InnerPage back={() => navigate(R.profile)} testId="parents-page">
      <PageHead title="Ota-onam" sub="Ular davomat, baho va toʻlovni koʻrib turadi" />
      {data ? (
        <>
          {data.parents.length > 0 && <Connected parents={data.parents} />}
          {!hasPhone ? (
            <PhoneStep botUrl={data.inviteUrl.replace(/\?start=.*$/, "")} />
          ) : (
            active < data.maxParents && <Invite data={data} first={active === 0} />
          )}
        </>
      ) : query.isError ? (
        <ErrorState text="Internetni tekshirib, qayta urinib koʻring." onRetry={() => void query.refetch()} />
      ) : (
        <Card aria-busy="true" aria-label="Yuklanmoqda">
          <Skeleton className="h-24" />
        </Card>
      )}
    </InnerPage>
  );
}
