import { announceTargetLabel, renderAnnounce, type AnnounceRow } from "@onatili/shared";
import { cx } from "@onatili/ui";
import { BellOff, Image } from "lucide-react";
import { Link } from "react-router-dom";
import { useAnnouncePhoto } from "../../lib/announce-api";
import { R } from "../../lib/routes";
import { FOCUS } from "../PanelUi";
import { dayTime, hhmm } from "../tg/tg-ui";

/** «18:05 · ✓ 347»; yuborilayotganda «✓ 120/347» */
function sentLine(a: AnnounceRow) {
  const { sent, total, pending } = a.stats;
  return `${a.sentAt ? hhmm(a.sentAt) : ""} · ✓ ${pending ? `${sent}/${total}` : sent}`;
}

/** Kanaldagi bitta eʼlon. Bosilsa hisoboti ochiladi: kimga yetdi, nusxa, qaytarib olish */
export function Post({ a, photo }: { a: AnnounceRow; photo: boolean }) {
  const src = useAnnouncePhoto(a.photoFileId, photo);
  const lost = a.stats.failed + a.stats.blocked;
  const waiting = a.status === "SCHEDULED";
  const late = waiting && !!a.scheduledAt && Date.parse(a.scheduledAt) <= Date.now();
  const all = announceTargetLabel(a.audience, () => undefined) === "Hammaga";
  return (
    <Link
      to={R.announcement(a.id)}
      data-testid="post"
      className={cx(
        "block max-w-[86%] self-end rounded-[16px_16px_5px_16px] bg-ds-mine px-3 py-2 text-[16px] leading-[1.35] text-ds-ink [overflow-wrap:anywhere] lg:max-w-[60%]",
        a.recalledAt && "opacity-60",
        FOCUS,
      )}
    >
      {!all && <span className="block text-[13px] font-semibold text-ds-brand-ink">{a.audienceLabel}</span>}
      {src ? (
        <img src={src} alt="" className="mb-1.5 max-h-72 w-full rounded-xl object-cover" />
      ) : (
        a.hasPhoto && (
          <span className="mb-1 flex items-center gap-1.5 text-[14px] text-ds-ink2">
            <Image size={16} aria-hidden="true" /> Rasm
          </span>
        )
      )}
      {/* renderAnnounce matnni toʻliq escape qiladi va faqat b/i/s/code teglarini qoʻshadi: innerHTML xavfsiz */}
      <span className="whitespace-pre-wrap" dangerouslySetInnerHTML={{ __html: renderAnnounce(a.text, { name: "{ism}" }) }} />
      <span className="float-right ml-2.5 mt-1.5 flex items-center gap-1 whitespace-nowrap text-[12px] leading-[1.35] text-ds-ink2">
        {a.silent && <BellOff size={12} aria-label="Ovozsiz" />}
        {late ? "Yuborilmoqda…" : waiting && a.scheduledAt ? `${dayTime(a.scheduledAt)} da ketadi` : sentLine(a)}
      </span>
      {a.buttonText && <span className="clear-both block pt-1.5 text-[14px] text-ds-ink2">Tugma: «{a.buttonText}»</span>}
      {a.recalledAt ? (
        <span className="clear-both block pt-0.5 text-[13px]">Qaytarib olingan</span>
      ) : (
        lost > 0 && <span className="clear-both block pt-0.5 text-[13px] text-ds-pen">{lost} kishiga yetmadi</span>
      )}
    </Link>
  );
}
