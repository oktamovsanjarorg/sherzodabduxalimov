import { ANNOUNCE_ROLE_LABELS, type AnnounceDetail, type DeliveryStatusName } from "@onatili/shared";
import { Button, Note } from "@onatili/ui";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CalendarX2, Copy, Pencil, RotateCcw, Trash2, Undo2 } from "lucide-react";
import { useState } from "react";
import { errMsg } from "../../lib/api";
import { announceApi, isLeaving, useAnnouncePhoto } from "../../lib/announce-api";
import { useToast } from "../../lib/toast";
import { MenuRow, PanelSheet } from "../PanelUi";
import { dayTime } from "../tg/tg-ui";
import { NameList, type NameLine } from "./NameList";
import { TelegramPreview } from "./TelegramPreview";

/** Bitta eʼlon hisoboti: kimga yetdi, kimga yetmadi va u bilan nima qilsa boʻladi */
export function PostSheet({ id, onEdit, onClose }: { id: string; onEdit: (id: string) => void; onClose: () => void }) {
  const q = useQuery({
    queryKey: ["announcement", id],
    queryFn: () => announceApi.get(id),
    refetchInterval: (s) => (s.state.data && isLeaving(s.state.data) ? 3000 : false),
  });
  const a = q.data;
  return (
    <PanelSheet title={!a || a.status === "SENT" ? "Eʼlon" : a.status === "SCHEDULED" ? "Rejalashtirilgan eʼlon" : "Qoralama"} onClose={onClose}>
      {q.isPending && <p className="py-6 text-center text-[14px] text-ds-ink2">Yuklanmoqda…</p>}
      {q.isError && !a && <Note tone="bad">{errMsg(q.error)}</Note>}
      {a && <Report a={a} onEdit={onEdit} onClose={onClose} />}
    </PanelSheet>
  );
}

const ROLE: Record<string, string> = Object.fromEntries(Object.entries(ANNOUNCE_ROLE_LABELS).map(([k, v]) => [k, v.replace(/lar$/, "")]));
/** Yetmaganining sababi: bloklagan yoki Telegram xatosi */
const reason = (r: AnnounceDetail["recipients"][number]) => (r.status === "BLOCKED" ? "botni bloklagan" : r.status === "FAILED" ? r.error : null);

function lines(a: AnnounceDetail, ...statuses: DeliveryStatusName[]): NameLine[] {
  return a.recipients
    .filter((r) => statuses.includes(r.status))
    .map((r) => ({
      key: r.id,
      name: r.name,
      sub: [ROLE[r.role] ?? r.role, r.username && `@${r.username}`, r.sentAt && dayTime(r.sentAt), reason(r), r.deleted && "oʻchirildi"]
        .filter(Boolean)
        .join(" · "),
    }));
}

function when(a: AnnounceDetail) {
  if (a.sentAt) return dayTime(a.sentAt);
  return a.scheduledAt ? `${dayTime(a.scheduledAt)} da yuboriladi, oʻsha paytdagi roʻyxat boʻyicha` : "Hali yuborilmagan";
}

function Report({ a, onEdit, onClose }: { a: AnnounceDetail; onEdit: (id: string) => void; onClose: () => void }) {
  const photo = useAnnouncePhoto(a.photoFileId);
  const [ask, setAsk] = useState<"recall" | "remove" | null>(null);
  const s = a.stats;
  const lost = lines(a, "FAILED", "BLOCKED");
  const queued = lines(a, "PENDING");
  const got = lines(a, "SENT");
  const first = a.recipients.find((r) => r.role === "STUDENT") ?? a.recipients[0];
  if (ask) return <Ask a={a} what={ask} onBack={() => setAsk(null)} onClose={onClose} />;
  return (
    <>
      <p className="text-[14px] text-ds-ink2">{[a.title, a.audienceLabel, when(a), a.silent && "ovozsiz", a.author].filter(Boolean).join(" · ")}</p>
      <TelegramPreview text={a.text} photo={photo} buttonText={a.buttonText} buttonUrl={a.buttonUrl} name={first?.name.split(" ")[0]} />
      {a.recalledAt && (
        <Note tone="bad">
          Qaytarib olingan: {dayTime(a.recalledAt)}. {s.sent} kishidan {s.deleted} tasida oʻchirildi.
        </Note>
      )}
      {a.status === "SENT" && (
        <div className="border-t border-ds-line">
          <p className="border-b border-ds-line py-3">
            <b className="font-[600]">
              {s.total} kishidan {s.sent} tasiga
            </b>{" "}
            yetdi
          </p>
          <NameList title={<span className="text-ds-pen">Yetmadi · {lost.length}</span>} lines={lost} total={lost.length} open={lost.length <= 5} />
          <NameList title={`Navbatda · ${queued.length}`} lines={queued} total={queued.length} />
          <NameList title={`Yetdi · ${got.length}`} lines={got} total={got.length} />
        </div>
      )}
      <Actions a={a} onEdit={onEdit} onAsk={setAsk} onClose={onClose} />
    </>
  );
}

