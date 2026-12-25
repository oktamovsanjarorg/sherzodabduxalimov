import { maskPhone, profilePayLine, profileSub, ROLE_LABELS, type Me, type PayLine } from "@onatili/shared";
import { Card, List, Page, Row } from "@onatili/ui";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { CircleHelp, CreditCard, MessageCircle, Phone, Users } from "lucide-react";
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { NameEditor } from "../components/NameEditor";
import { ProfileHead } from "../components/ProfileHead";
import { api } from "../lib/api";
import { haptic, openExternal, requestOwnPhone } from "../lib/telegram";
import { useMeSync } from "../lib/useMeSync";
import { useAuth } from "../store/auth";

const TONE: Record<PayLine["tone"], string | undefined> = { plain: undefined, warn: "text-ds-gold", bad: "text-ds-pen" };

/** Toʻlov, ustoz va ota-ona: oʻquvchi eng koʻp ochadigan qatorlar */
function MainRows({ user }: { user: Me }) {
  const navigate = useNavigate();
  const go = (to: string) => () => {
    haptic();
    navigate(to);
  };
  // Pastki menyu bilan bitta soʻrov (StudentShell)
  const today = useQuery({ queryKey: ["today"], queryFn: api.today });
  const billing = useQuery({ queryKey: ["billing"], queryFn: api.billing });
  const parents = useQuery({ queryKey: ["my-parents"], queryFn: api.myParents });
  const pay = profilePayLine(user, today.data?.payment, !!(billing.data?.offline?.pending ?? billing.data?.pending));
  const approved = parents.data?.parents.filter((p) => p.status === "APPROVED").length ?? 0;
  const pending = parents.data?.parents.some((p) => p.status === "PENDING");
  const parentText = approved ? `${approved} kishi ulangan` : pending ? "Ustoz tasdigʻi kutilmoqda" : parents.data ? "Ulanmagan" : "Ulash va holatini koʻrish";
  return (
    <Card flush data-testid="profile-main">
      <List>
        <Row
          icon={<CreditCard size={22} aria-hidden="true" />}
          title="Toʻlov"
          sub={
            <span className={TONE[pay.tone]} data-tone={pay.tone}>
              {pay.text}
            </span>
          }
          chevron
          onClick={go("/subscribe")}
        />
        <Row icon={<MessageCircle size={22} aria-hidden="true" />} title="Ustozga yozish" sub="Savol, iltimos, xabar" chevron onClick={go("/chat")} />
        <Row icon={<Users size={22} aria-hidden="true" />} title="Ota-onam" sub={parentText} chevron onClick={go("/parents")} />
      </List>
    </Card>
  );
}

/** Ism, telefon va yordam: avval alohida «Sozlamalar» sahifasida edi */
function AccountRows({ user }: { user: Me }) {
  const qc = useQueryClient();
  const [updating, setUpdating] = useState(false);
  const parents = useQuery({ queryKey: ["my-parents"], queryFn: api.myParents });
  const botUrl = parents.data?.inviteUrl.replace(/\?start=.*$/, "") ?? null;

  const updatePhone = async (bot: string) => {
    haptic();
    if (!(await requestOwnPhone(`${bot}?start=phone`))) return;
    setUpdating(true);
    // Bot raqamni saqlagach, profil yangilanadi (useMeSync)
    setTimeout(() => void qc.invalidateQueries({ queryKey: ["me"] }).finally(() => setUpdating(false)), 3000);
  };
  const phone = user.phone ? maskPhone(user.phone) : "Ulanmagan, ulash uchun bosing";

  return (
    <Card flush data-testid="profile-account">
      <List>
        <NameEditor />
        <Row
          icon={<Phone size={22} aria-hidden="true" />}
          title="Telefon"
          sub={updating ? "Yangilanmoqda…" : phone}
          chevron={!!botUrl}
          onClick={botUrl && !updating ? () => void updatePhone(botUrl) : undefined}
        />
        <Row
          icon={<CircleHelp size={22} aria-hidden="true" />}
          title="Yordam"
          sub="Savol yoki muammo boʻlsa, bot orqali"
          chevron={!!botUrl}
          onClick={botUrl ? () => openExternal(botUrl) : undefined}
        />
      </List>
    </Card>
  );
}

/** Oʻquvchi profili (maket ilova-12). Natijalar va davomat bu yerda takrorlanmaydi: ular «Natijalar» tabida */
export function ProfilePage() {
  const user = useAuth((s) => s.user)!;
  useMeSync();
  return (
    <Page className="mx-auto w-full max-w-xl" data-testid="student-profile">
      <ProfileHead user={user} photoUrl={user.photoUrl} sub={user.role === "STUDENT" ? profileSub(user) : ROLE_LABELS[user.role]} />
      <MainRows user={user} />
      <AccountRows user={user} />
    </Page>
  );
}
