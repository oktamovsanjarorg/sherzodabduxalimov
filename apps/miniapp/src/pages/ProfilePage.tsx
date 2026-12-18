import { formatDate } from "../lib/hooks";
import { useQuery } from "@tanstack/react-query";
import { BarChart3, CalendarCheck, CreditCard, MessageCircle, Settings, Users } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { MenuList, ProfileCard } from "../components/ProfileCard";
import { api } from "../lib/api";
import { R } from "../lib/routes";
import { useAuth } from "../store/auth";

export function ProfilePage() {
  const user = useAuth((s) => s.user)!;
  const navigate = useNavigate();
  const parents = useQuery({ queryKey: ["my-parents"], queryFn: api.myParents });
  const approved = parents.data?.parents.filter((p) => p.status === "APPROVED").length ?? 0;
  const pending = parents.data?.parents.filter((p) => p.status === "PENDING").length ?? 0;
  const sub = user.subscription;

  const items = [
    { Icon: BarChart3, label: "Statistika", hint: "Natijalar tarixi", to: R.results },
    {
      Icon: CreditCard,
      label: "Toʻlov va obuna",
      hint: user.offlineGroup ? `Offline · ${user.offlineGroup.name}` : sub ? `Faol · ${formatDate(sub.endsAt)} gacha` : "Obuna yoʻq",
      to: "/subscribe",
    },
    { Icon: CalendarCheck, label: "Davomatim", hint: "Offline darslar", to: R.attendance },
    {
      Icon: Users,
      label: "Ota-onam",
      hint: approved ? `${approved} ta tasdiqlangan` : pending ? "Tekshirilmoqda" : "Ulanmagan",
      to: "/parents",
    },
    { Icon: MessageCircle, label: "Ustozga yozish", hint: "Savol, iltimos, xabar", to: "/chat" },
    { Icon: Settings, label: "Sozlamalar", hint: "Hisob, telefon, yordam", to: "/settings" },
  ];

  return (
    <div className="mx-auto page-w">
      <ProfileCard user={user} role={user.role}>
        <span className={`mt-2 rounded-full px-3 py-1 text-xs font-bold ${sub ? "bg-brand-soft text-brand" : "bg-hint/15 text-hint"}`}>
          {sub ? `Obuna faol: ${sub.planName}` : "Obuna olinmagan"}
        </span>
      </ProfileCard>
      <div className="mt-4">
        <MenuList items={items.map(({ to, ...i }) => ({ ...i, key: to, onClick: () => navigate(to) }))} />
      </div>
    </div>
  );
}
