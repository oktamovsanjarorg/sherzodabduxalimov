import { useQuery } from "@tanstack/react-query";
import { PaymentCard } from "./PaymentCard";
import { api } from "../../lib/api";

/** Tekshirilmagan cheklar (guruh o'quvchisi va online obuna) — to'lovlar sahifasi tepasida, eng eskisi birinchi */
export function PendingReceipts() {
  const pending = useQuery({ queryKey: ["payments", "PENDING"], queryFn: () => api.payments("PENDING"), refetchInterval: 15_000 });
  const list = pending.data ?? [];
  if (!list.length) return null;
  return (
    <section className="mb-5" aria-label="Tekshiriladigan cheklar">
      <h2 className="mb-2 text-sm font-bold text-amber-800">Chek kutmoqda · {list.length}</h2>
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
        {list.map((p) => (
          <PaymentCard key={p.id} p={p} />
        ))}
      </div>
    </section>
  );
}
