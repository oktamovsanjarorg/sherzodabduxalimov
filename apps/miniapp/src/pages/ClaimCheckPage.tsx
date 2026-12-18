import { Avatar, Button, Card, Note } from "@onatili/ui";
import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import { EntryScreen } from "../components/EntryScreen";
import { api } from "../lib/api";
import { useAuth } from "../store/auth";

/**
 * "Bu sizmisiz?" (maket ilova-01): raqami ustoz roʻyxatidagi oʻquvchiga mos kelgan odam buni tasdiqlaydi.
 * Rad etsa, ustozga xabar boradi: notoʻgʻri birlashgan hisob jim qolmaydi.
 */
export function ClaimCheckPage() {
  const { token, user, setSession } = useAuth();
  // «Yoʻq» dan keyin: ustozga xabar ketgani aytiladi, soʻng ilova ochiladi
  const [denied, setDenied] = useState<Parameters<typeof setSession>[1] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const answer = useMutation({
    mutationFn: api.answerClaim,
    onMutate: () => setError(null),
    onSuccess: (me, mine) => {
      if (!mine) setDenied(me);
      else if (token) setSession(token, me);
    },
    onError: () => setError("Javobni yuborib boʻlmadi. Internetni tekshirib, qayta urinib koʻring."),
  });
  if (!user) return null;

  if (denied)
    return (
      <EntryScreen
        testId="entry-claim-denied"
        title="Ustozga xabar berdik"
        sub="Raqamingiz roʻyxatda boshqa oʻquvchiga yozilgan ekan. Ustoz tekshirib, toʻgʻrilaydi."
        foot={
          <Button full onClick={() => token && setSession(token, denied)}>
            Davom etish
          </Button>
        }
      >
        <Note>Savolingiz boʻlsa, Profil boʻlimidagi «Ustozga yozish» orqali yozing.</Note>
      </EntryScreen>
    );

  const name = [user.firstName, user.lastName].filter(Boolean).join(" ");
  return (
    <EntryScreen
      testId="entry-claim"
      title="Bu sizmisiz?"
      sub="Raqamingiz ustoz roʻyxatidagi oʻquvchiga mos keldi."
      foot={
        <>
          <Button full disabled={answer.isPending} onClick={() => answer.mutate(true)}>
            Ha, bu men
          </Button>
          <Button full variant="sec" disabled={answer.isPending} onClick={() => answer.mutate(false)}>
            Yoʻq, boshqa odam
          </Button>
        </>
      }
    >
      <Card>
        <div className="flex items-center gap-2.5">
          <Avatar name={name} size="lg" />
          <div className="min-w-0 flex-1">
            <p className="text-[17px] font-[650]">{name}</p>
            {user.offlineGroup && <p className="text-ds-sm text-ds-ink2">{user.offlineGroup.name} guruhi</p>}
          </div>
        </div>
      </Card>
      {error ? <Note tone="bad">{error}</Note> : <Note tone="ok">Tasdiqlasangiz, davomat, test va esse natijalaringiz shu yerda ochiladi.</Note>}
    </EntryScreen>
  );
}
