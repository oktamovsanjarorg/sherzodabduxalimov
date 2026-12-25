import { Card, Skeleton } from "@onatili/ui";
import { useQuery } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { InnerPage } from "../components/InnerPage";
import { api, isFinished } from "../lib/api";
import { Runner } from "./attempt/Runner";
import { ResultView } from "./ResultView";

export function AttemptPage() {
  const { id = "" } = useParams();
  const attempt = useQuery({ queryKey: ["attempt", id], queryFn: () => api.attempt(id), retry: false, staleTime: 0 });

  if (attempt.isPending) {
    return (
      <Frame>
        <Skeleton className="h-7 w-1/2" />
        <Skeleton className="h-28 rounded-ds-card" />
        <Skeleton className="h-[58px] rounded-ds-card" />
        <Skeleton className="h-[58px] rounded-ds-card" />
      </Frame>
    );
  }
  if (attempt.isError) return <Message>Test topilmadi</Message>;
  if (isFinished(attempt.data)) return <ResultView result={attempt.data} />;
  if (attempt.data.questions.length === 0) return <Message>Bu testda hozircha savollar yoʻq</Message>;
  return <Runner key={attempt.data.id} state={attempt.data} />;
}

function Frame({ children }: { children: ReactNode }) {
  const navigate = useNavigate();
  return <InnerPage back={() => navigate(-1)}>{children}</InnerPage>;
}

const Message = ({ children }: { children: ReactNode }) => (
  <Frame>
    <Card className="text-center text-ds-ink2">{children}</Card>
  </Frame>
);
