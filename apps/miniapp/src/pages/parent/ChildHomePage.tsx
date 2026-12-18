import { Page } from "@onatili/ui";
import { Clock, Users } from "lucide-react";
import { PreviewSearch } from "../../components/parent/PreviewSearch";
import { Empty } from "../../components/ui";
import { ChildToday } from "./ChildToday";
import { useChildren } from "./useChildren";

/** «Farzandim» tabi: tanlangan farzand. Bir nechta farzand, kutish va boʻsh holat koʻrinishi R-07b da yangilanadi */
export function ChildHomePage() {
  const { query, list, current, pick, canPreview, setPreview } = useChildren();
  return (
    <Page className="mx-auto w-full max-w-xl lg:max-w-5xl" data-testid="child-home">
      {canPreview && <PreviewSearch onPick={setPreview} />}
      {query.isPending && <div className="skeleton h-40" />}
      {query.data && !list.length && !canPreview && (
        <Empty Icon={Users} title="Hali farzand ulanmagan" hint="Farzandingiz ilovadagi «Ota-onam» boʻlimidan yuborgan havolani oching." />
      )}
      {list.length > 1 && (
        <div className="flex gap-2 overflow-x-auto pb-1">
          {list.map((c) => (
            <button
              key={c.id}
              onClick={() => pick(c.id)}
              className={`tap shrink-0 rounded-full px-4 py-2 text-sm font-bold ${c.id === current?.id ? "bg-brand text-white" : "bg-section text-text shadow-sm"}`}
            >
              {c.name.split(" ")[0]}
            </button>
          ))}
        </div>
      )}
      {current?.status === "PENDING" && (
        <div className="card">
          <p className="font-extrabold">{current.name}</p>
          <p className="mt-2 flex items-center gap-2 text-sm text-hint">
            <Clock size={16} className="shrink-0" /> Ustoz tasdiqlashi kutilmoqda. Tasdiqlangach, davomat, test va toʻlovlar shu yerda koʻrinadi.
          </p>
        </div>
      )}
      {current?.status === "APPROVED" && <ChildToday key={current.id} id={current.id} name={current.name} groupName={current.groupName} />}
    </Page>
  );
}
