import { Navigate, Route, Routes } from "react-router-dom";
import { ContentTabs } from "./components/ContentTabs";
import { LegacyRedirect } from "./components/LegacyRedirect";
import { Layout } from "./components/shell/Layout";
import type { Permission } from "@onatili/shared";
import { page } from "./lib/lazy-page";
import { LEGACY, R } from "./lib/routes";
import { can, isOwner, loadSession } from "./lib/session";
import { DashboardPage } from "./pages/DashboardPage";
import { LoginPage } from "./pages/LoginPage";

// Bosh sahifa va kirish darhol yuklanadi, qolgan bo'limlar ochilganda (bo'sh vaqtda oldindan: lib/lazy-page.ts)
const AdvisorPage = page(() => import("./pages/AdvisorPage"), "AdvisorPage");
const AttendancePage = page(() => import("./pages/AttendancePage"), "AttendancePage");
const ContentPage = page(() => import("./pages/ContentPage"), "ContentPage");
const StatsPage = page(() => import("./pages/StatsPage"), "StatsPage");
const TrashPage = page(() => import("./pages/TrashPage"), "TrashPage");
const GradingPage = page(() => import("./pages/grading/GradingPage"), "GradingPage");
const GradeScreen = page(() => import("./pages/grading/GradeScreen"), "GradeScreen");
const GradingTests = page(() => import("./pages/grading/Sections"), "GradingTests");
const GradingGroups = page(() => import("./pages/grading/Sections"), "GradingGroups");
const ParentsPage = page(() => import("./pages/ParentsPage"), "ParentsPage");
const MessagesPage = page(() => import("./pages/MessagesPage"), "MessagesPage");
const LessonEditorPage = page(() => import("./pages/LessonEditorPage"), "LessonEditorPage");
const QuestionsPage = page(() => import("./pages/QuestionsPage"), "QuestionsPage");
const MorePage = page(() => import("./pages/more/MorePage"), "MorePage");
const BillingSettingsPage = page(() => import("./pages/BillingSettingsPage"), "BillingSettingsPage");
const PaymentsPage = page(() => import("./pages/PaymentsPage"), "PaymentsPage");
const ViewAsPage = page(() => import("./pages/ViewAsPage"), "ViewAsPage");
const StaffPage = page(() => import("./pages/StaffPage"), "StaffPage");
const BackupsPage = page(() => import("./pages/BackupsPage"), "BackupsPage");
const FinancePage = page(() => import("./pages/FinancePage"), "FinancePage");
const ExternalTestPage = page(() => import("./pages/ExternalTestsPage"), "ExternalTestPage");
const ExternalTestsPage = page(() => import("./pages/ExternalTestsPage"), "ExternalTestsPage");
const StudentDetailPage = page(() => import("./pages/StudentDetailPage"), "StudentDetailPage");
const ReviewPage = page(() => import("./pages/ReviewPage"), "ReviewPage");
const StudentsPage = page(() => import("./pages/StudentsPage"), "StudentsPage");
const TestEditorPage = page(() => import("./pages/TestEditorPage"), "TestEditorPage");
const TestsPage = page(() => import("./pages/TestsPage"), "TestsPage");
const AnnouncementsPage = page(() => import("./pages/AnnouncementsPage"), "AnnouncementsPage");
const AnnounceComposerPage = page(() => import("./pages/AnnounceComposerPage"), "AnnounceComposerPage");
const AnnounceDetailPage = page(() => import("./pages/AnnounceDetailPage"), "AnnounceDetailPage");

function RequireAuth({ children }: { children: JSX.Element }) {
  return loadSession() ? children : <Navigate to="/login" replace />;
}

/** Bo'lim ruxsati: yo'q bo'lsa bosh sahifaga. owner: faqat egada (xodimlar, zaxira) */
function Gate({ children, perm, owner }: { children: JSX.Element; perm?: Permission; owner?: boolean }) {
  const ok = owner ? isOwner() : perm ? can(perm) : true;
  return ok ? children : <Navigate to="/" replace />;
}

const gated = (perm: Permission, el: JSX.Element) => <Gate perm={perm}>{el}</Gate>;
const owner = (el: JSX.Element) => <Gate owner>{el}</Gate>;

export function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route
        element={
          <RequireAuth>
            <Layout />
          </RequireAuth>
        }
      >
        <Route index element={<DashboardPage />} />
        <Route path={R.attendance} element={gated("GROUPS", <AttendancePage />)} />
        <Route path={R.grading} element={gated("ESSAYS", <GradingPage />)} />
        <Route path={R.gradePattern} element={gated("ESSAYS", <GradeScreen />)} />
        <Route path={R.gradingTests} element={gated("ESSAYS", <GradingTests />)} />
        <Route path={R.gradingGroups} element={gated("ESSAYS", <GradingGroups />)} />
        <Route path={R.payments} element={gated("PAYMENTS", <PaymentsPage />)} />
        <Route path={R.students} element={gated("STUDENTS", <StudentsPage />)} />
        <Route path={R.review} element={gated("STUDENTS", <ReviewPage />)} />
        <Route path={R.student(":id")} element={gated("STUDENTS", <StudentDetailPage />)} />
        <Route path={R.parents} element={gated("PARENTS", <ParentsPage />)} />
        <Route path={R.messages} element={gated("PARENTS", <MessagesPage />)} />
        <Route path={R.chat(":userId")} element={gated("PARENTS", <MessagesPage />)} />
        <Route path={R.tests} element={gated("EXTERNAL", <ExternalTestsPage />)} />
        <Route path={R.test(":id")} element={gated("EXTERNAL", <ExternalTestPage />)} />
        <Route path={R.stats} element={gated("STATS", <StatsPage />)} />
        <Route path={R.advisor} element={gated("STATS", <AdvisorPage />)} />
        <Route path={R.finance} element={owner(<FinancePage />)} />
        <Route path={R.announcements} element={gated("ANNOUNCE", <AnnouncementsPage />)} />
        <Route path={R.announcementNew} element={gated("ANNOUNCE", <AnnounceComposerPage />)} />
        <Route path={R.announcementEdit(":id")} element={gated("ANNOUNCE", <AnnounceComposerPage />)} />
        <Route path={R.announcement(":id")} element={gated("ANNOUNCE", <AnnounceDetailPage />)} />
        <Route element={gated("CONTENT", <ContentTabs />)}>
          <Route path={R.content} element={<ContentPage />} />
          <Route path={R.lesson(":id")} element={<LessonEditorPage />} />
          <Route path={R.contentTests} element={<TestsPage />} />
          <Route path={R.contentTest(":id")} element={<TestEditorPage />} />
          <Route path={R.questions} element={<QuestionsPage />} />
        </Route>
        <Route path={R.more} element={<MorePage />} />
        <Route path={R.staff} element={owner(<StaffPage />)} />
        <Route path={R.billing} element={gated("BILLING", <BillingSettingsPage />)} />
        <Route path={R.trash} element={gated("TRASH", <TrashPage />)} />
        <Route path={R.backups} element={owner(<BackupsPage />)} />
        <Route path={R.viewAs} element={owner(<ViewAsPage />)} />
        {/* Eski manzillar (xatchoʻp, ochiq qolgan eski panel): yangisiga, soʻrov qatori bilan */}
        {LEGACY.map(([from, to]) => (
          <Route key={from} path={from} element={<LegacyRedirect to={to} />} />
        ))}
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
