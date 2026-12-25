import type { Me } from "@onatili/shared";
import { Button, Card, CardHead, Chevron, List, Row } from "@onatili/ui";
import { Check, ChevronRight, Clock, MessageCircle } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { haptic } from "../../lib/telegram";

interface Step {
  key: string;
  title: string;
  sub: string;
  state: "todo" | "wait" | "done";
  to?: string;
}
const ORDER = { todo: 0, wait: 1, done: 2 } as const;

function steps(user: Me): Step[] {
  const name = [user.firstName, user.lastName].filter(Boolean).join(" ");
  const all: Step[] = [
    user.parentStatus === "APPROVED"
      ? { key: "parent", title: "Ota-onangiz ulandi", sub: "Ustoz tasdiqladi", state: "done" }
      : user.parentStatus === "PENDING"
        ? { key: "parent", title: "Ota-onangiz ulandi", sub: "Ustoz tekshirmoqda", state: "wait" }
        : { key: "parent", title: "Ota-onangizni ulang", sub: "Havolani Telegramʼda yuboring", state: "todo", to: "/parents" },
    user.trial.accepted
      ? { key: "teacher", title: "Ustoz tasdiqladi", sub: "Hisobingiz tasdiqlangan", state: "done" }
      : { key: "teacher", title: "Ustoz tasdigʻi", sub: "Ustoz koʻrib chiqadi, sizdan hech narsa kerak emas", state: "wait" },
    { key: "name", title: "Ism-familiya", sub: name, state: "done" },
  ];
  // Bajarilgani pastga tushadi: tepada hozir qilish mumkin boʻlgan ish
  return all.sort((a, b) => ORDER[a.state] - ORDER[b.state]);
}

/** Qadamlar tugagan: roʻyxat koʻrsatilmaydi (rejim hali cheklangan boʻlsa, faqat toʻlov qolgan) */
export const stepsDone = (user: Me) => steps(user).every((s) => s.state === "done");

function StepIcon({ state }: { state: Step["state"] }) {
  if (state === "done")
    return (
      <span className="grid size-[30px] place-items-center rounded-full bg-ds-brand text-white">
        <Check size={17} strokeWidth={2.6} aria-hidden="true" />
      </span>
    );
  return (
    <span className="grid size-[30px] place-items-center rounded-full bg-ds-soft text-ds-brand-ink">
      {state === "wait" ? <Clock size={17} aria-hidden="true" /> : <ChevronRight size={17} aria-hidden="true" />}
    </span>
  );
}

/** Cheklangan rejim: toʻliq ochish uchun qadamlar (tugamagan boʻlsa) va guruhga yozilish taklifi (guruhsiz oʻquvchiga) */
export function TrialSteps({ user, inGroup }: { user: Me; inGroup: boolean }) {
  const navigate = useNavigate();
  const go = (to: string) => () => {
    haptic();
    navigate(to);
  };
  const list = steps(user);
  const done = list.filter((s) => s.state === "done").length;
  return (
    <>
      {!stepsDone(user) && (
        <Card flush data-testid="today-steps">
          <CardHead
            title={`Toʻliq ochish uchun ${list.length} qadam`}
            className="!mb-0 px-4 pb-1 pt-4"
            right={
              <span className="flex-none whitespace-nowrap text-[14px] font-semibold text-ds-brand-ink">
                {done} / {list.length}
              </span>
            }
          />
          <List>
            {list.map((s) => (
              <Row
                key={s.key}
                icon={<StepIcon state={s.state} />}
                title={s.title}
                sub={s.sub}
                value={
                  s.to ? (
                    <Button size="sm" onClick={go(s.to)}>
                      Ochish
                    </Button>
                  ) : undefined
                }
              />
            ))}
          </List>
        </Card>
      )}
      {!inGroup && (
        <Card data-testid="today-join" className="!p-0">
          <button type="button" onClick={go("/chat")} className="flex w-full items-center gap-2.5 p-4 text-left">
            <span className="grid size-[30px] flex-none place-items-center text-ds-brand-ink">
              <MessageCircle size={22} aria-hidden="true" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block font-[650]">Guruhga yozilmoqchimisiz?</span>
              <span className="block text-ds-sm text-ds-ink2">Ustozga yozing: dars vaqti va narxini aytadi</span>
            </span>
            <Chevron />
          </button>
        </Card>
      )}
    </>
  );
}
