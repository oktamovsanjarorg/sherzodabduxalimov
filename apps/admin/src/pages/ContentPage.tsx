import type { AdminCourse, AdminLesson, AdminTopic } from "@onatili/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowDown, ArrowUp, Check, FileText, Film, Link2, Pencil, Plus, Trash2, X } from "lucide-react";
import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Badge, ConfirmButton, Empty, PageHeader, Spinner, Toggle } from "../components/ui";
import { api, errMsg } from "../lib/api";
import { useToast } from "../lib/toast";

export function ContentPage() {
  const toast = useToast();
  const qc = useQueryClient();
  const courses = useQuery({
    queryKey: ["courses"],
    queryFn: api.courses,
    // Video qayta ishlanayotgan bo'lsa, holatini yangilab turamiz
    refetchInterval: (q) =>
      q.state.data?.some((c) => c.topics.some((t) => t.lessons.some((l) => l.video?.status === "PROCESSING" || l.video?.status === "UPLOADING")))
        ? 5000
        : false,
  });
  const create = useMutation({
    mutationFn: () => api.createCourse({ title: "Yangi kurs" }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["courses"] }),
    onError: (e) => toast(errMsg(e), "error"),
  });

  return (
    <>
      <PageHeader
        title="Darslar"
        subtitle="Kurs → mavzu → dars va mavzu testi. Oʻquvchi faqat nashr qilingan kursdagi nashr qilingan dars va testlarni koʻradi."
        actions={
          <button className="btn-secondary" onClick={() => create.mutate()} disabled={create.isPending}>
            <Plus size={16} /> Kurs qoʻshish
          </button>
        }
      />
      {courses.isPending && <Spinner className="text-ink-4" />}
      {courses.isError && <p className="text-sm text-red-600">{errMsg(courses.error)}</p>}
      {courses.data?.length === 0 && <Empty title="Hali kurs yoʻq" hint="Birinchi kursni yarating, keyin unga mavzu va darslar qoʻshing." />}
      <div className="space-y-6">
        {courses.data?.map((c) => (
          <CourseCard key={c.id} course={c} />
        ))}
      </div>
    </>
  );
}

function useRefresh() {
  const qc = useQueryClient();
  const toast = useToast();
  return {
    ok: (msg?: string) => {
      qc.invalidateQueries({ queryKey: ["courses"] });
      if (msg) toast(msg);
    },
    fail: (e: unknown) => toast(errMsg(e), "error"),
  };
}

function InlineTitle({ value, onSave, className = "" }: { value: string; onSave: (v: string) => void; className?: string }) {
  const [edit, setEdit] = useState(false);
  const [v, setV] = useState(value);
  if (!edit)
    return (
      <button
        className={`tap group flex min-w-0 items-center gap-2 text-left ${className}`}
        onClick={() => {
          setV(value);
          setEdit(true);
        }}
      >
        <span className="min-w-0 break-words">{value}</span>
        <Pencil size={14} className="shrink-0 text-ink-5 group-hover:text-ink-3" />
      </button>
    );
  const save = () => {
    if (v.trim() && v.trim() !== value) onSave(v.trim());
    setEdit(false);
  };
  return (
    // Telefonda tahrir maydoni butun qatorni egallaydi: nom to'liq ko'rinsin
    <span className="flex min-w-0 flex-1 basis-full items-center gap-1 sm:basis-auto">
      <input
        autoFocus
        className="input h-10 min-w-0 flex-1 sm:h-9"
        value={v}
        onChange={(e) => setV(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") save();
          if (e.key === "Escape") setEdit(false);
        }}
      />
      <button className="btn-ghost h-9 w-9 p-0" onClick={save} aria-label="Saqlash">
        <Check size={16} />
      </button>
      <button className="btn-ghost h-9 w-9 p-0" onClick={() => setEdit(false)} aria-label="Bekor qilish">
        <X size={16} />
      </button>
    </span>
  );
}

