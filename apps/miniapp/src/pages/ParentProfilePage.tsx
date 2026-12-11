import { useQuery } from "@tanstack/react-query";
import { GraduationCap, MessageCircle, Moon, Phone, type LucideIcon } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { MenuList, ProfileCard } from "../components/ProfileCard";
import { SectionTitle } from "../components/ui";
import { api } from "../lib/api";
import { pickChild } from "../lib/pickedChild";
import { tg } from "../lib/telegram";
import { useAuth } from "../store/auth";

/** Ota-ona profili: farzandlari, ustoz bilan aloqa va hisob ma'lumoti */
export function ParentProfilePage() {
  const user = useAuth((s) => s.user);
  const navigate = useNavigate();
  const children = useQuery({ queryKey: ["children"], queryFn: api.myChildren });
  const list = children.data ?? [];
  const approved = list.filter((c) => c.status === "APPROVED").length;
  if (!user) return null;

  return (
    <div className="page-w mx-auto">
      {/* Xodim ham shu ko'rinishni ochadi: rol har doim ota-onaniki */}
      <ProfileCard user={user} role="PARENT">
        <span className="mt-2 rounded-full bg-brand-soft px-3 py-1 text-xs font-bold text-brand">
          {approved ? `${approved} ta farzand ulangan` : list.length ? "Tasdiqlash kutilmoqda" : "Farzand ulanmagan"}
        </span>
      </ProfileCard>

      <SectionTitle>Farzandlarim</SectionTitle>
      {children.isPending ? (
        <div className="skeleton h-16" />
      ) : children.isError ? (
        <p className="card text-sm text-hint">{children.error.message}</p>
      ) : list.length ? (
        <MenuList
          items={list.map((c) => ({
            key: c.id,
            Icon: GraduationCap,
            label: c.name,
            hint: c.status === "PENDING" ? "Ustoz tasdiqlashi kutilmoqda" : (c.groupName ?? "Online o'quvchi"),
            onClick: () => {
              pickChild(c.id);
              navigate("/");
            },
          }))}
        />
      ) : (
        <p className="card text-sm text-hint">Farzandingiz ilovadagi «Ota-onam» bo'limidan yuborgan havolani oching.</p>
      )}

      <SectionTitle>Aloqa</SectionTitle>
      <MenuList
        items={[{ key: "chat", Icon: MessageCircle, label: "Ustozga yozish", hint: "Davomat, to'lov yoki darslar haqida", onClick: () => navigate("/chat") }]}
      />

      <SectionTitle>Hisob</SectionTitle>
      <div className="card divide-y divide-hint/10 py-1">
        <Info Icon={Phone} label="Telefon" value={user.phone ?? "Ulanmagan"} />
        <Info Icon={Moon} label="Rang rejimi" value={tg?.colorScheme === "dark" ? "Tungi" : "Kunduzgi"} />
      </div>
    </div>
  );
}

function Info({ Icon, label, value }: { Icon: LucideIcon; label: string; value: string }) {
  return (
    <div className="flex items-center gap-3 py-3">
      <Icon size={18} className="shrink-0 text-brand" />
      <span className="flex-1 text-sm text-hint">{label}</span>
      <span className="truncate text-sm font-semibold">{value}</span>
    </div>
  );
}
