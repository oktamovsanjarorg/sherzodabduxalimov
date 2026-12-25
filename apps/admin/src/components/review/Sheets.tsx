import { Button, cx, ErrorState, Skeleton } from "@onatili/ui";
import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { api, errMsg } from "../../lib/api";
import { R } from "../../lib/routes";
import { FOCUS, PanelSheet } from "../PanelUi";

interface GroupSheetProps {
  who: string;
  /** Shu guruhning havolasidan kelgan: tayyor tugma boʻlib birinchi turadi */
  invited?: { id: string; name: string } | null;
  onPick: (groupId: string) => void;
  onClose: () => void;
}

/** «Qaysi guruhga?»: guruh bosilishi bilan qoʻshiladi */
export function GroupSheet({ who, invited, onPick, onClose }: GroupSheetProps) {
  const navigate = useNavigate();
  const groups = useQuery({ queryKey: ["groups"], queryFn: api.groups });
  const active = groups.data?.filter((g) => g.isActive) ?? [];
  const first = active.find((g) => g.id === invited?.id);
  const rest = active.filter((g) => g !== first);
  return (
    <PanelSheet title="Qaysi guruhga?" onClose={onClose}>
      <p className="text-ds-ink2">{who}</p>
      {groups.isPending && <Skeleton className="h-40" />}
      {groups.isError && <ErrorState text={errMsg(groups.error)} onRetry={() => void groups.refetch()} />}
      {first && (
        <>
          <Button full className="flex-none !whitespace-normal py-2 leading-tight" onClick={() => onPick(first.id)}>
            {first.name} guruhiga qoʻshish
          </Button>
          <p className="-mt-1 text-center text-ds-sm text-ds-ink2">Shu guruhning havolasidan kelgan</p>
          {rest.length > 0 && <h3 className="mt-1 font-[650]">Boshqa guruh</h3>}
        </>
      )}
      <ul>
        {rest.map((g) => (
          <li key={g.id} className="border-t border-ds-line">
            <button type="button" onClick={() => onPick(g.id)} className={cx("flex min-h-[54px] w-full items-center gap-3 py-2 text-left", FOCUS)}>
              <span className="min-w-0 flex-1 break-words font-[550]">{g.name}</span>
              <span className="flex-none text-[14px] text-ds-ink2">{g.studentCount} oʻquvchi</span>
            </button>
          </li>
        ))}
      </ul>
      {groups.data && !active.length && (
        <>
          <p>Hali guruh yoʻq. Avval guruh oching.</p>
          <Button full onClick={() => navigate(`${R.students}?groups=1`)}>
            Guruh ochish
          </Button>
        </>
      )}
    </PanelSheet>
  );
}

/** Xavfli amaldan oldin soʻraladi: nima boʻlishi va qaytarib boʻlish-boʻlmasligi yoziladi */
export function ConfirmSheet({
  title,
  text,
  yes,
  busy,
  onYes,
  onClose,
}: {
  title: string;
  text: string;
  yes: string;
  busy: boolean;
  onYes: () => void;
  onClose: () => void;
}) {
  return (
    <PanelSheet title={title} onClose={onClose}>
      <p>{text}</p>
      <Button variant="danger" full disabled={busy} onClick={onYes}>
        {yes}
      </Button>
      <Button variant="sec" full onClick={onClose}>
        Qaytish
      </Button>
    </PanelSheet>
  );
}
