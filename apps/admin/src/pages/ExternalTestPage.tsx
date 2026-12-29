import { sinovProgress } from "@onatili/shared";
import { cx } from "@onatili/ui";
import { LogoLoader } from "@onatili/ui/loader";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { LoadFailed } from "../components/LoadFailed";
import { api, errMsg } from "../lib/api";
import { R } from "../lib/routes";
import { useToast } from "../lib/toast";
import { EssayModal } from "./ExternalEssayModal";
import { ResultsShareModal } from "./ExternalShare";
import { Analysis } from "./sinov/Analysis";
import { LinkNames } from "./sinov/LinkNames";
import { SinovBody } from "./sinov/parts";
import { PublishCard } from "./sinov/PublishCard";
import { SinovSteps } from "./sinov/SinovSteps";
import { TestHead } from "./sinov/TestHead";
import { WrittenCard } from "./sinov/WrittenCard";

/** Bitta sinov: 4 qadam, natijani yuborish, tahlil va oʻquvchilar roʻyxati */
export function ExternalTestPage() {
  const { id = "" } = useParams();
  const toast = useToast();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const q = useQuery({ queryKey: ["external", id], queryFn: () => api.externalTest(id) });
  const refresh = () => (qc.invalidateQueries({ queryKey: ["external"] }), qc.invalidateQueries({ queryKey: ["external", id] }));
  const remove = useMutation({
    mutationFn: () => api.externalDelete(id),
    onSuccess: () => (toast("Oʻchirilganlarga oʻtdi: natijalar va esse baholari bilan saqlanadi, ega istalgan payt tiklaydi"), refresh(), navigate(R.tests)),
    onError: (e) => toast(errMsg(e), "error"),
  });
  const [essayOpen, setEssayOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [names, setNames] = useState(false);
  if (q.isPending) return <LogoLoader small className="py-24" />;
  if (q.isError) return <LoadFailed text={errMsg(q.error)} to={R.tests} label="Testlar roʻyxatiga qaytish" />;
  const t = q.data;
  const progress = sinovProgress(t);
  // Hammaga yuborilgan boʻlsa, vaqti 4-qadamda turadi: yuborish kartasi kerak emas
  const sent = progress.steps[3].state === "done";
  const side = !sent || !!t.rasch;
  return (
    <SinovBody>
      <TestHead t={t} onDone={refresh} onEssay={() => setEssayOpen(true)} onShare={() => setShareOpen(true)} onRemove={() => remove.mutate()} />
      {names ? (
        <>
          {/* Telefonda qadamlar butun ekranni egallaydi: ism bogʻlayotganda joy bogʻlashniki */}
          <SinovSteps p={progress} className="max-xl:hidden" />
          <LinkNames t={t} onChanged={refresh} onClose={() => setNames(false)} />
        </>
      ) : (
        <>
          <SinovSteps p={progress} onLink={() => setNames(true)} />
          <div className={cx("grid gap-3 md:gap-4", side && "lg:grid-cols-[minmax(0,1fr)_340px] lg:items-start")}>
            {side && (
              <aside className="order-first space-y-3 md:space-y-4 lg:sticky lg:top-4 lg:order-last">
                {!sent && <PublishCard t={t} p={progress} onDone={refresh} />}
                <WrittenCard t={t} p={progress} />
              </aside>
            )}
            <div className="min-w-0 space-y-3 md:space-y-4">
              <Analysis t={t} onChanged={refresh} />
            </div>
          </div>
        </>
      )}
      {essayOpen && <EssayModal t={t} onClose={() => setEssayOpen(false)} onDone={refresh} />}
      {shareOpen && <ResultsShareModal t={t} onClose={() => setShareOpen(false)} />}
    </SinovBody>
  );
}
