import { studentNameInput } from "@onatili/shared";
import { Button, Card, Field, Input } from "@onatili/ui";
import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import { EntryScreen } from "../components/EntryScreen";
import { api } from "../lib/api";
import { useAuth } from "../store/auth";

/** Birinchi ochilish: ustoz oʻquvchini taniy olishi uchun haqiqiy ism-familiya bir marta soʻraladi (Telegram'dagi ism oʻrniga) */
export function StudentNamePage() {
  const { token, setSession } = useAuth();
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const save = useMutation({
    mutationFn: api.setMyName,
    onSuccess: (me) => token && setSession(token, me),
    onError: (e: Error) => setError(e.message),
  });
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = studentNameInput.safeParse({ firstName, lastName });
    if (!parsed.success) return setError(parsed.error.issues[0]?.message ?? "Ism-familiyani tekshiring");
    setError(null);
    save.mutate(parsed.data);
  };

  return (
    <form onSubmit={submit} className="contents">
      <EntryScreen
        testId="entry-name"
        title="Ism-familiyangiz"
        sub="Ustoz sizni roʻyxatda shu ism bilan koʻradi. Natijalaringiz ham shu ismga yoziladi."
        foot={
          <Button full type="submit" disabled={save.isPending}>
            Davom etish
          </Button>
        }
      >
        <Card className="flex flex-col gap-2.5">
          <Field label="Ism">
            <Input value={firstName} onChange={(e) => setFirstName(e.target.value)} maxLength={60} autoComplete="given-name" autoFocus invalid={!!error} />
          </Field>
          <Field label="Familiya" error={error}>
            <Input
              value={lastName}
              onChange={(e) => setLastName(e.target.value)}
              maxLength={60}
              autoComplete="family-name"
              placeholder="Masalan: Allayarova"
              invalid={!!error}
            />
          </Field>
        </Card>
        <p className="px-1.5 text-ds-sm text-ds-ink2">Guruhda oʻqisangiz, ustoz sizni guruhga oʻzi qoʻshadi.</p>
      </EntryScreen>
    </form>
  );
}
