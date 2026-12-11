import { canPreviewParents, type ChildView } from "@onatili/shared";
import { useQuery } from "@tanstack/react-query";
import { Clock, Users } from "lucide-react";
import { useState } from "react";
import { HelloHeader } from "../components/HelloHeader";
import { ChildPanel } from "../components/parent/ChildPanel";
import { PreviewSearch } from "../components/parent/PreviewSearch";
import { Empty } from "../components/ui";
import { api } from "../lib/api";
import { pickChild, pickedChild } from "../lib/pickedChild";
import { useAuth } from "../store/auth";

const PREVIEW_KEY = "parent-preview";
/** Natija sahifasidan qaytganda tanlangan o'quvchi yo'qolmasin */
function readPreview(): ChildView | null {
  try {
    return JSON.parse(sessionStorage.getItem(PREVIEW_KEY) ?? "null") as ChildView | null;
  } catch {
    return null;
  }
}

/** Ota-ona paneli: farzandni tanlash, uning xulosasi va bo'limlari */
export function ParentHomePage() {
  const user = useAuth((s) => s.user)!;
  const children = useQuery({ queryKey: ["children"], queryFn: api.myChildren });
  const [picked, setPicked] = useState(pickedChild);
  // Xodim istalgan o'quvchini tanlab, uning ota-onasi ko'radigan panelni ochadi
  const canPreview = canPreviewParents(user);
  const [preview, setPreview] = useState<ChildView | null>(readPreview);
  const own = children.data ?? [];
  const list = canPreview && preview && !own.some((c) => c.id === preview.id) ? [...own, preview] : own;
  const current = list.find((c) => c.id === picked) ?? list[0];
  const pick = (id: string) => {
    setPicked(id);
    pickChild(id);
  };

  return (
    <div className="mx-auto page-w">
      <div className="mb-5">
        <HelloHeader user={user} />
      </div>
      {canPreview && (
        <PreviewSearch
          onPick={(c) => {
            setPreview(c);
            sessionStorage.setItem(PREVIEW_KEY, JSON.stringify(c));
            pick(c.id);
          }}
        />
      )}
      {children.isPending && <div className="skeleton h-40" />}
      {children.data && !list.length && !canPreview && (
        <Empty Icon={Users} title="Hali farzand ulanmagan" hint="Farzandingiz ilovadagi «Ota-onam» bo'limidan yuborgan havolani oching." />
      )}
      {list.length > 1 && (
        <div className="-mx-4 mb-3 flex gap-2 overflow-x-auto px-4 pb-1">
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
            <Clock size={16} className="shrink-0" /> Ustoz tasdiqlashi kutilmoqda. Tasdiqlangach, davomat, test va to'lovlar shu yerda ko'rinadi.
          </p>
        </div>
      )}
      {current?.status === "APPROVED" && <ChildPanel key={current.id} id={current.id} />}
    </div>
  );
}
