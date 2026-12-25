import type { AdminParentLink } from "@onatili/shared";
import { Chips, cx, EmptyState, ErrorState, Page, PageHead } from "@onatili/ui";
import { LogoLoader } from "@onatili/ui/loader";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Link } from "react-router-dom";
import { FOCUS, PanelSearch } from "../components/PanelUi";
import { LinkCard } from "../components/parents/LinkCard";
import { api, errMsg } from "../lib/api";
import { R } from "../lib/routes";
import { matches } from "../lib/search";
import { PANEL_PAGE } from "./more/MorePage";

type Tab = AdminParentLink["status"];
const EMPTY: Record<Tab, [title: string, text: string]> = {
  PENDING: ["Kutayotgan soʻrov yoʻq", "Ota-ona botga ulansa, soʻrovi shu yerda chiqadi."],
  APPROVED: ["Hali hech kim tasdiqlanmagan", "Tasdiqlangan ota-onalar shu yerda turadi."],
  REJECTED: ["Rad etilgan soʻrov yoʻq", "Rad etilganlarni shu yerdan qayta tasdiqlash mumkin."],
};

/** Ota-onalar (panel-13): soʻrovlar, tasdiqlangan va rad etilganlar */
export function ParentsPage() {
  const [tab, setTab] = useState<Tab>("PENDING");
  const [q, setQ] = useState("");
  const links = useQuery({ queryKey: ["parent-links", tab], queryFn: () => api.parentLinks(tab), refetchInterval: tab === "PENDING" ? 15_000 : false });
  const pending = useQuery({ queryKey: ["parent-links", "PENDING"], queryFn: () => api.parentLinks("PENDING"), enabled: tab !== "PENDING" });
  const waiting = (tab === "PENDING" ? links.data : pending.data)?.length;
  const all = links.data ?? [];
  const shown = all.filter((l) =>
    matches(q, l.student.name, l.student.username, l.student.phone, l.student.groupName, l.parent.name, l.parent.username, l.phone),
  );

  return (
    <Page className={PANEL_PAGE}>
      <PageHead title="Ota-onalar" sub={waiting ? `${waiting} ta soʻrov kutmoqda` : waiting === 0 ? "Kutayotgan soʻrov yoʻq" : undefined} />
      <Chips
        label="Soʻrov holati"
        className="flex-none max-[359px]:gap-1 max-[359px]:[&>button]:gap-1 max-[359px]:[&>button]:px-2 max-[359px]:[&>button]:text-[13px]"
        value={tab}
        onChange={setTab}
        options={[
          { value: "PENDING", label: "Kutmoqda", count: waiting || undefined },
          { value: "APPROVED", label: "Tasdiqlangan" },
          { value: "REJECTED", label: "Rad etilgan" },
        ]}
      />
      <PanelSearch label="Qidiruv" placeholder="Oʻquvchi yoki ota-ona ismi, telefoni" value={q} onChange={(e) => setQ(e.target.value)} />
      {links.isPending && <LogoLoader small className="py-24" />}
      {links.isError && !links.data && <ErrorState text={errMsg(links.error)} onRetry={() => void links.refetch()} />}
      {links.data?.length === 0 && <EmptyState title={EMPTY[tab][0]} text={EMPTY[tab][1]} />}
      {all.length > 0 && !shown.length && <EmptyState title="Topilmadi" text="Ism yoki telefonning bir qismini yozib koʻring." />}
      {shown.length > 0 && (
        <div className="grid grid-cols-1 items-start gap-3 lg:grid-cols-2 lg:gap-4">
          {shown.map((l) => (
            <LinkCard key={l.id} link={l} />
          ))}
        </div>
      )}
      <Link to={`${R.students}?add=phones`} className={cx("min-h-ds-tap self-start px-1.5 py-3 text-[14px] font-semibold text-ds-brand-ink", FOCUS)}>
        Raqamlarni roʻyxat bilan kiritish
      </Link>
    </Page>
  );
}