function CourseCard({ course }: { course: AdminCourse }) {
  const r = useRefresh();
  const [newTopic, setNewTopic] = useState("");
  const update = useMutation({
    mutationFn: (d: Parameters<typeof api.updateCourse>[1]) => api.updateCourse(course.id, d),
    onSuccess: () => r.ok("Saqlandi"),
    onError: r.fail,
  });
  const del = useMutation({
    mutationFn: () => api.deleteCourse(course.id),
    onSuccess: () => r.ok("Kurs oʻchirildi. Oʻchirilganlardan 30 kun ichida tiklash mumkin"),
    onError: r.fail,
  });
  const addTopic = useMutation({
    mutationFn: () => api.createTopic(course.id, newTopic.trim()),
    onSuccess: () => {
      setNewTopic("");
      r.ok("Mavzu qoʻshildi");
    },
    onError: r.fail,
  });

  return (
    <section className="card">
      <div className="flex flex-wrap items-center gap-3 border-b border-line px-4 py-4 sm:gap-4 sm:px-5">
        <InlineTitle value={course.title} onSave={(title) => update.mutate({ title })} className="text-lg font-bold" />
        <span className="flex-1" />
        <Toggle
          checked={course.isPublished}
          onChange={(isPublished) => update.mutate({ isPublished })}
          label={course.isPublished ? "Nashr qilingan" : "Qoralama"}
        />
        <ConfirmButton onConfirm={() => del.mutate()}>
          <Trash2 size={14} />
        </ConfirmButton>
      </div>

      {!course.isPublished && (
        <p className="border-b border-line bg-amber-50 px-4 py-2.5 text-sm text-amber-800 sm:px-5">
          Kurs qoralamada: ichidagi darslar va testlar «Nashr» boʻlsa ham oʻquvchiga koʻrinmaydi.
        </p>
      )}
      {course.topics.length === 0 && <p className="px-4 py-4 text-sm text-ink-3 sm:px-5">Hali mavzu yoʻq. Pastda birinchi mavzuni qoʻshing.</p>}
      <div className="divide-y divide-line">
        {course.topics.map((t, i) => (
          <TopicBlock key={t.id} topic={t} index={i} topicIds={course.topics.map((x) => x.id)} />
        ))}
      </div>

      <form
        className="flex gap-2 border-t border-line px-4 py-3 sm:px-5"
        onSubmit={(e) => {
          e.preventDefault();
          if (newTopic.trim()) addTopic.mutate();
        }}
      >
        <input className="input min-w-0 sm:max-w-sm" placeholder="Yangi mavzu nomi" value={newTopic} onChange={(e) => setNewTopic(e.target.value)} />
        <button className="btn-secondary" disabled={!newTopic.trim() || addTopic.isPending}>
          <Plus size={16} /> Mavzu
        </button>
      </form>
    </section>
  );
}

function move(ids: string[], i: number, d: -1 | 1) {
  const next = [...ids];
  [next[i], next[i + d]] = [next[i + d], next[i]];
  return next;
}

function TopicBlock({ topic, index, topicIds }: { topic: AdminTopic; index: number; topicIds: string[] }) {
  const r = useRefresh();
  const navigate = useNavigate();
  const rename = useMutation({ mutationFn: (title: string) => api.updateTopic(topic.id, title), onSuccess: () => r.ok("Saqlandi"), onError: r.fail });
  const del = useMutation({
    mutationFn: () => api.deleteTopic(topic.id),
    onSuccess: () => r.ok("Mavzu oʻchirildi. Oʻchirilganlardan 30 kun ichida tiklash mumkin"),
    onError: r.fail,
  });
  const reorder = useMutation({
    mutationFn: (a: { kind: "topic" | "lesson"; ids: string[] }) => api.reorder(a.kind, a.ids),
    onSuccess: () => r.ok(),
    onError: r.fail,
  });
  const addLesson = useMutation({
    mutationFn: () => api.createLesson(topic.id, { title: "Yangi dars" }),
    onSuccess: (l) => {
      r.ok();
      navigate(`/lessons/${l.id}`);
    },
    onError: r.fail,
  });
  const lessonIds = topic.lessons.map((l) => l.id);

  return (
    <div className="px-3 py-4 sm:px-5">
      <div className="mb-2 flex flex-wrap items-center gap-1 sm:flex-nowrap sm:gap-2">
        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-surface-3 text-xs font-bold text-ink-3">{index + 1}</span>
        <InlineTitle value={topic.title} onSave={(t) => rename.mutate(t)} className="font-bold" />
        <span className="flex-1" />
        <button
          className="btn-ghost h-9 w-9 shrink-0 p-0"
          disabled={index === 0}
          onClick={() => reorder.mutate({ kind: "topic", ids: move(topicIds, index, -1) })}
          aria-label="Yuqoriga"
        >
          <ArrowUp size={15} />
        </button>
        <button
          className="btn-ghost h-9 w-9 shrink-0 p-0"
          disabled={index === topicIds.length - 1}
          onClick={() => reorder.mutate({ kind: "topic", ids: move(topicIds, index, 1) })}
          aria-label="Pastga"
        >
          <ArrowDown size={15} />
        </button>
        <ConfirmButton onConfirm={() => del.mutate()} className="btn-ghost h-9 w-9 shrink-0 p-0 text-ink-4 hover:text-red-600">
          <Trash2 size={15} />
        </ConfirmButton>
      </div>

      <ul className="space-y-0.5 sm:ml-9">
        {topic.lessons.map((l, i) => (
          <LessonRow
            key={l.id}
            lesson={l}
            first={i === 0}
            last={i === topic.lessons.length - 1}
            onMove={(d) => reorder.mutate({ kind: "lesson", ids: move(lessonIds, i, d) })}
          />
        ))}
        {topic.tests.map((t) => (
          <li key={t.id}>
            <Link to={`/tests/${t.id}`} className="flex flex-wrap items-center gap-x-2 gap-y-1.5 rounded-lg px-2 py-2 text-sm hover:bg-surface-2 sm:px-3">
              <FileText size={16} className="shrink-0 text-sky-600" />
              <span className="min-w-0 flex-1 font-semibold sm:truncate">{t.title}</span>
              <span className="order-last flex w-full flex-wrap gap-1 pl-6 sm:order-none sm:w-auto sm:pl-0">
                <Badge tone="blue">Test · {t.questionCount} savol</Badge>
                {t.isPublished ? <Badge tone="green">Nashr</Badge> : <Badge>Qoralama</Badge>}
              </span>
              <span className="hidden w-[72px] sm:block" aria-hidden />
            </Link>
          </li>
        ))}
      </ul>
      <div className="mt-2 flex flex-wrap gap-2 sm:ml-9">
        <button className="btn-ghost btn-sm text-brand" onClick={() => addLesson.mutate()} disabled={addLesson.isPending}>
          <Plus size={14} /> Dars qoʻshish
        </button>
        <Link to={`/tests/new?topicId=${topic.id}`} className="btn-ghost btn-sm text-sky-700">
          <Plus size={14} /> Mavzu testi
        </Link>
      </div>
    </div>
  );
}

