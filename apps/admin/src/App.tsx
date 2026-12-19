import { Navigate, Route, Routes } from "react-router-dom";
import { Layout } from "./components/Layout";
import type { Permission } from "@onatili/shared";
import { page } from "./lib/lazy-page";
import { can, isOwner, loadSession } from "./lib/session";
import { DashboardPage } from "./pages/DashboardPage";
import { LoginPage } from "./pages/LoginPage";

// Bosh sahifa va kirish darhol yuklanadi, qolgan bo'limlar ochilganda (bo'sh vaqtda oldindan: lib/lazy-page.ts)
const AdvisorPage = page(() => import("./pages/AdvisorPage"), "AdvisorPage");
const AttendancePage = page(() => import("./pages/AttendancePage"), "AttendancePage");
const ContentPage = page(() => import("./pages/ContentPage"), "ContentPage");
const StatsPage = page(() => import("./pages/StatsPage"), "StatsPage");
const TrashPage = page(() => import("./pages/TrashPage"), "TrashPage");
const EssaysPage = page(() => import("./pages/EssaysPage"), "EssaysPage");
const ParentsPage = page(() => import("./pages/ParentsPage"), "ParentsPage");
const MessagesPage = page(() => import("./pages/MessagesPage"), "MessagesPage");
const LessonEditorPage = page(() => import("./pages/LessonEditorPage"), "LessonEditorPage");
const QuestionsPage = page(() => import("./pages/QuestionsPage"), "QuestionsPage");
const BillingSettingsPage = page(() => import("./pages/BillingSettingsPage"), "BillingSettingsPage");
const PaymentsPage = page(() => import("./pages/PaymentsPage"), "PaymentsPage");
const ViewAsPage = page(() => import("./pages/ViewAsPage"), "ViewAsPage");
const StaffPage = page(() => import("./pages/StaffPage"), "StaffPage");
const BackupsPage = page(() => import("./pages/BackupsPage"), "BackupsPage");
const FinancePage = page(() => import("./pages/FinancePage"), "FinancePage");
const ExternalTestPage = page(() => import("./pages/ExternalTestsPage"), "ExternalTestPage");
const ExternalTestsPage = page(() => import("./pages/ExternalTestsPage"), "ExternalTestsPage");
const StudentDetailPage = page(() => import("./pages/StudentDetailPage"), "StudentDetailPage");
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
        {/* «Ko'proq» endi ☰ menyuda */}
        <Route path="more" element={<Navigate to="/" replace />} />
        <Route path="stats" element={gated("STATS", <StatsPage />)} />
        <Route path="advisor" element={gated("STATS", <AdvisorPage />)} />
        <Route path="content" element={gated("CONTENT", <ContentPage />)} />
        <Route path="lessons/:id" element={gated("CONTENT", <LessonEditorPage />)} />
        <Route path="questions" element={gated("CONTENT", <QuestionsPage />)} />
        <Route path="tests" element={gated("CONTENT", <TestsPage />)} />
        <Route path="tests/:id" element={gated("CONTENT", <TestEditorPage />)} />
        <Route path="essays" element={gated("ESSAYS", <EssaysPage />)} />
        <Route path="external" element={gated("EXTERNAL", <ExternalTestsPage />)} />
        <Route path="external/:id" element={gated("EXTERNAL", <ExternalTestPage />)} />
        <Route path="students" element={gated("STUDENTS", <StudentsPage />)} />
        <Route path="students/:id" element={gated("STUDENTS", <StudentDetailPage />)} />
        <Route path="attendance" element={gated("GROUPS", <AttendancePage />)} />
        <Route path="parents" element={gated("PARENTS", <ParentsPage />)} />
        <Route path="messages" element={gated("PARENTS", <MessagesPage />)} />
        <Route path="messages/:userId" element={gated("PARENTS", <MessagesPage />)} />
        <Route path="payments" element={gated("PAYMENTS", <PaymentsPage />)} />
        <Route path="billing" element={gated("BILLING", <BillingSettingsPage />)} />
        <Route path="announcements" element={gated("ANNOUNCE", <AnnouncementsPage />)} />
        <Route path="announcements/new" element={gated("ANNOUNCE", <AnnounceComposerPage />)} />
        <Route path="announcements/:id/edit" element={gated("ANNOUNCE", <AnnounceComposerPage />)} />
        <Route path="announcements/:id" element={gated("ANNOUNCE", <AnnounceDetailPage />)} />
        <Route
          path="view-as"
          element={
            <Gate owner>
              <ViewAsPage />
            </Gate>
          }
        />
        <Route path="trash" element={gated("TRASH", <TrashPage />)} />
        <Route
          path="staff"
          element={
            <Gate owner>
              <StaffPage />
            </Gate>
          }
        />
        <Route
          path="finance"
          element={
            <Gate owner>
              <FinancePage />
            </Gate>
          }
        />
        <Route
          path="backups"
          element={
            <Gate owner>
              <BackupsPage />
            </Gate>
          }
        />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
