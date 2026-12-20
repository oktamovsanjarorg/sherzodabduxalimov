import { Button, Card, List, Row } from "@onatili/ui";
import { useQuery } from "@tanstack/react-query";
import { CalendarCheck, FileText, Phone, Wallet } from "lucide-react";
import { useEffect } from "react";
import { EntryScreen } from "../components/EntryScreen";
import { api } from "../lib/api";
import { requestOwnPhone } from "../lib/telegram";
import { useAuth } from "../store/auth";

const SEES = [
  { Icon: CalendarCheck, title: "Bugun darsga keldimi", sub: "Darsdan keyin xabar keladi" },
  { Icon: FileText, title: "Esse va test natijalari", sub: "Ustoz bahosi va izohi bilan" },
  { Icon: Wallet, title: "Toʻlov holati", sub: "Qachongacha toʻlangan" },
];

/**
 * Ota-ona havolasi orqali kelgan odam: nima koʻrishi aytiladi va raqami soʻraladi (bot uni ulanishga aylantiradi, ustoz tasdiqlaydi).
 * Raqam oynasi oʻzi ochilmaydi: odam avval kim taklif qilganini oʻqiydi.
 */
export function ParentPhonePage({ onSkip }: { onSkip: () => void }) {
  const { token, user, setSession } = useAuth();
  const me = useQuery({ queryKey: ["me-phone"], queryFn: api.me, refetchInterval: 3000 });
  const parents = useQuery({ queryKey: ["my-parents"], queryFn: api.myParents });
  const botPhoneUrl = parents.data?.inviteUrl.replace(/\?start=.*$/, "?start=phone");
  const child = me.data?.parentInviteFrom ?? user?.parentInviteFrom;

  // Raqam botga yetib bordi: taklif yopiladi va ilova ochiladi
  useEffect(() => {
    if (token && me.data && !me.data.pendingParentInvite) setSession(token, me.data);
  }, [me.data, token, setSession]);

  return (
    <EntryScreen
      testId="entry-parent"
      title="Farzandingizni kuzatasizmi?"
      sub={child ? `${child} sizni ota-onasi sifatida taklif qildi.` : "Farzandingiz sizni ota-onasi sifatida taklif qildi."}
      foot={
        <>
          <Button full disabled={!botPhoneUrl} onClick={() => botPhoneUrl && void requestOwnPhone(botPhoneUrl)}>
            <Phone size={20} aria-hidden="true" />
            Raqamimni ulashish
          </Button>
          <Button full variant="sec" onClick={onSkip}>
            Men ota-ona emasman
          </Button>
        </>
      }
    >
      <Card flush>
        <List>
          {SEES.map(({ Icon, title, sub }) => (
            <Row key={title} icon={<Icon size={22} aria-hidden="true" />} title={title} sub={sub} />
          ))}
        </List>
      </Card>
      <p className="px-1.5 text-ds-sm text-ds-ink2">Raqamingiz faqat ustozga koʻrinadi. Ustoz qoʻngʻiroq qilib tasdiqlaydi.</p>
    </EntryScreen>
  );
}
