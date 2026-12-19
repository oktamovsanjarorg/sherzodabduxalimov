import { useMutation, useQuery } from "@tanstack/react-query";
import type { ViewAsHit } from "@onatili/shared";
import { Eye } from "lucide-react";
import { useEffect, useState } from "react";
import { Empty, PageHeader, Spinner } from "../components/ui";
import { SearchBox } from "../components/ui-lists";
import { api, errMsg } from "../lib/api";
import { inTelegram } from "../lib/telegram";
import { useToast } from "../lib/toast";

const ROLE_LABEL = { STUDENT: "Oʻquvchi", PARENT: "Ota-ona" } as const;

/**
 * Ko'rish rejimi (faqat ega): o'quvchi yoki ota-onani qidirib, ularning Mini App'ini AYNAN o'zi ko'rgandek ochadi.
 * Bu «xulosa» emas: o'sha ilova, o'sha API javoblari, faqat o'qish (yozish server tomonidan rad etiladi). Har ochilish audit logga yoziladi
 */
export function ViewAsPage() {
  const toast = useToast();
  const [q, setQ] = useState("");
  const [term, setTerm] = useState("");
  useEffect(() => {
    const t = setTimeout(() => setTerm(q.trim()), 250);
    return () => clearTimeout(t);
  }, [q]);
  const hits = useQuery({ queryKey: ["view-as", term], queryFn: () => api.viewAsSearch(term), enabled: term.length >= 2 });
  const open = useMutation({
    mutationFn: async (h: ViewAsHit) => {
      const [{ url }, res] = await Promise.all([api.appUrl(), api.viewAsOpen(h.id)]);
      if (!url) throw new Error("Ilova manzili sozlanmagan");
      // Token hash'da: serverga, loglarga va havola tarixiga tushmaydi
      return `${url}/#imp=${res.token}`;
    },
    onSuccess: (href) => {
      // Telegram ichida shu oynada, oddiy brauzerda yangi tabda
      if (inTelegram()) window.location.replace(href);
      else window.open(href, "_blank", "noopener");
    },
    onError: (e) => toast(errMsg(e), "error"),
  });

  return (
    <>
      <PageHeader
        title="Koʻrish rejimi"
        subtitle="Oʻquvchi yoki ota-onani toping va ilovani ular koʻrgandek oching. Faqat oʻqish: test topshirish, esse, toʻlov, xabar yuborish bloklangan, oʻquvchiga hech narsa bormaydi. 25 daqiqa amal qiladi, har ochilish yozib boriladi."
      />
      <SearchBox value={q} onChange={setQ} className="mb-4 sm:w-full" />
      {hits.isFetching && <Spinner className="text-ink-4" />}
      {hits.isError && <p className="text-sm text-red-600">{errMsg(hits.error)}</p>}
      {term.length >= 2 && hits.data?.length === 0 && <Empty title="Hech kim topilmadi" hint="Ism, @username yoki telefonning bir qismini yozing." />}
      {!!hits.data?.length && (
        <div className="card divide-y divide-line">
          {hits.data.map((h) => (
            <div key={h.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
              <div className="min-w-0 flex-1 basis-48">
                <p className="truncate font-semibold">{h.name}</p>
                <p className="text-xs text-ink-3">
                  {ROLE_LABEL[h.role]}
                  {h.groupName ? ` · ${h.groupName}` : ""}
                  {h.username ? ` · @${h.username}` : ""}
                </p>
              </div>
              <button className="btn-primary btn-sm" disabled={open.isPending} onClick={() => open.mutate(h)}>
                <Eye size={14} /> Koʻrish
              </button>
            </div>
          ))}
        </div>
      )}
    </>
  );
}
