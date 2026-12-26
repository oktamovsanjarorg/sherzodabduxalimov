import type {
  ViewAsHit,
  ViewAsResponse,
  PlatformAdvice,
  Me,
  Permission,
  StaffAddInput,
  StaffList,
  StudentAdvice,
  StudentSummaryReply,
  StudentSummaryView,
  PaymentInsights,
  NewcomersResult,
  InboxView,
  StudentReviewBulkInput,
  DuplicateRow,
  TeacherStats,
  AdminPayment,
  AdminPlan,
  AdminSubscriptions,
  VoiceView,
  EssayAnnotations,
  TextMark,
  RosterRow,
  ContactsBulkInput,
  ContactsBulkResult,
  ContactsPreview,
  ContactsPreviewInput,
  StudentNewInput,
  StudentUpdateInput,
  StudentInfoInput,
  StudentDetail,
  StudentViewCounts,
  AdminHwEssay,
  AdminEssayStats,
  BackupList,
  ExternalNoticePart,
  ExternalNoticeResult,
  ExternalPreview,
  ExternalFindRow,
  ExternalTestSummary,
  ExternalTestDetail,
  ExternalRankingRow,
  AdminEssayLogRow,
  EssayStatsPeriod,
  TeacherEssayReviewInput,
  MonthIncome,
  OfflineLedger,
  OfflineRestInput,
  OfflineRestKindInput,
  PartialMonth,
  FinishedStudent,
  FollowUps,
  BillingCard,
  BillingSettingsInput,
  PaymentStatusName,
  PlanInput,
  AdminEssay,
  AdminPassage,
  PassageInput,
  AdminGroup,
  GroupInvite,
  AdminParentLink,
  AdminUserRow,
  AdminStudent,
  AttendanceDay,
  AttendanceMonth,
  AttendanceNotifyResult,
  AttendanceSaveInput,
  GroupInput,
  AdminCourse,
  AdminLesson,
  AdminQuestion,
  AdminTestDetail,
  AdminTestRow,
  AdminVideo,
  AuthResponse,
  CourseInput,
  LessonInput,
  Paged,
  QuestionInput,
  TestInput,
} from "@onatili/shared";
import { clearSession, loadSession } from "./session";
import { downloadByLink } from "./download";

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
    public body: Record<string, unknown> = {},
  ) {
    super(message);
  }
}

export async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = loadSession()?.token;
  const res = await fetch(`/api${path}`, {
    ...init,
    headers: {
      ...(init.body && typeof init.body === "string" ? { "Content-Type": "application/json" } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...init.headers,
    },
  });
  if (res.status === 401 && !path.startsWith("/auth/")) {
    clearSession();
    window.location.href = `${import.meta.env.BASE_URL}login?expired=1`;
  }
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new ApiError(res.status, body.message ?? res.statusText, body);
  }
  return res.json() as Promise<T>;
}

export const json = (method: string, body?: unknown): RequestInit => ({ method, body: body === undefined ? undefined : JSON.stringify(body) });

export interface AdminDashboard {
  pendingParents: number;
  /** Ota-ona yoki o'quvchi yozgan, javob kutayotgan suhbatlar */
  waitingMessages: number;
  newStudents: number;
  pendingEssays: number;
  pendingEssaysBy: { hw: number; mock: number };
  pendingPayments: number;
  expiringSubscriptions: number;
  videos: { processing: number; failed: number };
  students: { total: number; withoutApprovedParent: number };
  attendanceToday: { date: string; groups: { id: string; name: string; schedule: string | null; marked: number; total: number }[] };
  attendanceMissed: { groupId: string; name: string; date: string }[];
  content: { lessonsPublished: number; lessonsDraft: number; tests: number; questions: number };
}

export interface TrashRow {
  id: string;
  kind: string;
  title: string;
  rows: number;
  deletedBy: string | null;
  createdAt: string;
  purgeAt: string;
}