export function VideoBadge({ lesson }: { lesson: AdminLesson }) {
  const v = lesson.video;
  if (v?.status === "READY")
    return (
      <Badge tone="green">
        <Film size={11} /> Video tayyor
      </Badge>
    );
  if (v?.status === "PROCESSING")
    return (
      <Badge tone="amber">
        <Spinner className="h-3 w-3" /> Ishlanmoqda {v.processingPct ?? 0}%
      </Badge>
    );
  if (v?.status === "UPLOADING") return <Badge tone="amber">Yuklanmoqda {Math.round((v.receivedBytes / v.sizeBytes) * 100)}%</Badge>;
  if (v?.status === "FAILED") return <Badge tone="red">Video xato</Badge>;
  if (lesson.videoUrl)
    return (
      <Badge tone="blue">
        <Link2 size={11} /> Havola
      </Badge>
    );
  return <Badge>Video yoʻq</Badge>;
}

function LessonRow({ lesson, first, last, onMove }: { lesson: AdminLesson; first: boolean; last: boolean; onMove: (d: -1 | 1) => void }) {
  return (
    <li className="group flex flex-wrap items-center gap-x-2 gap-y-1.5 rounded-lg px-2 py-2 hover:bg-surface-2 sm:px-3">
      <Film size={16} className="shrink-0 text-brand" />
      <Link to={`/lessons/${lesson.id}`} className="tap min-w-0 flex-1 text-sm font-semibold hover:text-brand sm:truncate">
        {lesson.title}
      </Link>
      {/* Telefonda: nom tagida alohida qator; kompyuterda: o'ng tomonda */}
      <span className="order-last flex w-full flex-wrap items-center gap-1 pl-6 sm:order-none sm:w-auto sm:pl-0">
        <VideoBadge lesson={lesson} />
        {lesson.isFree && <Badge tone="brand">Bepul</Badge>}
        {lesson.isPublished ? <Badge tone="green">Nashr</Badge> : <Badge>Qoralama</Badge>}
      </span>
      <span className="flex transition md:opacity-0 md:group-hover:opacity-100">
        <button className="btn-ghost h-9 w-9 p-0" disabled={first} onClick={() => onMove(-1)} aria-label="Yuqoriga">
          <ArrowUp size={15} />
        </button>
        <button className="btn-ghost h-9 w-9 p-0" disabled={last} onClick={() => onMove(1)} aria-label="Pastga">
          <ArrowDown size={15} />
        </button>
      </span>
    </li>
  );
}
