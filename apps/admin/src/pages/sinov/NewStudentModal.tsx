import { useMutation, useQueryClient } from "@tanstack/react-query";
import { UserPlus } from "lucide-react";
import { useState } from "react";
import { Field, Modal } from "../../components/ui";
import { api, errMsg } from "../../lib/api";
import { useToast } from "../../lib/toast";

/** Varaqdagi ism: «Qodirov Islombek» — birinchi so'z familiya, qolgani ism (ustoz tuzatadi) */
export function splitSheetName(name: string): { lastName: string; firstName: string } {
  const w = name.trim().split(/\s+/).filter(Boolean);
  return w.length < 2 ? { lastName: "", firstName: w[0] ?? "" } : { lastName: w[0] ?? "", firstName: w.slice(1).join(" ") };
}

/** Sinovga kelgan, ro'yxatda yo'q o'quvchini bazaga qo'shib, shu natijaga bog'laydi */
export function NewStudentModal({ name, onClose, onCreated }: { name: string; onClose: () => void; onCreated: (studentId: string) => void }) {
  const toast = useToast();
  const qc = useQueryClient();
  const [d, setD] = useState(splitSheetName(name));
  const save = useMutation({
    mutationFn: () =>
      api.createStudent({ firstName: d.firstName.trim(), lastName: d.lastName.trim() || null, phone: null, groupId: null, startedOn: null, contacts: [] }),
    onSuccess: (r) => {
      qc.invalidateQueries({ queryKey: ["roster"] });
      qc.invalidateQueries({ queryKey: ["groups"] });
      onCreated(r.studentId);
    },
    onError: (e) => toast(errMsg(e), "error"),
  });
  return (
    <Modal
      title="Yangi oʻquvchi qoʻshish"
      onClose={onClose}
      footer={
        <>
          <button className="btn-secondary" onClick={onClose}>
            Bekor qilish
          </button>
          <button className="btn-primary" disabled={d.firstName.trim().length < 2 || save.isPending} onClick={() => save.mutate()}>
            <UserPlus size={16} /> Qoʻshib, bogʻlash
          </button>
        </>
      }
    >
      <p className="mb-3 text-sm text-ink-3">Oʻquvchi guruhsiz qoʻshiladi, guruhni keyin kartasidan tanlaysiz. Natija unga bogʻlanadi.</p>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Ism">
          <input className="input" autoFocus value={d.firstName} onChange={(e) => setD({ ...d, firstName: e.target.value })} />
        </Field>
        <Field label="Familiya">
          <input className="input" value={d.lastName} onChange={(e) => setD({ ...d, lastName: e.target.value })} />
        </Field>
      </div>
    </Modal>
  );
}