export const api = {
  /** Mini App manzili: o'quvchi yoki ota-ona ko'rinishiga o'tish */
  /** «Ko'rish rejimi»: o'quvchi/ota-onani qidirish va ularning ilovasini faqat o'qish tokeni bilan ochish (faqat ega) */
  viewAsSearch: (q: string) => request<ViewAsHit[]>(`/admin/view-as/search?${new URLSearchParams({ q })}`),
  viewAsOpen: (userId: string) => request<ViewAsResponse>("/admin/view-as", json("POST", { userId })),
  appUrl: () => request<{ url: string | null }>("/me/app-url"),
  users: (q: string, role?: AdminUserRow["role"]) =>
    request<AdminUserRow[]>(`/admin/users?${new URLSearchParams({ ...(q ? { q } : {}), ...(role ? { role } : {}) })}`),
  /** «Kimlar koʻrinsin?» roʻyxatidagi sonlar */
  studentViews: () => request<StudentViewCounts>("/admin/students/views"),
  roster: (groupId: string, q: string) =>
    request<RosterRow[]>(`/admin/roster?${new URLSearchParams({ ...(groupId ? { groupId } : {}), ...(q ? { q } : {}) })}`),
  student: (id: string) => request<StudentDetail>(`/admin/students/${id}`),
  createStudent: (d: StudentNewInput) => request<{ studentId: string; inviteUrl: string | null }>("/admin/students", json("POST", d)),
  bulkStudents: (groupId: string | null, text: string) =>
    request<{ added: number; skipped: { line: string; reason: string }[] }>("/admin/students/bulk", json("POST", { groupId, text })),
  updateStudent: (id: string, d: StudentUpdateInput) => request<StudentDetail>(`/admin/students/${id}`, json("PATCH", d)),
  previewContacts: (d: ContactsPreviewInput) => request<ContactsPreview>("/admin/student-contacts/preview", json("POST", d)),
  saveContacts: (d: ContactsBulkInput) => request<ContactsBulkResult>("/admin/student-contacts", json("POST", d)),
  saveStudentInfo: (id: string, d: StudentInfoInput) => request<StudentDetail>(`/admin/students/${id}/info`, json("PUT", d)),
  deleteStudent: (id: string, force = false) => request(`/admin/students/${id}${force ? "?force=1" : ""}`, json("DELETE")),
  setStudentAccess: (id: string, mode: "AUTO" | "FREE" | "CLOSED") => request<StudentDetail>(`/admin/students/${id}/access`, json("PATCH", { mode })),
  blockStudent: (id: string, blocked: boolean, reason: string | null) =>
    request<StudentDetail>(`/admin/students/${id}/block`, json("POST", { blocked, reason })),
  deleteParentLink: (id: string) => request(`/admin/parent-links/${id}`, json("DELETE")),
  /** Guruhga taklif havolasi: POST yangisini yaratadi (eskisi ishlamay qoladi), DELETE oʻchiradi */
  groupInvite: (id: string) => request<GroupInvite>(`/admin/groups/${id}/invite`),
  resetGroupInvite: (id: string) => request<GroupInvite>(`/admin/groups/${id}/invite`, json("POST")),
  disableGroupInvite: (id: string) => request<GroupInvite>(`/admin/groups/${id}/invite`, json("DELETE")),
  resetStudentInvite: (id: string) => request<{ inviteUrl: string }>(`/admin/students/${id}/invite`, json("POST")),
  payments: (status: PaymentStatusName) => request<AdminPayment[]>(`/admin/payments?status=${status}`),
  approvePayment: (id: string) => request<{ ok: true; endsAt: string | null }>(`/admin/payments/${id}/approve`, json("POST")),
  rejectPayment: (id: string, reason: string) => request(`/admin/payments/${id}/reject`, json("POST", { reason })),
  /** «Qaytarish»: endigina tasdiqlangan yoki yozilgani xuddi bosilmagandek boʻladi */
  undoPayment: (id: string) => request(`/admin/payments/${id}/undo`, json("POST")),
  revokePayment: (id: string, reason?: string) => request(`/admin/payments/${id}/revoke`, json("POST", { reason })),
  /** Yuklash uchun 2 daqiqalik imzolangan havola (blob emas). bot: fayl botga ham yuboriladi */
  downloadLink: (kind: string, id = "") => request<{ url: string; bot: boolean }>("/admin/downloads/link", json("POST", { kind, id })),
  backups: () => request<BackupList>("/admin/backups"),
  externalTests: () => request<{ tests: ExternalTestSummary[] }>("/admin/external-tests"),
  externalTest: (id: string) => request<ExternalTestDetail>(`/admin/external-tests/${id}`),
  externalRanking: (days: number) => request<ExternalRankingRow[]>(`/admin/external-tests/ranking?days=${days}`),
  externalCsvPreview: (d: { fileName: string; base64: string; title: string | null; targetId?: string }) =>
    request<ExternalPreview>("/admin/external-tests/csv/preview", json("POST", d)),
  externalCsvImport: (d: { fileName: string; base64: string; title: string | null; targetId?: string }) =>
    request<{ id: string; created: number; updated: number; matched: number }>("/admin/external-tests/csv/import", json("POST", d)),
  externalLink: (testId: string, resultId: string, studentId: string | null, outsider = false) =>
    request(`/admin/external-tests/${testId}/results/${resultId}`, json("PATCH", { studentId, outsider })),
  externalEssays: (id: string, items: { resultId: string; score: number | null }[]) =>
    request<{ updated: number }>(`/admin/external-tests/${id}/essays`, json("POST", { items })),
  externalEssayFile: (id: string, d: { fileName: string; base64: string }) =>
    request<{ items: { resultId: string; name: string; fileName: string; score24: number }[]; unmatched: string[]; missing: number; bad: string[] }>(
      `/admin/external-tests/${id}/essays/file`,
      json("POST", d),
    ),
  externalNotify: (id: string, part: ExternalNoticePart) => request<ExternalNoticeResult>(`/admin/external-tests/${id}/notify`, json("POST", { part })),
  externalRegrade: (id: string) =>
    request<{ total: number; raised: number; unchanged: number; lowered: number }>(`/admin/external-tests/${id}/regrade`, json("POST")),
  externalKey: (id: string, changes: { q: number; key: string | null }[]) =>
    request<{ total: number; raised: number; lowered: number; unchanged: number; keyEdits: Record<string, string> }>(
      `/admin/external-tests/${id}/key`,
      json("PATCH", { changes }),
    ),
  externalMerge: (id: string, sourceId: string) =>
    request<{ moved: number; conflicts: number; unmatched: number }>(`/admin/external-tests/${id}/merge`, json("POST", { sourceId })),
  externalDelete: (id: string) => request(`/admin/external-tests/${id}`, { method: "DELETE" }),
  externalFind: (q: string) => request<ExternalFindRow[]>(`/admin/external-tests/find?q=${encodeURIComponent(q)}`),
  /**
   * Zaxira faylini yuklab olish: server 10 daqiqalik imzolangan havola beradi, faylni brauzer o'zi yuklaydi
   * (o'z yuklab olish oynasi, foiz, davom ettirish). Avval JS xotirasiga yig'ilardi: GB'lik media va telefonda yiqilardi.
   */
  downloadBackup: async (name: string) => {
    const { url } = await request<{ url: string }>(`/admin/backups/${encodeURIComponent(name)}/link`, json("POST"));
    downloadByLink(url, name);
  },
  /** Chek rasmi: avtorizatsiya sarlavhasi kerak, shuning uchun <img src> emas, blob */
  receipt: async (id: string) => {
    const res = await fetch(`/api/admin/payments/${id}/receipt`, { headers: { Authorization: `Bearer ${loadSession()?.token}` } });
    if (!res.ok) throw new ApiError(res.status, "Chekni yuklab boʻlmadi");
    return URL.createObjectURL(await res.blob());
  },
  subscriptions: () => request<AdminSubscriptions>("/admin/subscriptions"),
  offlineLedger: (groupId: string, month: string) => request<OfflineLedger>(`/admin/offline-payments?groupId=${groupId}&month=${month}`),
  /** Shu oy tushumi; groupId berilsa faqat shu guruhniki */
  monthIncome: (month: string, groupId?: string) =>
    request<MonthIncome>(`/admin/offline-payments/income?month=${month}${groupId ? `&groupId=${groupId}` : ""}`),
  markOffline: (d: {
    studentId: string;
    month?: string;
    periodStart?: string;
    periodEnd?: string;
    paidOn?: string;
    amountUzs?: number;
    note?: string | null;
    confirmed?: boolean;
  }) => request<{ ok: true; lateDays: number; created: boolean }>("/admin/offline-payments", json("PUT", d)),
  offlineNextPeriod: (studentId: string) =>
    request<{
      /** Server bo'yicha bugun (Toshkent) */
      today: string;
      name: string;
      approvedParents: number;
      coveredUntil: string | null;
      nextPeriodStart: string;
      startedOn: string | null;
      feeUzs: number | null;
      hasGroup: boolean;
      partials: PartialMonth[];
    }>(`/admin/offline-payments/student/${studentId}`),
  /** whole: endigina bosilgan «Toʻladi»ni qaytarish, 2–3 oylik boʻlsa hamma oyi */
  unmarkOffline: (studentId: string, month: string, whole = false) =>
    request(`/admin/offline-payments/${studentId}/${month}${whole ? "?whole=1" : ""}`, json("DELETE")),
  /** Qisman toʻlangan oyning qolgan puli */
  payRest: (d: OfflineRestInput) => request<{ ok: true }>("/admin/offline-payments/rest", json("POST", d)),
  setRestKind: (d: OfflineRestKindInput) => request<{ ok: true }>("/admin/offline-payments/rest-kind", json("POST", d)),
  setGroupFee: (groupId: string, monthlyFeeUzs: number | null) => request(`/admin/offline-payments/groups/${groupId}/fee`, json("PATCH", { monthlyFeeUzs })),
  setStudentFee: (studentId: string, feeUzs: number | null) => request(`/admin/offline-payments/students/${studentId}/fee`, json("PATCH", { feeUzs })),
  finishedStudents: () => request<FinishedStudent[]>("/admin/offline-payments/finished"),
  finishStudent: (id: string) => request<{ ok: true }>(`/admin/offline-payments/students/${id}/finish`, json("POST")),
  restoreStudent: (id: string) => request<{ ok: true; groupName: string }>(`/admin/offline-payments/students/${id}/restore`, json("POST")),
  remindDebtors: (groupId: string, studentIds: string[]) =>
    request<{ students: number; messages: number }>("/admin/offline-payments/remind", json("POST", { groupId, studentIds })),
  grantSubscription: (d: { userId: string; planId: string; note: string | null }) =>
    request<{ ok: true; endsAt: string; paymentId: string }>("/admin/subscriptions", json("POST", d)),
  /** money: haqiqiy chekning puli ham bekor qilinsinmi. Qoʻlda yozilgan pul doim birga bekor boʻladi */
  cancelSubscription: (id: string, money = false) => request<{ ok: true; money: boolean }>(`/admin/subscriptions/${id}/cancel`, json("POST", { money })),
  saveHwAnnotations: (id: string, a: EssayAnnotations) =>
    request<{ ok: true; counts: Record<string, number> }>(`/admin/hw-essays/${id}/annotations`, json("PUT", a)),
  saveMockMarks: (attemptId: string, questionId: string, marks: TextMark[]) =>
    request(`/admin/essays/${attemptId}/${questionId}/annotations`, json("PUT", marks)),
  /** Ovozli izoh: xom audio (Content-Type — yozuv formati) */
  uploadHwVoice: (id: string, audio: Blob) =>
    request<VoiceView>(`/admin/hw-essays/${id}/voice`, { method: "POST", body: audio, headers: { "Content-Type": audio.type || "audio/webm" } }),
  uploadMockVoice: (attemptId: string, questionId: string, audio: Blob) =>
    request<VoiceView>(`/admin/essays/${attemptId}/${questionId}/voice`, {
      method: "POST",
      body: audio,
      headers: { "Content-Type": audio.type || "audio/webm" },
    }),
  voiceBlob: async (id: string) => {
    const res = await fetch(`/api/voice/${id}`, { headers: { Authorization: `Bearer ${loadSession()?.token}` } });
    if (!res.ok) throw new ApiError(res.status, "Ovozni yuklab boʻlmadi");
    return URL.createObjectURL(await res.blob());
  },
  hwEssays: (status: "pending" | "reviewed") => request<AdminHwEssay[]>(`/admin/hw-essays?status=${status}`),
  reviewHwEssay: (id: string, d: TeacherEssayReviewInput) => request<{ totalScore: number }>(`/admin/hw-essays/${id}/review`, json("POST", d)),
  /** Varaq rasmi (avtorizatsiya bilan blob) */
  essayPage: async (id: string, n: number) => {
    const res = await fetch(`/api/essays/${id}/pages/${n}`, { headers: { Authorization: `Bearer ${loadSession()?.token}` } });
    if (!res.ok) throw new ApiError(res.status, "Rasmni yuklab boʻlmadi");
    return URL.createObjectURL(await res.blob());
  },
  essayStats: (days: EssayStatsPeriod) => request<AdminEssayStats>(`/admin/essay-log/stats?days=${days}`),
  essayLog: (days: EssayStatsPeriod, mode: "AI" | "TEACHER" | "", q: string, studentId = "") =>
    request<AdminEssayLogRow[]>(`/admin/essay-log?days=${days}&mode=${mode}&q=${encodeURIComponent(q)}&student=${encodeURIComponent(studentId)}`),
  essayDetail: (id: string) => request<AdminHwEssay>(`/admin/essay-log/${id}`),
  essaySettings: () => request<{ priceUzs: number | null }>("/admin/essay-settings"),
  saveEssaySettings: (priceUzs: number | null) => request("/admin/essay-settings", json("PUT", { priceUzs })),
  plans: () => request<AdminPlan[]>("/admin/plans"),
  createPlan: (d: PlanInput) => request("/admin/plans", json("POST", d)),
  updatePlan: (id: string, d: Partial<PlanInput>) => request(`/admin/plans/${id}`, json("PATCH", d)),
  billingSettings: () => request<{ card: BillingCard | null }>("/admin/billing-settings"),
  saveBillingSettings: (d: BillingSettingsInput) => request<BillingCard>("/admin/billing-settings", json("PUT", d)),

  consumeLink: (token: string) => request<AuthResponse>("/auth/admin-link", json("POST", { token })),

  courses: () => request<AdminCourse[]>("/admin/courses"),
  createCourse: (d: CourseInput) => request<AdminCourse>("/admin/courses", json("POST", d)),
  updateCourse: (id: string, d: Partial<CourseInput>) => request<AdminCourse>(`/admin/courses/${id}`, json("PATCH", d)),
  deleteCourse: (id: string) => request(`/admin/courses/${id}`, json("DELETE")),

  createTopic: (courseId: string, title: string) => request(`/admin/courses/${courseId}/topics`, json("POST", { title })),
  updateTopic: (id: string, title: string) => request(`/admin/topics/${id}`, json("PATCH", { title })),
  deleteTopic: (id: string) => request(`/admin/topics/${id}`, json("DELETE")),

  lesson: (id: string) => request<AdminLesson>(`/admin/lessons/${id}`),
  createLesson: (topicId: string, d: LessonInput) => request<AdminLesson>(`/admin/topics/${topicId}/lessons`, json("POST", d)),
  updateLesson: (id: string, d: Partial<LessonInput>) => request<AdminLesson>(`/admin/lessons/${id}`, json("PATCH", d)),
  deleteLesson: (id: string) => request(`/admin/lessons/${id}`, json("DELETE")),
  reorder: (kind: "course" | "topic" | "lesson", ids: string[]) => request("/admin/reorder", json("POST", { kind, ids })),

  questions: (p: { topicId?: string; search?: string; page?: number }) => {
    const q = new URLSearchParams(
      Object.entries(p)
        .filter(([, v]) => v !== undefined && v !== "")
        .map(([k, v]) => [k, String(v)]),
    );
    return request<Paged<AdminQuestion>>(`/admin/questions?${q}`);
  },
  createQuestion: (d: QuestionInput) => request<AdminQuestion>("/admin/questions", json("POST", d)),
  updateQuestion: (id: string, d: QuestionInput) => request<AdminQuestion>(`/admin/questions/${id}`, json("PATCH", d)),
  deleteQuestion: (id: string) => request(`/admin/questions/${id}`, json("DELETE")),

  tests: () => request<AdminTestRow[]>("/admin/tests"),
  test: (id: string) => request<AdminTestDetail>(`/admin/tests/${id}`),
  createTest: (d: TestInput) => request<AdminTestDetail>("/admin/tests", json("POST", d)),
  updateTest: (id: string, d: TestInput) => request<AdminTestDetail>(`/admin/tests/${id}`, json("PATCH", d)),
  deleteTest: (id: string) => request(`/admin/tests/${id}`, json("DELETE")),

  createVideo: (filename: string, size: number) => request<AdminVideo & { chunkSize: number }>("/admin/videos", json("POST", { filename, size })),
  video: (id: string) => request<AdminVideo>(`/admin/videos/${id}`),
  uploadChunk: (id: string, offset: number, chunk: Blob, signal?: AbortSignal) =>
    request<AdminVideo>(`/admin/videos/${id}/chunk?offset=${offset}`, {
      method: "PUT",
      body: chunk,
      headers: { "Content-Type": "application/octet-stream" },
      signal,
    }),
  retryVideo: (id: string) => request<AdminVideo>(`/admin/videos/${id}/retry`, json("POST")),
  deleteVideo: (id: string) => request(`/admin/videos/${id}`, json("DELETE")),

  groups: () => request<AdminGroup[]>("/admin/groups"),
  newcomers: (view: InboxView = "active") => request<NewcomersResult>(`/admin/students/new?view=${view}`),
  reviewBulk: (d: StudentReviewBulkInput) => request<{ done: number; skipped: number }>("/admin/students/review-bulk", json("POST", d)),
  duplicates: () => request<DuplicateRow[]>("/admin/students/duplicates"),
  trash: () => request<TrashRow[]>("/admin/trash"),
  restoreTrash: (id: string) => request<{ ok: true; kind: string; entityId: string }>(`/admin/trash/${id}/restore`, json("POST")),
  purgeTrash: (id: string) => request(`/admin/trash/${id}`, json("DELETE")),
  linkStudent: (id: string, placeholderStudentId: string) =>
    request<{ ok: true; name: string }>(`/admin/students/${id}/link`, json("POST", { placeholderStudentId })),
  mergeStudent: (id: string, dropStudentId: string) => request<{ ok: true; name: string }>(`/admin/students/${id}/merge`, json("POST", { dropStudentId })),
  acceptStudent: (id: string, groupId: string | null) => request(`/admin/students/${id}/accept`, json("POST", { groupId })),
  createGroup: (d: GroupInput) => request<AdminGroup>("/admin/groups", json("POST", d)),
  updateGroup: (id: string, d: Partial<GroupInput>) => request<AdminGroup>(`/admin/groups/${id}`, json("PATCH", d)),
  deleteGroup: (id: string) => request(`/admin/groups/${id}`, json("DELETE")),
  groupStudents: (id: string) => request<AdminStudent[]>(`/admin/groups/${id}/students`),
  addToGroup: (id: string, studentIds: string[]) => request(`/admin/groups/${id}/students`, json("POST", { studentIds })),
  removeFromGroup: (id: string, studentId: string) => request(`/admin/groups/${id}/students/${studentId}`, json("DELETE")),
  searchStudents: (q: string) => request<AdminStudent[]>(`/admin/students?search=${encodeURIComponent(q)}`),
  attendanceDay: (groupId: string, date: string) => request<AttendanceDay>(`/admin/groups/${groupId}/attendance?date=${date}`),
  saveAttendance: (groupId: string, d: AttendanceSaveInput) =>
    request<{ saved: number; changed: number }>(`/admin/groups/${groupId}/attendance`, json("PUT", d)),
  notifyAttendance: (groupId: string, date: string) => request<AttendanceNotifyResult>(`/admin/groups/${groupId}/attendance/notify`, json("POST", { date })),
  attendanceMonth: (groupId: string, month: string) => request<AttendanceMonth>(`/admin/groups/${groupId}/attendance/month?month=${month}`),

  parentLinks: (status: "PENDING" | "APPROVED" | "REJECTED") => request<AdminParentLink[]>(`/admin/parent-links?status=${status}`),
  approveParent: (id: string) => request(`/admin/parent-links/${id}/approve`, json("POST")),
  rejectParent: (id: string, reason: string) => request(`/admin/parent-links/${id}/reject`, json("POST", { reason })),

  dashboard: () => request<AdminDashboard>("/admin/dashboard"),
  /** query — tanlangan davr: `usePeriod().query` */
  stats: (query: string) => request<TeacherStats>(`/admin/stats?${query}`),
  paymentInsights: (query: string) => request<PaymentInsights>(`/admin/stats/payments?${query}`),
  advisor: () => request<PlatformAdvice>("/admin/advisor"),
  studentAdvisor: (id: string) => request<StudentAdvice>(`/admin/students/${id}/advisor`),
  studentSummary: (id: string) => request<StudentSummaryView>(`/admin/students/${id}/summary`),
  askStudentSummary: (id: string) => request<StudentSummaryReply>(`/admin/students/${id}/summary`, json("POST")),
  paymentAi: (query: string) => request<{ text: string; generatedAt: string }>(`/admin/stats/payments/ai?${query}`, json("POST")),
  addFollowUp: (d: { studentId: string; month: string; kind: "CALL" | "MESSAGE" | "PROMISE" | "REASON"; note?: string | null; promisedAt?: string | null }) =>
    request<{ id: string }>("/admin/payment-followups", json("POST", d)),
  followUps: (studentId: string) => request<FollowUps>(`/admin/payment-followups/${studentId}`),
  removeFollowUp: (id: string) => request(`/admin/payment-followups/${id}`, json("DELETE")),
  passages: () => request<AdminPassage[]>("/admin/passages"),
  createPassage: (d: PassageInput) => request<AdminPassage>("/admin/passages", json("POST", d)),
  updatePassage: (id: string, d: Partial<PassageInput>) => request(`/admin/passages/${id}`, json("PATCH", d)),
  deletePassage: (id: string) => request(`/admin/passages/${id}`, json("DELETE")),
  essays: (status: "pending" | "reviewed") => request<AdminEssay[]>(`/admin/essays?status=${status}`),
  reviewEssay: (
    attemptId: string,
    questionId: string,
    d: { points?: number; special?: string | null; criteria?: { key: string; score: number }[]; comment: string | null },
  ) => request<{ points: number; score: number }>(`/admin/essays/${attemptId}/${questionId}`, json("POST", d)),
  staff: () => request<StaffList>("/admin/staff"),
  me: () => request<Me>("/me"),
  addStaff: (d: StaffAddInput) => request<{ status: "added" | "invited" }>("/admin/staff", json("POST", d)),
  setStaffPermissions: (id: string, permissions: Permission[]) => request(`/admin/staff/${id}/permissions`, json("PATCH", { permissions })),
  setInvitePermissions: (username: string, permissions: Permission[]) =>
    request(`/admin/invites/${encodeURIComponent(username)}/permissions`, json("PATCH", { permissions })),
  removeStaff: (id: string) => request(`/admin/staff/${id}`, json("DELETE")),
  removeInvite: (username: string) => request(`/admin/invites/${encodeURIComponent(username)}`, json("DELETE")),
};

export const errMsg = (e: unknown) => (e instanceof Error ? e.message : "Xatolik");
