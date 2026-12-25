import { Button, IconButton } from "@onatili/ui";
import { useMutation } from "@tanstack/react-query";
import { Archive, Download, Ellipsis, ListPlus, Plus, QrCode, Settings2 } from "lucide-react";
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { errMsg } from "../../lib/api";
import { downloadedMsg, downloadFile } from "../../lib/download";
import { R } from "../../lib/routes";
import { isOwner } from "../../lib/session";
import { useToast } from "../../lib/toast";
import { MenuRow, PanelSheet } from "../PanelUi";

type Props = { wide: boolean; later: number; onAdd: () => void; onList: () => void; onGroups: () => void; onInvite: () => void };

/** Sahifa tepasidagi amallar: telefonda «⋯» va «+», kompyuterda hammasi ochiq */
export function StudentActions({ wide, later, onAdd, onList, onGroups, onInvite }: Props) {
  const toast = useToast();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const excel = useMutation({
    mutationFn: () => downloadFile("export-all", "onatili.xlsx"),
    onSuccess: (r) => toast(downloadedMsg(r)),
    onError: (e) => toast(errMsg(e), "error"),
  });
  if (wide)
    return (
      <div className="flex flex-none flex-wrap justify-end gap-2">
        {isOwner() && (
          <Button variant="sec" size="sm" disabled={excel.isPending} onClick={() => excel.mutate()} title="Oʻquvchilar, davomat, toʻlovlar: bitta Excel faylda">
            <Download size={16} aria-hidden="true" /> {excel.isPending ? "Tayyorlanmoqda…" : "Excel"}
          </Button>
        )}
        <Button variant="sec" size="sm" onClick={onInvite}>
          <QrCode size={16} aria-hidden="true" /> Guruhga taklif
        </Button>
        <Button variant="sec" size="sm" onClick={onGroups}>
          <Settings2 size={16} aria-hidden="true" /> Guruhlar
        </Button>
        <Button variant="sec" size="sm" onClick={onList}>
          <ListPlus size={16} aria-hidden="true" /> Roʻyxat bilan
        </Button>
        <Button size="sm" onClick={onAdd}>
          <Plus size={16} aria-hidden="true" /> Oʻquvchi qoʻshish
        </Button>
      </div>
    );
  const pick = (go: () => void) => () => {
    setOpen(false);
    go();
  };
  return (
    <div className="flex flex-none gap-2">
      <IconButton label="Yana amallar" fill className="!bg-ds-paper" onClick={() => setOpen(true)}>
        <Ellipsis size={22} aria-hidden="true" />
      </IconButton>
      <IconButton label="Oʻquvchi qoʻshish" className="bg-ds-brand !text-white" onClick={onAdd}>
        <Plus size={24} aria-hidden="true" />
      </IconButton>
      {open && (
        <PanelSheet title="Yana" onClose={() => setOpen(false)}>
          <ul>
            <MenuRow Icon={QrCode} title="Guruhga taklif (QR)" sub="Butun guruhga bitta havola" onClick={pick(onInvite)} />
            <MenuRow Icon={ListPlus} title="Roʻyxat bilan kiritish" sub="Koʻp oʻquvchini bir yoʻla qoʻshish" onClick={pick(onList)} />
            <MenuRow Icon={Settings2} title="Guruhlar" sub="Yangi guruh, nomi, vaqti, yopish" onClick={pick(onGroups)} />
            {isOwner() && (
              <MenuRow
                Icon={Download}
                title="Excelga yuklash"
                sub="Oʻquvchilar, davomat, toʻlovlar"
                disabled={excel.isPending}
                onClick={pick(() => excel.mutate())}
              />
            )}
            {later > 0 && <MenuRow Icon={Archive} title="Eski soʻrovlar va arxiv" sub={`${later} oʻquvchi`} onClick={() => navigate(R.reviewTab("old"))} />}
          </ul>
        </PanelSheet>
      )}
    </div>
  );
}
