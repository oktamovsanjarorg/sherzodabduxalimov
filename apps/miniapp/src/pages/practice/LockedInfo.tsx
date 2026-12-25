import type { LockInfo } from "@onatili/shared";
import { Button } from "@onatili/ui";
import { useNavigate } from "react-router-dom";
import { haptic } from "../../lib/telegram";

const TO: Record<LockInfo["action"]["to"], string> = { subscribe: "/subscribe", chat: "/chat", parents: "/parents" };

/** Nega yopiq va nima qilish kerak: roʻyxatda oynada, dars sahifasida kartada */
export function LockedInfo({ info }: { info: LockInfo }) {
  const navigate = useNavigate();
  return (
    <>
      <p data-testid="lock-text">{info.text}</p>
      <Button
        full
        onClick={() => {
          haptic();
          navigate(TO[info.action.to]);
        }}
      >
        {info.action.label}
      </Button>
    </>
  );
}
