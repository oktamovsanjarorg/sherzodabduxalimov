import { studentNameInput } from "@onatili/shared";
import { Button, Field, Input, Row } from "@onatili/ui";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { UserRound } from "lucide-react";
import { useState } from "react";
import { api } from "../lib/api";
import { haptic, hapticResult } from "../lib/telegram";
import { useAuth } from "../store/auth";

/** Klaviatura chiqib boʻlgach (~300 ms) maydon ekran oʻrtasiga keladi: iPhoneʼda pastki menyu ostida qolib ketardi */
const keepVisible = (e: React.FocusEvent<HTMLElement>) => {
  const field = e.target;
  if (field instanceof HTMLInputElement) setTimeout(() => field.scrollIntoView({ block: "center" }), 300);
};

/** Profildagi «Ism-familiya» qatori: oʻquvchi ismini oʻzi tuzatadi (joyida ochiladi), ustozga xabar boradi */
export function NameEditor() {
  const { user, token, setSession } = useAuth();
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const save = useMutation({
    mutationFn: api.renameMe,
    onSuccess: async (me) => {
      // Fondagi /me soʻrovi eski ismni qaytarib qoʻymasin
      await qc.cancelQueries({ queryKey: ["me"] });
      qc.setQueryData(["me"], me);
      if (token) setSession(token, me);
      hapticResult("success");
      setOpen(false);
    },
    onError: (e: Error) => setError(e.message),
  });
  const start = () => {
    haptic();
    setFirstName(user?.firstName ?? "");
    setLastName(user?.lastName ?? "");
    setError(null);
    setOpen(true);
  };
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = studentNameInput.safeParse({ firstName, lastName });
    if (!parsed.success) return setError(parsed.error.issues[0]?.message ?? "Ism-familiyani tekshiring");
    setError(null);
    save.mutate(parsed.data);
  };
  const name = [user?.firstName, user?.lastName].filter(Boolean).join(" ");
  // Xodim ismini bu yerda oʻzgartirmaydi (server ham ruxsat bermaydi)
  const isStudent = user?.role === "STUDENT";

  if (!open)
    return (
      <Row
        icon={<UserRound size={22} aria-hidden="true" />}
        title="Ism-familiya"
        sub={<span className="break-words">{name}</span>}
        chevron={isStudent}
        onClick={isStudent ? start : undefined}
      />
    );
  return (
    <li>
      <form className="flex flex-col gap-3 p-4" onSubmit={submit} onFocus={keepVisible}>
        <p className="text-ds-sm text-ds-ink2">Hujjatdagidek toʻliq yozing. Oʻzgarganini ustoz koʻradi.</p>
        <Field label="Ism">
          <Input value={firstName} onChange={(e) => setFirstName(e.target.value)} maxLength={60} autoComplete="given-name" />
        </Field>
        <Field label="Familiya" error={error}>
          <Input value={lastName} onChange={(e) => setLastName(e.target.value)} maxLength={60} autoComplete="family-name" />
        </Field>
        <div className="grid grid-cols-2 gap-2">
          <Button variant="sec" className="!px-2" onClick={() => setOpen(false)}>
            Bekor qilish
          </Button>
          <Button type="submit" className="!px-2" disabled={save.isPending}>
            Saqlash
          </Button>
        </div>
      </form>
    </li>
  );
}
