import { tashkentToday, type ChildDetail } from "@onatili/shared";
import { Card, ErrorState, Page, PageHead, Skeleton } from "@onatili/ui";
import { ChevronLeft } from "lucide-react";
import type { ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import { SafeTopBar } from "../../components/AppLayout";
import { useBackButton } from "../../lib/hooks";
import { P } from "../../lib/routes";
import { isInTelegram } from "../../lib/telegram";
import { useChild, useChildren } from "./useChildren";

/**
 * Farzandning ichki sahifasi (esse, sinov, davomat, toʻlov): pastki menyusiz, «orqaga» Telegram tugmasi bilan.
 * Maʼlumot «Farzandim» bilan bitta soʻrovdan, shuning uchun keshdan darhol ochiladi.
 */
export function ChildSubPage(p: {
  title: string;
  testId: string;
  /** Sarlavha ostidagi yozuv; berilmasa farzandning ismi */
  sub?: (child: ChildDetail) => string;
  children: (child: ChildDetail, today: string) => ReactNode;
}) {
  const navigate = useNavigate();
  const back = () => navigate(P.child);
  useBackButton(back);
  const { query, current } = useChildren();
  const q = useChild(current?.status === "APPROVED" ? current.id : undefined);
  const d = q.data;
  const failed = query.isError || q.isError || (query.isSuccess && current?.status !== "APPROVED");
  return (
    <div className="flex min-h-full flex-col bg-ds-ground" data-testid={p.testId}>
      <SafeTopBar />
      <Page className="mx-auto w-full max-w-xl flex-1 !pt-[calc(theme(spacing.safe-top)+12px)]">
        {/* Telegramʼdan tashqarida (brauzerda) BackButton yoʻq */}
        {!isInTelegram && (
          <button type="button" onClick={back} className="-mb-1 flex min-h-ds-tap items-center gap-1 self-start text-ds-sm font-semibold text-ds-ink2">
            <ChevronLeft size={18} aria-hidden="true" /> Farzandim
          </button>
        )}
        <PageHead title={p.title} sub={d ? (p.sub?.(d) ?? d.name) : current?.name} />
        {d ? (
          p.children(d, tashkentToday())
        ) : failed ? (
          <ErrorState text="Internetni tekshirib, qayta urinib koʻring." onRetry={() => void (query.isError ? query.refetch() : q.refetch())} />
        ) : (
          <Card aria-busy="true" aria-label="Yuklanmoqda">
            <Skeleton className="w-1/3" />
            <Skeleton className="mt-3 h-10" />
            <Skeleton className="mt-3 w-4/5" />
          </Card>
        )}
      </Page>
    </div>
  );
}

/** Boʻsh holat: nima qachon chiqishi yoziladi */
export function EmptyCard({ children }: { children: ReactNode }) {
  return (
    <Card>
      <p className="text-ds-sm text-ds-ink2">{children}</p>
    </Card>
  );
}
