import type { ChildView } from "@onatili/shared";
import { Avatar, Card, CardHead, ErrorState, List, Page, Row, Skeleton } from "@onatili/ui";
import { Bell, Phone } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { P } from "../../lib/routes";
import { useAuth } from "../../store/auth";
import { useChildren } from "./useChildren";

/** «Malika Allayarova» -> «MA» */
const initials = (first: string, last: string | null) => [first, last ?? ""].map((s) => [...s.trim()][0]?.toUpperCase() ?? "").join("");

/** +998911231234 -> «+998 91 ••• 12 34»: raqamning oʻrtasi ekranda koʻrinmaydi */
export function maskPhone(phone: string): string {
  const d = phone.replace(/\D/g, "");
  if (d.length < 4) return phone;
  const tail = `••• ${d.slice(-4, -2)} ${d.slice(-2)}`;
  return d.length === 12 && d.startsWith("998") ? `+998 ${d.slice(3, 5)} ${tail}` : tail;
}

const childSub = (c: ChildView) => (c.status === "PENDING" ? "Ustoz tasdigʻi kutilmoqda" : c.groupName ? `${c.groupName} guruhi` : "Online oʻquvchi");

/** Ota-ona profili (maket ilova-15): farzandlari, xabarlar qayerga kelishi va telefon */
export function ParentProfilePage() {
  const user = useAuth((s) => s.user);
  const navigate = useNavigate();
  const { query, list, pick } = useChildren();
  if (!user) return null;
  return (
    <Page className="mx-auto w-full max-w-xl" data-testid="parent-profile">
      <header className="flex items-center gap-3 px-1 py-1.5">
        <span aria-hidden="true" className="grid size-14 flex-none place-items-center rounded-full bg-ds-soft text-[21px] font-[650] text-ds-brand-ink">
          {initials(user.firstName, user.lastName)}
        </span>
        <div className="min-w-0 flex-1">
          <h1 className="font-ds-serif text-[23px] font-semibold leading-[1.14] tracking-[-0.01em]">
            {user.firstName} {user.lastName ?? ""}
          </h1>
          {/* Xodim ham shu koʻrinishni ochadi: bu yerda rol har doim ota-onaniki */}
          <p className="text-ds-sm text-ds-ink2">Ota-ona</p>
        </div>
      </header>

      <Card flush data-testid="profile-children">
        <CardHead title="Farzandlarim" className="!mb-0 px-4 pb-1 pt-4" />
        {list.length ? (
          <List>
            {list.map((c) => (
              <Row
                key={c.id}
                icon={<Avatar name={c.name} />}
                title={c.name}
                sub={childSub(c)}
                chevron
                onClick={() => {
                  pick(c.id);
                  navigate(P.child);
                }}
              />
            ))}
          </List>
        ) : query.isPending ? (
          <div className="px-4 pb-4 pt-2" aria-busy="true" aria-label="Yuklanmoqda">
            <Skeleton className="h-10" />
          </div>
        ) : query.isError ? (
          <div className="px-4 pb-4 pt-2">
            <ErrorState text="Internetni tekshirib, qayta urinib koʻring." onRetry={() => void query.refetch()} />
          </div>
        ) : (
          <p className="px-4 pb-4 text-ds-sm text-ds-ink2">
            Hali farzand ulanmagan. Farzandingiz ilovasidagi «Profil» boʻlimidan sizga havola yuboradi: shu havolani oching.
          </p>
        )}
      </Card>

      <Card flush data-testid="profile-account">
        <List>
          <Row icon={<Bell size={22} aria-hidden="true" />} title="Xabarlar" sub="Davomat, natija va toʻlov haqida botda keladi" />
          <Row icon={<Phone size={22} aria-hidden="true" />} title="Telefon" sub={user.phone ? maskPhone(user.phone) : "Ulanmagan"} />
        </List>
      </Card>
    </Page>
  );
}
