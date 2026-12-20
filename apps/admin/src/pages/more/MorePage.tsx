import { STAFF_VIEW_LABELS, type StaffView } from "@onatili/shared";
import { Button, Card, Dot, List, Page, PageHead, Row } from "@onatili/ui";
import { useQuery } from "@tanstack/react-query";
import { GraduationCap, LogOut, UsersRound } from "lucide-react";
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { LinkRow } from "../../components/LinkRow";
import { announceApi } from "../../lib/announce-api";
import { api } from "../../lib/api";
import { fmtShortDateTime } from "../../lib/format";
import { useIsDesktop } from "../../lib/media";
import { can, clearSession, isOwner } from "../../lib/session";
import { inTelegram } from "../../lib/telegram";
import { useAdminToday } from "../../lib/today-api";
import { useToast } from "../../lib/toast";
import { moreGroups, type MoreFacts, type MoreItem } from "./more-items";

/** Sahifa cheti: telefonda pastki menyu ustida tugaydi, kompyuterda kengroq (panel-02 dagi .main) */
export const PANEL_PAGE = "mx-auto w-full max-w-6xl pb-[calc(var(--tabbar-h)+var(--safe-bottom)+20px)] md:gap-4 md:px-[30px] md:pb-10 md:pt-[26px]";

const FIVE_MIN = 5 * 60_000;

/** Qator izohlari uchun sonlar: har biri oʻz ruxsati bilan, mavjud roʻyxatlardan (yangi API yoʻq) */
function useFacts(): MoreFacts {
  const owner = isOwner();
  const todo = useAdminToday().data?.todo;
  const announcements = useQuery({ queryKey: ["announcements"], queryFn: announceApi.list, enabled: can("ANNOUNCE"), staleTime: FIVE_MIN });
  const staff = useQuery({ queryKey: ["staff"], queryFn: api.staff, enabled: owner, staleTime: FIVE_MIN });
  const trash = useQuery({ queryKey: ["trash"], queryFn: api.trash, enabled: can("TRASH"), staleTime: FIVE_MIN });
  const backups = useQuery({ queryKey: ["backups"], queryFn: api.backups, enabled: owner, staleTime: FIVE_MIN });
  const last = backups.data?.files
    .map((f) => f.createdAt)
    .sort()
    .at(-1);
  return {
    todo,
    sentAnnouncements: announcements.data?.filter((a) => a.status === "SENT").length,
    staff: staff.data && {
      teachers: staff.data.staff.filter((s) => s.role === "TEACHER").length,
      assistants: staff.data.staff.filter((s) => s.role === "ASSISTANT").length,
    },
    trash: trash.data?.length,
    lastBackup: last && fmtShortDateTime(last),
  };
}

const allowed = (it: MoreItem) => (it.perm === "owner" ? isOwner() : can(it.perm));

/**
 * «Yana» (panel-18): telefonda ☰ ochadi, kam ishlatiladigan boʻlimlar. Kompyuterda shu sahifa «Sozlamalar»:
 * yon menyuda bor boʻlimlar takrorlanmaydi. Chiqish kompyuterda yon menyu pastida
 */
export function MorePage() {
  const navigate = useNavigate();
  const desktop = useIsDesktop();
  const groups = moreGroups(useFacts())
    .map((g) => g.filter((it) => allowed(it) && !(desktop && it.inSide)))
    .filter((g) => g.length > 0);
  return (
    <Page className={PANEL_PAGE}>
      <PageHead title={desktop ? "Sozlamalar" : "Yana"} />
      {groups.map((g) => (
        <Card key={g[0].key} flush className="md:max-w-xl">
          <List>
            {g.map((it) => (
              <LinkRow
                key={it.key}
                to={it.to}
                icon={<it.Icon size={22} strokeWidth={1.9} aria-hidden="true" />}
                title={it.label}
                sub={it.sub}
                value={it.badge ? <Dot count={it.badge} /> : undefined}
              />
            ))}
          </List>
        </Card>
      ))}
      <ViewRows />
      {!desktop && (
        <Button variant="sec" full onClick={() => (clearSession(), navigate("/login"))}>
          <LogOut size={19} aria-hidden="true" />
          Chiqish
        </Button>
      )}
    </Page>
  );
}

const VIEWS: { view: StaffView; Icon: typeof GraduationCap; sub: string }[] = [
  { view: "student", Icon: GraduationCap, sub: "Ilova oʻquvchiga qanday koʻrinadi" },
  { view: "parent", Icon: UsersRound, sub: "Ilova ota-onaga qanday koʻrinadi" },
];

/** Ilovani oʻquvchi yoki ota-ona koʻzi bilan ochish. Telegram'dan tashqarida yoʻq: ilova faqat Telegram ichida ishlaydi */
function ViewRows() {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  if (!inTelegram()) return null;
  const go = async (view: StaffView) => {
    if (busy) return;
    setBusy(true);
    try {
      const { url } = await api.appUrl();
      if (!url) throw new Error("Ilova manzili sozlanmagan");
      window.location.replace(`${url}/?view=${view}`);
    } catch (e) {
      setBusy(false);
      toast(e instanceof Error ? e.message : "Ilovani ochib boʻlmadi", "error");
    }
  };
  return (
    <Card flush className="md:max-w-xl">
      <List>
        {VIEWS.map(({ view, Icon, sub }) => (
          <Row
            key={view}
            icon={<Icon size={22} strokeWidth={1.9} aria-hidden="true" />}
            title={`${STAFF_VIEW_LABELS[view]} koʻrinishida ochish`}
            sub={sub}
            chevron
            onClick={() => void go(view)}
          />
        ))}
      </List>
    </Card>
  );
}
