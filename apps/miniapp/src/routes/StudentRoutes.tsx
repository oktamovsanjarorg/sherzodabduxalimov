import { Segment } from "@onatili/ui";
import { Suspense, type ReactNode } from "react";
import { Navigate, Outlet, Route, Routes, useLocation, useNavigate } from "react-router-dom";
import { LegacyRedirect } from "../components/LegacyRedirect";
import { StudentShell } from "../components/StudentShell";
import { page } from "../lib/lazy-page";
import { LEGACY, R } from "../lib/routes";
import { HomePage } from "../pages/HomePage";
import { ProfilePage } from "../pages/ProfilePage";

// Bugun va Profil darhol yuklanadi; qolgan sahifalar (video pleyer, test, esse) ochilganda
const AttemptPage = page(() => import("../pages/AttemptPage"), "AttemptPage");
const EssayPage = page(() => import("../pages/EssayPage"), "EssayPage");
const EssaysPage = page(() => import("../pages/EssaysPage"), "EssaysPage");
const NewEssayPage = page(() => import("../pages/EssaysPage"), "NewEssayPage");
const LessonPage = page(() => import("../pages/LessonPage"), "LessonPage");
const LessonsPage = page(() => import("../pages/LessonsPage"), "LessonsPage");
const MocksPage = page(() => import("../pages/MocksPage"), "MocksPage");
const ChatPage = page(() => import("../pages/ChatPage"), "ChatPage");
const ParentsPage = page(() => import("../pages/ParentsPage"), "ParentsPage");
const MyAttendancePage = page(() => import("../pages/MyAttendancePage"), "MyAttendancePage");
const SettingsPage = page(() => import("../pages/SettingsPage"), "SettingsPage");
const StatsPage = page(() => import("../pages/StatsPage"), "StatsPage");
const ExternalResultPage = page(() => import("../pages/ExternalResultPage"), "ExternalResultPage");
const SubscribePage = page(() => import("../pages/SubscribePage"), "SubscribePage");
const TopicTestsPage = page(() => import("../pages/TopicTestsPage"), "TopicTestsPage");

/** Oʻquvchi ilovasi: pastki menyuli tablar, ichki sahifalar va eski manzillardan yoʻnaltirish */
export function StudentRoutes({ fallback }: { fallback: ReactNode }) {
  return (
    <Suspense fallback={fallback}>
      <Routes>
        <Route element={<StudentShell />}>
          <Route index element={<OldTab />} />
          <Route path={R.essays} element={<EssaysPage />} />
          <Route element={<ResultsTab />}>
            <Route path={R.results} element={<StatsPage />} />
            <Route path={R.attendance} element={<MyAttendancePage />} />
          </Route>
          <Route path={R.lessons} element={<OldTab />} />
          <Route path={R.profile} element={<OldTab />} />
        </Route>
        {/* Pastki menyusiz ichki sahifalar */}
        <Route path={R.essayNew} element={<NewEssayPage />} />
        <Route path={R.essay(":id")} element={<EssayPage />} />
        <Route path={R.test(":id")} element={<ExternalResultPage />} />
        <Route path="lesson/:id" element={<LessonPage />} />
        <Route path="attempt/:id" element={<AttemptPage />} />
        <Route path="mocks" element={<MocksPage />} />
        <Route path="tests" element={<TopicTestsPage />} />
        <Route path="subscribe" element={<SubscribePage />} />
        <Route path="parents" element={<ParentsPage />} />
        <Route path="settings" element={<SettingsPage />} />
        <Route path="chat" element={<ChatPage />} />
        {LEGACY.map(([from, to]) => (
          <Route key={from} path={from} element={<LegacyRedirect to={to} />} />
        ))}
        <Route path="*" element={<Navigate to={R.today} replace />} />
      </Routes>
    </Suspense>
  );
}

/** Eski koʻrinishdagi tab sahifalari (bosh sahifa, Darslar, Profil): chetdan joy karkasda emas, shu yerda */
function OldTab() {
  const { pathname } = useLocation();
  return <div className="px-4 pb-4 pt-4">{pathname === R.lessons ? <LessonsPage /> : pathname === R.profile ? <ProfilePage /> : <HomePage />}</div>;
}

/** "Natijalar" tabi: Testlar va Davomat (FLOWS.md). Ichidagi sahifalar R-06 da yangilanadi */
function ResultsTab() {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  return (
    <>
      <div className="mx-auto page-w px-4 pt-3 font-ds">
        <Segment
          label="Natijalar boʻlimi"
          options={[
            { value: R.results, label: "Testlar" },
            { value: R.attendance, label: "Davomat" },
          ]}
          value={pathname === R.attendance ? R.attendance : R.results}
          onChange={(to) => navigate(to, { replace: true })}
        />
      </div>
      <Outlet />
    </>
  );
}
