import { formatMoney, formatSum } from "@onatili/shared";
import { Button, Input } from "@onatili/ui";
import { useMutation } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { api, errMsg } from "../../lib/api";
import { useToast } from "../../lib/toast";

/** Guruhga alohida narx (ixtiyoriy). Bo'sh bo'lsa Tariflardagi umumiy oylik narx ishlatiladi */
export function GroupFeeEditor({ groupId, fee, defaultFee, onSaved }: { groupId: string; fee: number | null; defaultFee: number | null; onSaved: () => void }) {
  const toast = useToast();
  const [v, setV] = useState(fee ? String(fee) : "");
  useEffect(() => {
    setV(fee ? String(fee) : "");
  }, [fee, groupId]);
  const save = useMutation({
    mutationFn: () => api.setGroupFee(groupId, v ? Number(v) : null),
    onSuccess: () => (toast("Oylik summa saqlandi"), onSaved()),
    onError: (e) => toast(errMsg(e), "error"),
  });
  const changed = (fee ? String(fee) : "") !== v;
  return (
    <form className="flex flex-wrap items-center gap-2 px-1" onSubmit={(e) => (e.preventDefault(), save.mutate())}>
      <label htmlFor="group-fee" className="text-ds-sm text-ds-ink2">
        Guruh narxi (oyiga)
      </label>
      <Input
        id="group-fee"
        className="!min-h-[44px] !w-36 !py-2"
        inputMode="numeric"
        placeholder={defaultFee ? formatMoney(defaultFee) : "Oylik summa"}
        title="Boʻsh qoldirilsa, Tariflardagi umumiy oylik narx olinadi"
        value={v ? formatSum(Number(v)) : ""}
        onChange={(e) => setV(e.target.value.replace(/\D/g, "").slice(0, 9))}
      />
      {changed && (
        <Button size="sm" type="submit" disabled={save.isPending}>
          Saqlash
        </Button>
      )}
    </form>
  );
}
