import { Button } from "@onatili/ui";
import { QrCode } from "@onatili/ui/qr";
import { Check, Copy, Send } from "lucide-react";
import { useEffect, useState } from "react";
import { copyText, shareLink } from "../../lib/share";
import { useToast } from "../../lib/toast";

/** Oʻquvchiga boradigan xabar: havola bilan birga yuboriladi */
export const STUDENT_INVITE = "Ona tili darslarimizning boti. Havolani oching va «Boshlash» (Start) tugmasini bosing.";

/** Havolaning QR kodi, «Yuborish» va «Nusxalash». caption: QR ostidagi izoh; message: havola bilan ketadigan matn */
export function InvitePanel({ url, caption, message }: { url: string; caption: string; message: string }) {
  const toast = useToast();
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const t = setTimeout(() => setCopied(false), 1800);
    return () => clearTimeout(t);
  }, [copied]);
  const copy = async () => {
    if (await copyText(url)) setCopied(true);
    else toast("Nusxalab boʻlmadi. «Yuborish» tugmasidan foydalaning", "error");
  };
  return (
    <>
      <div className="flex flex-none flex-col items-center gap-1 rounded-ds-card border border-ds-line px-4 pb-4 pt-3">
        <QrCode value={url} label="Taklif havolasining QR kodi" className="size-[min(224px,100%)] rounded-lg" />
        <p className="text-center text-ds-sm text-ds-ink2">{caption}</p>
      </div>
      <div className="grid flex-none grid-cols-2 gap-2.5">
        <Button full className="!px-2" onClick={() => void shareLink(url, message)}>
          <Send size={18} aria-hidden="true" className="flex-none" /> Yuborish
        </Button>
        <Button full variant="sec" className="!px-2" onClick={() => void copy()}>
          {copied ? <Check size={18} aria-hidden="true" className="flex-none" /> : <Copy size={18} aria-hidden="true" className="flex-none" />}
          <span aria-live="polite">{copied ? "Nusxalandi" : "Nusxalash"}</span>
        </Button>
      </div>
    </>
  );
}
