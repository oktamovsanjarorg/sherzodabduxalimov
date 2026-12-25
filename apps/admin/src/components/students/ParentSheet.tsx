import { formatPhone, type AdminUserRow } from "@onatili/shared";
import { Button, Card, List } from "@onatili/ui";
import { useMutation } from "@tanstack/react-query";
import { MessageCircle, Phone } from "lucide-react";
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { api, errMsg } from "../../lib/api";
import { R } from "../../lib/routes";
import { can } from "../../lib/session";
import { useRefreshStudents } from "../../lib/students";
import { useToast } from "../../lib/toast";
import { LinkRow } from "../LinkRow";
import { PanelSheet } from "../PanelUi";

/** Ota-ona: telefoni, farzandlari va xabar yozish */
export function ParentSheet({ u, onClose }: { u: AdminUserRow; onClose: () => void }) {
  const navigate = useNavigate();
  return (
    <PanelSheet title={u.name} onClose={onClose}>
      <p className="text-ds-ink2">{["Ota-ona", u.username && `@${u.username}`, !u.phone && "telefoni yoʻq"].filter(Boolean).join(", ")}</p>
      {u.children.length > 0 && (
        <Card flush className="flex-none border border-ds-line">
          <List>
            {u.children.map((name, i) => (
              <LinkRow key={u.childIds[i]} to={R.student(u.childIds[i] ?? "")} title={name} sub="Farzandi" />
            ))}
          </List>
        </Card>
      )}
      <div className="flex flex-wrap gap-2">
        {u.phone && (
          <Button href={`tel:${u.phone}`} variant="sec" className="flex-1">
            <Phone size={18} aria-hidden="true" /> {formatPhone(u.phone)}
          </Button>
        )}
        {can("PARENTS") && u.telegramLinked && (
          <Button className="flex-1" onClick={() => navigate(R.chat(u.userId))}>
            <MessageCircle size={18} aria-hidden="true" /> Xabar yozish
          </Button>
        )}
      </div>
      {can("STUDENT_ACCESS") && u.studentId && <DropProfile u={u} studentId={u.studentId} onDone={onClose} />}
    </PanelSheet>
  );
}

/** Avval oʻquvchi boʻlib kirib, keyin ota-ona boʻlgan odamda ortiqcha oʻquvchi yozuvi qoladi */
function DropProfile({ u, studentId, onDone }: { u: AdminUserRow; studentId: string; onDone: () => void }) {
  const toast = useToast();
  const refresh = useRefreshStudents();
  const [ask, setAsk] = useState(false);
  const del = useMutation({
    mutationFn: () => api.deleteStudent(studentId, true),
    onSuccess: () => {
      toast("Oʻchirildi. Oʻchirilganlardan 30 kun ichida tiklash mumkin");
      refresh();
      onDone();
    },
    onError: (e) => toast(errMsg(e), "error"),
  });
  if (!ask)
    return (
      <Button variant="danger" full onClick={() => setAsk(true)}>
        Oʻchirish
      </Button>
    );
  return (
    <div className="flex flex-col gap-2.5 rounded-ds-ctl bg-ds-pen-soft p-3 text-ds-pen-ink">
      <p>{u.name} oʻchirilsinmi? 30 kun ichida «Oʻchirilganlar»dan tiklash mumkin.</p>
      <div className="flex gap-2">
        <Button variant="danger" size="sm" className="flex-1 !bg-ds-paper" disabled={del.isPending} onClick={() => del.mutate()}>
          Ha, oʻchirish
        </Button>
        <Button variant="sec" size="sm" className="flex-1" onClick={() => setAsk(false)}>
          Qaytish
        </Button>
      </div>
    </div>
  );
}
