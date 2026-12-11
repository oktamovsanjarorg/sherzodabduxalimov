import { CONTACT_RELATIONS, type ContactRelation, tashkentToday } from "@onatili/shared";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { UserPlus } from "lucide-react";
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { api, errMsg } from "../../lib/api";
import { useToast } from "../../lib/toast";
import { Field, Modal } from "../ui";
import { GroupSelect } from "./GroupSelect";

/** Bitta o'quvchi qo'shish: saqlangach kartasi ochiladi */
export function AddOneModal({ groupId, onClose }: { groupId: string; onClose: () => void }) {
  const toast = useToast();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [d, setD] = useState({ firstName: "", lastName: "", phone: "", groupId, startedOn: tashkentToday() });
  const [parent, setParent] = useState({ relation: "Onasi" as ContactRelation, phone: "" });
  const save = useMutation({
    mutationFn: () =>
      api.createStudent({
        firstName: d.firstName.trim(),
        lastName: d.lastName.trim() || null,
        phone: d.phone.trim() || null,
        groupId: d.groupId || null,
        startedOn: d.startedOn || null,
        contacts: parent.phone.trim() ? [{ ...parent, name: null }] : [],
      }),
    onSuccess: (r) => {
      toast("O'quvchi qo'shildi");
      qc.invalidateQueries({ queryKey: ["roster"] });
      qc.invalidateQueries({ queryKey: ["groups"] });
      qc.invalidateQueries({ queryKey: ["users"] });
      navigate(`/students/${r.studentId}`);
    },
    onError: (e) => toast(errMsg(e), "error"),
  });
  return (
    <Modal
      title="O'quvchi qo'shish"
      onClose={onClose}
      footer={
        <>
          <button className="btn-secondary" onClick={onClose}>
            Bekor qilish
          </button>
          <button className="btn-primary" disabled={d.firstName.trim().length < 2 || save.isPending} onClick={() => save.mutate()}>
            <UserPlus size={16} /> Qo'shish
          </button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <Field label="Ism">
            <input className="input" autoFocus value={d.firstName} onChange={(e) => setD({ ...d, firstName: e.target.value })} />
          </Field>
          <Field label="Familiya">
            <input className="input" value={d.lastName} onChange={(e) => setD({ ...d, lastName: e.target.value })} />
          </Field>
        </div>
        <Field label="Telefon" hint="O'quvchi botda shu raqamni ulashsa, hisobi avtomatik bog'lanadi">
          <input className="input" inputMode="tel" placeholder="90 123 45 67" value={d.phone} onChange={(e) => setD({ ...d, phone: e.target.value })} />
        </Field>
        <Field label="Ota-ona raqami" hint="Ixtiyoriy, qo'ng'iroq uchun. Keyin kartasida yana qo'shsa bo'ladi">
          <div className="grid grid-cols-[7rem_1fr] gap-2">
            <select
              className="input px-2"
              aria-label="Kimi"
              value={parent.relation}
              onChange={(e) => setParent({ ...parent, relation: e.target.value as ContactRelation })}
            >
              {CONTACT_RELATIONS.map((r) => (
                <option key={r}>{r}</option>
              ))}
            </select>
            <input
              className="input"
              type="tel"
              inputMode="tel"
              aria-label="Ota-ona telefoni"
              placeholder="90 123 45 67"
              value={parent.phone}
              onChange={(e) => setParent({ ...parent, phone: e.target.value })}
            />
          </div>
        </Field>
        <Field label="Guruh">
          <GroupSelect value={d.groupId} onChange={(v) => setD({ ...d, groupId: v })} />
        </Field>
        <Field label="O'qishni boshlagan sana" hint="Birinchi to'lov davri shu sanadan boshlanadi">
          <input className="input" type="date" value={d.startedOn} onChange={(e) => setD({ ...d, startedOn: e.target.value })} />
        </Field>
      </div>
    </Modal>
  );
}
