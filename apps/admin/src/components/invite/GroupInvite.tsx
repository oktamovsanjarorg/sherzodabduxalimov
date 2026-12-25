import { Button, cx, ErrorState, Skeleton } from "@onatili/ui";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CircleCheck, Clock3 } from "lucide-react";
import { useState } from "react";
import { api, errMsg } from "../../lib/api";
import { useToast } from "../../lib/toast";
import { FOCUS, PanelSheet } from "../PanelUi";
import { ConfirmSheet, GroupSheet } from "../review/Sheets";
import { InvitePanel } from "./InvitePanel";

type Group = { id: string; name: string };

/** «⋯» → «Guruhga taklif»: roʻyxatda guruh tanlangan boʻlsa oʻsha, aks holda avval guruh soʻraladi */
export function GroupInviteDialog({ groupId, onClose }: { groupId: string; onClose: () => void }) {
  const [picked, setPicked] = useState(groupId);
  const groups = useQuery({ queryKey: ["groups"], queryFn: api.groups });
  // Yopilgan guruhga taklif qilib boʻlmaydi: boshqasi tanlanadi
  const group = groups.data?.find((g) => g.id === picked && g.isActive);
  if (group) return <GroupInviteSheet group={group} onClose={onClose} />;
  return <GroupSheet who="Har guruhning oʻz havolasi va QR kodi bor" onPick={setPicked} onClose={onClose} />;
}

/** Butun guruhga bitta havola va QR. Almashtirilsa yoki oʻchirilsa, eskisi shu zahoti ishlamay qoladi */
export function GroupInviteSheet({ group, onClose }: { group: Group; onClose: () => void }) {
  const toast = useToast();
  const qc = useQueryClient();
  const key = ["group-invite", group.id];
  const invite = useQuery({ queryKey: key, queryFn: () => api.groupInvite(group.id) });
  const [ask, setAsk] = useState<"reset" | "off" | null>(null);
  const write = useMutation({
    mutationFn: (kind: "create" | "reset" | "off") => (kind === "off" ? api.disableGroupInvite(group.id) : api.resetGroupInvite(group.id)),
    onSuccess: (r, kind) => {
      qc.setQueryData(key, r);
      if (kind !== "create") toast(kind === "off" ? "Havola oʻchirildi" : "Yangi havola tayyor");
    },
    onError: (e) => toast(errMsg(e), "error"),
    onSettled: () => setAsk(null),
  });
  if (ask) return <Ask kind={ask} busy={write.isPending} onYes={() => write.mutate(ask)} onClose={() => setAsk(null)} />;
  const url = invite.data?.inviteUrl;
  return (
    <PanelSheet title="Guruhga taklif" sub={`${group.name}, hamma uchun bitta havola`} onClose={onClose}>
      {invite.isPending && <Skeleton className="h-72" />}
      {invite.isError && <ErrorState text={errMsg(invite.error)} onRetry={() => void invite.refetch()} />}
      {url && <InvitePanel url={url} caption="Sinfda koʻrsating yoki guruhga yuboring" message={groupMessage(group.name)} />}
      {invite.data && !url && (
        <>
          <p>Bu guruhning havolasi hozir yoʻq. Yaratsangiz, QR kodi ham chiqadi: oʻquvchilar uni ochib, oʻzlari qoʻshiladi.</p>
          <Button full disabled={write.isPending} onClick={() => write.mutate("create")}>
            Havola yaratish
          </Button>
        </>
      )}
      {invite.data && <HowItWorks />}
      {url && (
        <div className="-mb-2 flex flex-wrap justify-between gap-x-4 border-t border-ds-line pt-1">
          <TextButton label="Havolani almashtirish" onClick={() => setAsk("reset")} />
          <TextButton label="Havolani oʻchirish" danger onClick={() => setAsk("off")} />
        </div>
      )}
    </PanelSheet>
  );
}

const groupMessage = (name: string) =>
  `Ona tili, «${name}» guruhi. Havolani oching, botda «Boshlash» (Start) tugmasini bosing va telefon raqamingizni ulashing.`;

/** Kim oʻzi qoʻshiladi, kim ustozni kutadi */
function HowItWorks() {
  return (
    <ul className="flex flex-col gap-3 border-t border-ds-line pt-3.5">
      <li className="flex gap-3">
        <CircleCheck size={21} aria-hidden="true" className="mt-px flex-none text-ds-brand-ink" />
        <span className="min-w-0">
          <b className="block font-[650] leading-[1.3]">Telefoni roʻyxatda bor</b>
          <span className="text-ds-sm text-ds-ink2">Oʻzi tasdiqlanadi, guruhga tushadi</span>
        </span>
      </li>
      <li className="flex gap-3">
        <Clock3 size={21} aria-hidden="true" className="mt-px flex-none text-ds-gold" />
        <span className="min-w-0">
          <b className="block font-[650] leading-[1.3]">Roʻyxatda yoʻq</b>
          <span className="text-ds-sm text-ds-ink2">«Koʻrib chiqish»da sizni kutadi</span>
        </span>
      </li>
    </ul>
  );
}

function TextButton({ label, danger, onClick }: { label: string; danger?: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cx("min-h-ds-tap rounded-ds-ctl text-[14px] font-semibold", danger ? "text-ds-pen" : "text-ds-brand-ink", FOCUS)}
    >
      {label}
    </button>
  );
}

const ASK = {
  reset: {
    title: "Havola almashtirilsinmi?",
    text: "Eski havola va QR kod shu zahoti ishlamay qoladi, oʻquvchilarga yangisini yuborasiz. Guruhga qoʻshilganlar joyida qoladi.",
    yes: "Ha, almashtirish",
  },
  off: {
    title: "Havola oʻchirilsinmi?",
    text: "Bu havola va QR kod bilan endi hech kim qoʻshila olmaydi. Guruhga qoʻshilganlar joyida qoladi. Keyin yangisini yaratish mumkin.",
    yes: "Ha, oʻchirish",
  },
};
function Ask({ kind, ...rest }: { kind: keyof typeof ASK; busy: boolean; onYes: () => void; onClose: () => void }) {
  return <ConfirmSheet {...ASK[kind]} {...rest} />;
}
