import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ListPlus } from "lucide-react";
import { type ReactNode, useState } from "react";
import { api, errMsg } from "../../lib/api";
import { useToast } from "../../lib/toast";
import { Field, Modal, Segmented } from "../ui";
import { GroupSelect } from "./GroupSelect";
import { PhonesList } from "./PhonesList";

export type ListKind = "students" | "phones";
export interface ListProps {
  groupId: string;
  onClose: () => void;
  /** Oynaning tepasidagi almashtirgich */
  tabs: ReactNode;
}

/** Ro'yxat bilan kiritish: yangi o'quvchilar yoki bor o'quvchilarning ota-ona raqamlari */
export function ListModal({ kind: initial, groupId, onClose }: { kind: ListKind; groupId: string; onClose: () => void }) {
  const [kind, setKind] = useState(initial);
  const tabs = (
    <Segmented
      value={kind}
      onChange={setKind}
      options={
        [
          ["students", "Yangi o'quvchilar"],
          ["phones", "Ota-ona raqamlari"],
        ] as const
      }
    />
  );
  const List = kind === "students" ? NewStudents : PhonesList;
  return <List groupId={groupId} onClose={onClose} tabs={tabs} />;
}

function NewStudents({ groupId: initial, onClose, tabs }: ListProps) {
  const toast = useToast();
  const qc = useQueryClient();
  const [groupId, setGroupId] = useState(initial);
  const [text, setText] = useState("");
  const [result, setResult] = useState<{ added: number; skipped: { line: string; reason: string }[] } | null>(null);
  const lines = text.split("\n").filter((l) => l.trim()).length;
  const save = useMutation({
    mutationFn: () => api.bulkStudents(groupId || null, text),
    onSuccess: (r) => {
      setResult(r);
      toast(`${r.added} ta o'quvchi qo'shildi`);
      qc.invalidateQueries({ queryKey: ["roster"] });
      qc.invalidateQueries({ queryKey: ["groups"] });
      qc.invalidateQueries({ queryKey: ["users"] });
      if (!r.skipped.length) onClose();
      else setText(r.skipped.map((s) => s.line).join("\n"));
    },
    onError: (e) => toast(errMsg(e), "error"),
  });
  return (
    <Modal
      title="Ro'yxat bilan kiritish"
      onClose={onClose}
      footer={
        <>
          <button className="btn-secondary" onClick={onClose}>
            Yopish
          </button>
          <button className="btn-primary" disabled={!lines || save.isPending} onClick={() => save.mutate()}>
            <ListPlus size={16} /> {lines ? `${lines} ta o'quvchini qo'shish` : "Qo'shish"}
          </button>
        </>
      }
    >
      <div className="space-y-4">
        {tabs}
        <Field label="Guruh">
          <GroupSelect value={groupId} onChange={setGroupId} />
        </Field>
        <Field
          label="Ro'yxat"
          hint="Har qatorda bitta o'quvchi: «Ism Familiya, telefon, ota-onasining telefoni». Raqamlar ixtiyoriy. Excel yoki Telegram'dan nusxalab qo'yish mumkin."
        >
          <textarea
            className="input min-h-[220px] py-2 font-mono text-[16px] sm:text-sm"
            placeholder={"Aziz Karimov, 90 123 45 67, 91 222 33 44\nMadina Aliyeva, 91 234 56 78\nJasur Toshmatov"}
            value={text}
            onChange={(e) => setText(e.target.value)}
          />
        </Field>
        {result && result.skipped.length > 0 && (
          <div className="rounded-lg border border-amber-500/20 bg-amber-50 p-3 text-sm text-amber-800">
            <p className="font-bold">
              {result.added} ta qo'shildi, {result.skipped.length} ta qo'shilmadi:
            </p>
            <ul className="mt-1 space-y-0.5">
              {result.skipped.map((s, i) => (
                <li key={i}>
                  «{s.line}» — {s.reason}
                </li>
              ))}
            </ul>
            <p className="mt-1 text-xs">Qo'shilmaganlari yuqorida qoldi: tuzatib, qayta yuboring.</p>
          </div>
        )}
      </div>
    </Modal>
  );
}
