import { formatPhone, PARENT_FLAG_LABELS, parentOfLine, type AdminParentLink } from "@onatili/shared";
import { Button, Card, Note } from "@onatili/ui";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Phone } from "lucide-react";
import { useState } from "react";
import { api, errMsg } from "../../lib/api";
import { fmtShortDateTime } from "../../lib/format";
import { useToast } from "../../lib/toast";
import { PersonAvatar } from "../PanelUi";
import { ConfirmButton } from "../ui";
import { RejectSheet } from "./RejectSheet";

/** Ota-ona soʻrovi (panel-13): kim kimning ota-onasi bitta gapda, qoʻngʻiroq yonida */
export function LinkCard({ link }: { link: AdminParentLink }) {
  const [rejecting, setRejecting] = useState(false);
  return (
    <Card data-testid="parent-link" className="flex flex-col gap-3">
      <div className="flex items-center gap-3">
        <PersonAvatar name={link.parent.name} />
        <div className="min-w-0 flex-1 [overflow-wrap:anywhere]">
          <p className="font-[650] leading-[1.3]">{link.parent.name}</p>
          <p className="text-ds-sm text-ds-ink2">{parentOfLine(link.relation, link.student)}</p>
          {link.parent.username && <p className="text-ds-sm text-ds-ink2">@{link.parent.username}</p>}
          {!link.phone && <p className="text-ds-sm text-ds-gold">Telefon raqami yoʻq</p>}
        </div>
        {link.phone && (
          <Button href={`tel:${link.phone}`} variant="sec" aria-label={`Qoʻngʻiroq: ${link.parent.name}, ${link.phone}`} className="!px-3.5">
            <Phone size={19} aria-hidden="true" />
            <span className="hidden md:inline">{formatPhone(link.phone)}</span>
          </Button>
        )}
      </div>
      {link.flags.length > 0 && (
        <Note tone="bad" role="note">
          {link.flags.map((f) => (
            <p key={f}>{PARENT_FLAG_LABELS[f] ?? f}</p>
          ))}
        </Note>
      )}
      <Actions link={link} onReject={() => setRejecting(true)} />
      {rejecting && <RejectSheet link={link} onClose={() => setRejecting(false)} />}
    </Card>
  );
}

function Actions({ link, onReject }: { link: AdminParentLink; onReject: () => void }) {
  const toast = useToast();
  const qc = useQueryClient();
  const done = (text: string) => () => {
    toast(text);
    void qc.invalidateQueries({ queryKey: ["parent-links"] });
  };
  const onError = (e: unknown) => toast(errMsg(e), "error");
  const approve = useMutation({ mutationFn: () => api.approveParent(link.id), onSuccess: done("Tasdiqlandi. Ota-onaga xabar yuborildi"), onError });
  const remove = useMutation({ mutationFn: () => api.deleteParentLink(link.id), onSuccess: done("Oʻchirildi"), onError });

  if (link.status === "PENDING")
    return (
      <div className="flex gap-2.5">
        <Button className="min-w-0 !flex-1" disabled={approve.isPending} onClick={() => approve.mutate()}>
          Tasdiqlash
        </Button>
        <Button variant="danger" onClick={onReject}>
          Rad etish
        </Button>
      </div>
    );
  if (link.status === "APPROVED")
    return (
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="min-w-0 text-ds-sm text-ds-ink2">
          Tasdiqladi: {[link.reviewedBy, fmtShortDateTime(link.reviewedAt ?? link.createdAt)].filter(Boolean).join(", ")}
        </p>
        <Button size="sm" variant="danger" onClick={onReject}>
          Bekor qilish
        </Button>
      </div>
    );
  return (
    <div className="flex flex-col gap-2.5">
      <p className="text-ds-sm text-ds-pen [overflow-wrap:anywhere]">Rad etilgan: {link.rejectReason}</p>
      <div className="flex flex-wrap items-center gap-2">
        <Button size="sm" variant="sec" disabled={approve.isPending} onClick={() => approve.mutate()}>
          Qayta tasdiqlash
        </Button>
        <ConfirmButton
          label="Ulanish oʻchirilsinmi?"
          className="min-h-[40px] rounded-ds-ctl bg-ds-pen-soft px-3.5 text-[14px] font-semibold text-ds-pen"
          onConfirm={() => remove.mutate()}
        >
          Oʻchirish
        </ConfirmButton>
      </div>
    </div>
  );
}
