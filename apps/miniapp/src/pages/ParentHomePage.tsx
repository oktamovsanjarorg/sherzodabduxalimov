import { canPreviewParents, type ChildView } from "@onatili/shared";
import { useQuery } from "@tanstack/react-query";
import { Clock, MessageCircle, Users } from "lucide-react";
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { SafeTopBar } from "../components/AppLayout";
import { ChildPanel } from "../components/parent/ChildPanel";
import { PreviewSearch } from "../components/parent/PreviewSearch";
import { Empty } from "../components/ui";
import { api } from "../lib/api";
import { useAuth } from "../store/auth";

const KEY = "parent-child";

const PREVIEW_KEY = "parent-preview";
/** Natija sahifasidan qaytganda tanlangan o'quvchi yo'qolmasin */
function readPreview(): ChildView | null {
  try {
    return JSON.parse(sessionStorage.getItem(PREVIEW_KEY) ?? "null") as ChildView | null;
  } catch {
    return null;
  }
}

/** Ota-ona paneli: farzandni tanlash, uning xulosasi va bo'limlari; pastda — ustozga yozish */
export function ParentHomePage() {
  const user = useAuth((s) => s.user)!;
  const navigate = useNavigate();
  const children = useQuery({ queryKey: ["children"], queryFn: api.myChildren });
  const [picked, setPicked] = useState(() => localStorage.getItem(KEY));
  // Xodim istalgan o'quvchini tanlab, uning ota-onasi ko'radigan panelni ochadi
  const canPreview = canPreviewParents(user);
  const [preview, setPreview] = useState<ChildView | null>(readPreview);
  const own = children.data ?? [];
  const list = canPreview && preview && !own.some((c) => c.id === preview.id) ? [...own, preview] : own;
  const current = list.find((c) => c.id === picked) ?? list[0];
  const pick = (id: string) => {
    setPicked(id);
    localStorage.setItem(KEY, id);
  };

  return (
    <div className="min-h-full">
      <SafeTopBar />
      <main className="mx-auto max-w-md px-4 pb-32 pt-[calc(theme(spacing.safe-top)+16px)]">
        <p className="px-1 text-xs text-hint">Assalomu alaykum</p>
        <h1 className="mb-4 px-1 text-xl font-extrabold">{user.firstName}</h1>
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
              <Clock size={16} /> Ustoz tasdiqlashi kutilmoqda. Tasdiqlangach, davomat, test va to'lovlar shu yerda ko'rinadi.
            </p>
          </div>
        )}
        {current?.status === "APPROVED" && <ChildPanel key={current.id} id={current.id} />}
      </main>
      <div
        className="fixed inset-x-0 bottom-0 z-20 border-t border-hint/15 bg-section/95 px-4 pt-3 backdrop-blur"
        style={{ paddingBottom: "max(12px, var(--tg-safe-area-inset-bottom, 0px), env(safe-area-inset-bottom, 0px))" }}
      >
        <button
          onClick={() => navigate("/chat")}
          className="tap mx-auto flex w-full max-w-md items-center justify-center gap-2 rounded-2xl bg-brand py-3.5 font-bold text-white"
        >
          <MessageCircle size={19} /> Ustozga yozish
        </button>
      </div>
    </div>
  );
}
