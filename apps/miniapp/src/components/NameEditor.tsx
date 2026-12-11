import { studentNameInput } from "@onatili/shared";
import { useMutation } from "@tanstack/react-query";
import { UserRound } from "lucide-react";
import { useState } from "react";
import { api } from "../lib/api";
import { hapticResult } from "../lib/telegram";
import { useAuth } from "../store/auth";

const field = "h-11 w-full rounded-xl border-2 border-hint/15 bg-surface px-3 text-[16px] outline-none focus:border-brand";

/** Sozlamalardagi «Ism» qatori: o'quvchi ism-familiyasini o'zi tuzatadi, ustozga xabar boradi */
export function NameEditor() {
  const { user, token, setSession } = useAuth();
  const [open, setOpen] = useState(false);
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const isStudent = user?.role === "STUDENT";
  const save = useMutation({
    mutationFn: api.renameMe,
    onSuccess: (me) => {
      if (token) setSession(token, me);
      hapticResult("success");
      setOpen(false);
    },
    onError: (e: Error) => setError(e.message),
  });
  const start = () => {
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

  if (!open)
    return (
      <div className="flex items-center gap-3 py-3">
        <UserRound size={18} className="text-brand" />
        <span className="min-w-0 flex-1">
          <span className="block text-xs text-hint">Ism-familiya</span>
          <span className="block truncate text-sm font-semibold">{name}</span>
        </span>
        {isStudent && (
          <button className="btn-ghost h-9 w-auto px-3 text-xs" onClick={start}>
            O'zgartirish
          </button>
        )}
      </div>
    );
  return (
    <form className="space-y-2 py-3" onSubmit={submit}>
      <p className="text-xs text-hint">Hujjatdagidek to'liq yozing. O'zgarganini ustoz ko'radi.</p>
      <input
        className={field}
        value={firstName}
        onChange={(e) => setFirstName(e.target.value)}
        maxLength={60}
        autoComplete="given-name"
        placeholder="Ism"
        aria-label="Ism"
      />
      <input
        className={field}
        value={lastName}
        onChange={(e) => setLastName(e.target.value)}
        maxLength={60}
        autoComplete="family-name"
        placeholder="Familiya"
        aria-label="Familiya"
      />
      {error && <p className="text-sm font-semibold text-danger">{error}</p>}
      <div className="flex gap-2">
        <button type="button" className="btn-ghost flex-1" onClick={() => setOpen(false)}>
          Bekor qilish
        </button>
        <button className="btn-primary flex-1" disabled={save.isPending}>
          Saqlash
        </button>
      </div>
    </form>
  );
}
