import { PAY_STATE_LABELS, type OfflinePayState } from "@onatili/shared";
import { Badge } from "../ui";

const TONES = { FREE: "blue", PAID: "green", NEW: "gray", DUE: "amber", DEBTOR: "red", NO_START: "amber" } as const;

/** Offline to'lov holati: hamma sahifada bir xil so'z va rang */
export function PayStateBadge({ state, days }: { state: OfflinePayState; days?: number }) {
  const ago = days && (state === "DEBTOR" || state === "DUE") ? ` · ${days} kun o'tdi` : "";
  return (
    <Badge tone={TONES[state]}>
      {PAY_STATE_LABELS[state]}
      {ago}
    </Badge>
  );
}