/** Soʻrovdan keyin kanal ham, hisobot ham yangilanadi */
function useAct<T>(a: AnnounceDetail, fn: () => Promise<T>, done: (r: T) => void) {
  const toast = useToast();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: (r) => {
      done(r);
      void qc.invalidateQueries({ queryKey: ["announcements"] });
      void qc.invalidateQueries({ queryKey: ["announcement", a.id] });
    },
    onError: (e) => toast(errMsg(e), "error"),
  });
}

function Actions({
  a,
  onEdit,
  onAsk,
  onClose,
}: {
  a: AnnounceDetail;
  onEdit: (id: string) => void;
  onAsk: (v: "recall" | "remove") => void;
  onClose: () => void;
}) {
  const toast = useToast();
  const copy = useAct(
    a,
    () => announceApi.duplicate(a.id),
    (c) => onEdit(c.id),
  );
  const retry = useAct(
    a,
    () => announceApi.retry(a.id),
    (r) => toast(`${r.queued} kishiga qayta yuborilmoqda`),
  );
  const cancel = useAct(
    a,
    () => announceApi.cancel(a.id),
    () => (toast("Bekor qilindi, qoralamaga qaytdi"), onClose()),
  );
  return (
    <ul>
      {a.stats.failed > 0 && (
        <MenuRow
          Icon={RotateCcw}
          title="Yetmaganlarga qayta yuborish"
          sub={`${a.stats.failed} kishi. Botni bloklaganlarga bormaydi`}
          disabled={retry.isPending}
          onClick={() => retry.mutate()}
        />
      )}
      {a.status !== "SENT" && <MenuRow Icon={Pencil} title="Tahrirlash" sub="Matn, kimga va vaqti" onClick={() => onEdit(a.id)} />}
      {a.status === "SCHEDULED" && (
        <MenuRow Icon={CalendarX2} title="Yuborishni bekor qilish" sub="Qoralamada qoladi" disabled={cancel.isPending} onClick={() => cancel.mutate()} />
      )}
      <MenuRow Icon={Copy} title="Nusxa olish" sub="Shu matn bilan yangisini yozish" disabled={copy.isPending} onClick={() => copy.mutate()} />
      {a.canRecall && <MenuRow Icon={Undo2} title="Qaytarib olish" sub="Hammaning Telegramʼidan oʻchadi" danger onClick={() => onAsk("recall")} />}
      <MenuRow
        Icon={Trash2}
        title="Roʻyxatdan oʻchirish"
        sub={a.status === "SENT" ? "Odamlardagi xabar qoladi" : "Yuborilmaydi"}
        danger
        onClick={() => onAsk("remove")}
      />
    </ul>
  );
}

function Ask({ a, what, onBack, onClose }: { a: AnnounceDetail; what: "recall" | "remove"; onBack: () => void; onClose: () => void }) {
  const toast = useToast();
  const recall = useAct(
    a,
    () => announceApi.recall(a.id),
    (r) => (toast(`${r.queued} kishidan oʻchirilmoqda`), onBack()),
  );
  const remove = useAct(
    a,
    () => announceApi.remove(a.id),
    () => (toast("Oʻchirildi"), onClose()),
  );
  const act = what === "recall" ? recall : remove;
  return (
    <>
      <p className="py-2">
        {what === "recall"
          ? `Xabar ${a.stats.sent} kishining Telegramʼidan oʻchirilsinmi?`
          : a.status === "SENT"
            ? "Eʼlon shu roʻyxatdan oʻchirilsinmi? Odamlarga borgan xabar oʻzida qoladi, uni keyin qaytarib olib boʻlmaydi."
            : "Eʼlon oʻchirilsinmi? U hech kimga yuborilmaydi."}
      </p>
      <Button full variant="danger" disabled={act.isPending} onClick={() => act.mutate()}>
        {what === "recall" ? "Qaytarib olish" : "Oʻchirish"}
      </Button>
      <Button full variant="sec" onClick={onBack}>
        Yoʻq, qolsin
      </Button>
    </>
  );
}
