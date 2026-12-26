import { CONTACT_RELATIONS, type ContactRelation, tashkentToday } from "@onatili/shared";
import { Button, cx, DateField, Field, Input } from "@onatili/ui";
import { useMutation, useQuery } from "@tanstack/react-query";
import { ChevronDown } from "lucide-react";
import { useRef, useState } from "react";
import { api, errMsg } from "../../lib/api";
import { useRefreshStudents } from "../../lib/students";
import { useToast } from "../../lib/toast";
import { type AddedStudent, AddedSheet } from "../invite/StudentInvite";
import { FOCUS, PanelSheet, Select } from "../PanelUi";
import { useGroupOptions } from "./GroupSelect";

/** Bitta o'quvchi qo'shish: saqlangach taklif havolasi va QR kodi chiqadi, yana qo'shsa shu guruh tanlangan turadi */
export function AddOne({ groupId, onClose }: { groupId: string; onClose: () => void }) {
  const [group, setGroup] = useState(groupId);
  const [added, setAdded] = useState<AddedStudent | null>(null);
  if (added) return <AddedSheet added={added} onAgain={() => setAdded(null)} onClose={onClose} />;
  return (
    <AddForm
      groupId={group}
      onAdded={(s, g) => {
        setGroup(g);
        setAdded(s);
      }}
      onClose={onClose}
    />
  );
}

interface AddFormProps {
  groupId: string;
  onAdded: (s: AddedStudent, groupId: string) => void;
  onClose: () => void;
}

/** Faqat ism majburiy */
function AddForm({ groupId, onAdded, onClose }: AddFormProps) {
  const toast = useToast();
  const refresh = useRefreshStudents();
  const groups = useQuery({ queryKey: ["groups"], queryFn: api.groups });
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
      refresh();
      const groupName = groups.data?.find((g) => g.id === d.groupId)?.name ?? null;
      onAdded({ name: [d.firstName.trim(), d.lastName.trim()].filter(Boolean).join(" "), groupName, inviteUrl: r.inviteUrl }, d.groupId);
    },
    onError: (e) => toast(errMsg(e), "error"),
  });
  const set = (p: Partial<typeof d>) => setD({ ...d, ...p });
  const groupOptions = useGroupOptions();
  const ready = d.firstName.trim().length >= 2;
  return (
    <PanelSheet title="Oʻquvchi qoʻshish" onClose={onClose}>
      <form
        className="flex flex-col gap-3.5"
        onSubmit={(e) => {
          e.preventDefault();
          if (ready && !save.isPending) save.mutate();
        }}
      >
        <div className="grid grid-cols-2 gap-3">
          <Field label="Ism">
            <Input autoFocus autoComplete="off" value={d.firstName} onChange={(e) => set({ firstName: e.target.value })} />
          </Field>
          <Field label="Familiya">
            <Input autoComplete="off" value={d.lastName} onChange={(e) => set({ lastName: e.target.value })} />
          </Field>
        </div>
        <Field label="Telefon">
          <Input type="tel" autoComplete="off" placeholder="90 123 45 67" value={d.phone} onChange={(e) => set({ phone: e.target.value })} />
        </Field>
        <Field label="Guruh">
          <Select value={d.groupId} onChange={(e) => set({ groupId: e.target.value })}>
            {groupOptions}
          </Select>
        </Field>
        <Extra
          startedOn={d.startedOn}
          onStartedOn={(startedOn) => set({ startedOn })}
          relation={parent.relation}
          onRelation={(relation) => setParent({ ...parent, relation })}
          phone={parent.phone}
          onPhone={(phone) => setParent({ ...parent, phone })}
        />
        <Button type="submit" full disabled={!ready || save.isPending}>
          Qoʻshish
        </Button>
      </form>
    </PanelSheet>
  );
}

interface ExtraProps {
  startedOn: string;
  onStartedOn: (ymd: string) => void;
  relation: ContactRelation;
  onRelation: (r: ContactRelation) => void;
  phone: string;
  onPhone: (phone: string) => void;
}

/** «Qoʻshimcha»: yopiq turadi, koʻpincha kerak emas */
function Extra({ startedOn, onStartedOn, relation, onRelation, phone, onPhone }: ExtraProps) {
  const [open, setOpen] = useState(false);
  const date = useRef<HTMLDivElement>(null);
  return (
    <>
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className={cx("flex min-h-ds-tap items-center gap-3 rounded-ds-ctl text-left", FOCUS)}
      >
        <span className="min-w-0 flex-1">
          <span className="block font-[650]">Qoʻshimcha</span>
          <span className="block text-ds-sm text-ds-ink2">Ota-ona raqami, boshlagan sana{startedOn === tashkentToday() ? ": bugun" : ""}</span>
        </span>
        <ChevronDown size={20} aria-hidden="true" className={cx("mr-3 flex-none transition-transform", open && "rotate-180")} />
      </button>
      {open && (
        <>
          <div className="grid grid-cols-[7.5rem_minmax(0,1fr)] items-end gap-3">
            <Field label="Ota-ona raqami">
              <Select aria-label="Kimi" value={relation} onChange={(e) => onRelation(e.target.value as ContactRelation)}>
                {CONTACT_RELATIONS.map((r) => (
                  <option key={r}>{r}</option>
                ))}
              </Select>
            </Field>
            <Input
              type="tel"
              autoComplete="off"
              aria-label="Ota-ona telefoni"
              placeholder="90 123 45 67"
              value={phone}
              onChange={(e) => onPhone(e.target.value)}
            />
          </div>
          {/* Taqvim oynaning pastiga ochiladi: koʻrinadigan joyga suriladi */}
          <div
            ref={date}
            onClick={() =>
              requestAnimationFrame(() => date.current?.querySelector('[role="dialog"]')?.scrollIntoView({ block: "nearest", behavior: "smooth" }))
            }
          >
            <DateField label="Boshlagan sana" value={startedOn} onChange={onStartedOn} />
          </div>
          <p className="-mt-2 text-ds-sm text-ds-ink2">Birinchi toʻlov davri shu sanadan boshlanadi.</p>
        </>
      )}
    </>
  );
}
