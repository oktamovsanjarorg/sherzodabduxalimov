import { useQuery } from "@tanstack/react-query";
import { lazy, Suspense, useState } from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import { AppLayout } from "./components/AppLayout";
import { PARENT_TABS } from "./components/BottomNav";
import { LogoLoader } from "./components/LogoLoader";
import { keepAdminLink, StaffRedirect } from "./components/StaffRedirect";
import { StaffViewBar } from "./components/StaffViewBar";
import { STAFF_ROLES } from "@onatili/shared";
import { api, ApiError } from "./lib/api";
import { rememberStaff, useStaffView } from "./lib/staffView";
import { getInitData, setOpeningAdmin } from "./lib/telegram";
import { HomePage } from "./pages/HomePage";
import { LessonsPage } from "./pages/LessonsPage";
import { ProfilePage } from "./pages/ProfilePage";
import { ViewAsBar } from "./components/ViewAsBar";
import { getViewAs } from "./lib/viewAs";
import { useAuth } from "./store/auth";

/**
 * Sahifani alohida bo'lak (chunk) sifatida yuklaydi. Yangi versiya chiqqanda eski bo'lak fayllari
 * serverdan o'chadi: ochiq turgan eski ilova ularni topolmasa, bir marta sahifani yangilaymiz.
 */
function page<M extends Record<string, unknown>>(load: () => Promise<M>, name: keyof M) {
  return lazy(() =>
    load().then(
      (m) => {
        sessionStorage.removeItem("chunk-reload");
        return { default: m[name] as React.ComponentType };
      },
      (e: unknown) => {
        if (!sessionStorage.getItem("chunk-reload")) {
          sessionStorage.setItem("chunk-reload", "1");
          location.reload();
          return new Promise<never>(() => {});
        }
        throw e;
      },
    ),
  );
}

// Asosiy tablar darhol yuklanadi; qolgan sahifalar (video pleyer, test, esse) ochilganda
const AttemptPage = page(() => import("./pages/AttemptPage"), "AttemptPage");
const EssayPage = page(() => import("./pages/EssayPage"), "EssayPage");
const EssaysPage = page(() => import("./pages/EssaysPage"), "EssaysPage");
const NewEssayPage = page(() => import("./pages/EssaysPage"), "NewEssayPage");
const LessonPage = page(() => import("./pages/LessonPage"), "LessonPage");
const MocksPage = page(() => import("./pages/MocksPage"), "MocksPage");
const ParentHomePage = page(() => import("./pages/ParentHomePage"), "ParentHomePage");
const ParentProfilePage = page(() => import("./pages/ParentProfilePage"), "ParentProfilePage");
const ChatPage = page(() => import("./pages/ChatPage"), "ChatPage");
const ParentPhonePage = lazy(() => import("./pages/ParentPhonePage").then((m) => ({ default: m.ParentPhonePage })));
const ParentsPage = page(() => import("./pages/ParentsPage"), "ParentsPage");
const MyAttendancePage = page(() => import("./pages/MyAttendancePage"), "MyAttendancePage");
const StudentNamePage = lazy(() => import("./pages/StudentNamePage").then((m) => ({ default: m.StudentNamePage })));
const SettingsPage = page(() => import("./pages/SettingsPage"), "SettingsPage");
const StatsPage = page(() => import("./pages/StatsPage"), "StatsPage");
const ExternalResultPage = page(() => import("./pages/ExternalResultPage"), "ExternalResultPage");
const SubscribePage = page(() => import("./pages/SubscribePage"), "SubscribePage");
const TopicTestsPage = page(() => import("./pages/TopicTestsPage"), "TopicTestsPage");

/** Ko'rish rejimida tasma doim ustida, ostida esa o'quvchi/ota-onaning o'zi ko'radigan ilova */
export function App() {
  const viewAs = getViewAs();
  const name = useAuth((s) => s.user?.firstName ?? null);
  if (!viewAs) return <AppInner />;
  return (
    <>
      <ViewAsBar name={name} />
      <AppInner />
    </>
  );
}

function AppInner() {
  const viewAs = getViewAs();
  const initData = getInitData();
  const setSession = useAuth((s) => s.setSession);
  const user = useAuth((s) => s.user);
  const blocked = useAuth((s) => s.blocked);
  const staffView = useStaffView((s) => s.view);
  const [phoneSkipped, setPhoneSkipped] = useState(false);

  const session = useQuery({
    queryKey: ["session"],
    enabled: Boolean(initData) || Boolean(viewAs),
    staleTime: Infinity,
    queryFn: async () => {
      if (viewAs) {
        // Ko'rish rejimi: kirish yo'q, token tayyor. Ilova o'sha foydalanuvchi sifatida oddiy ishlaydi
        useAuth.setState({ token: viewAs });
        const me = await api.me();
        setSession(viewAs, me);
        return me;
      }
      const res = await api.loginTelegram(initData!, staffView === "admin");
      keepAdminLink(res.adminUrl);
      if (res.adminUrl) rememberStaff(res.adminUrl);
      else if (!STAFF_ROLES.includes(res.user.role)) {
        rememberStaff(null);
        setOpeningAdmin(false);
      }
      setSession(res.token, res.user);
      return res.user;
    },
  });

  if (!initData && !viewAs) return <FullScreen title="Ilovani Telegram ichida oching" text="Bot orqali «Ilovani ochish» tugmasini bosing." />;
  if (session.isPending) return <Splash />;
  if (blocked || (session.error instanceof ApiError && session.error.code === "BLOCKED"))
    return (
      <FullScreen
        title="Hisobingiz bloklangan"
        text={`${(blocked ?? session.error?.message ?? "").replace(/^Hisob bloklangan:?\s*/, "") || "Ustoz hisobingizni vaqtincha yopgan."} Savol bo'lsa, ustoz yoki yordamchiga murojaat qiling.`}
      />
    );
  if (session.isError)
    return <FullScreen title="Kirishda xatolik" text={session.error.message} onRetry={() => void session.refetch()} busy={session.isFetching} />;
  // Ustoz va yordamchi: odatda to'g'ridan-to'g'ri admin panel; o'quvchi yoki ota-ona ko'rinishini o'zi tanlashi mumkin
  if (user && STAFF_ROLES.includes(user.role)) {
    if (staffView === "admin") return <StaffRedirect />;
    return (
      <>
        <StaffViewBar />
        {staffView === "parent" ? <ParentRoutes /> : <StudentRoutes />}
      </>
    );
  }
  // Ota-ona havolasi orqali kelgan: raqam ilovaning o'zida so'raladi
  if (user?.pendingParentInvite && !phoneSkipped && !viewAs)
    return (
      <Suspense fallback={<Splash />}>
        <ParentPhonePage onSkip={() => setPhoneSkipped(true)} />
      </Suspense>
    );
  if (user?.role === "PARENT") return <ParentRoutes />;
  if (user?.needsName && !viewAs)
    return (
      <Suspense fallback={<Splash />}>
        <StudentNamePage />
      </Suspense>
    );

  return <StudentRoutes />;
}

function ParentRoutes() {
  return (
    <Suspense fallback={<Splash />}>
      <Routes>
        <Route element={<AppLayout tabs={PARENT_TABS} />}>
          <Route index element={<ParentHomePage />} />
          <Route path="profile" element={<ParentProfilePage />} />
        </Route>
        <Route path="chat" element={<ChatPage />} />
        <Route path="external/:id" element={<ExternalResultPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Suspense>
  );
}

function StudentRoutes() {
  return (
    <Suspense fallback={<Splash />}>
      <Routes>
        <Route element={<AppLayout />}>
          <Route index element={<HomePage />} />
          <Route path="lessons" element={<LessonsPage />} />
          <Route path="profile" element={<ProfilePage />} />
        </Route>
        {/* Pastki navigatsiyasiz ichki sahifalar */}
        <Route path="lesson/:id" element={<LessonPage />} />
        <Route path="attempt/:id" element={<AttemptPage />} />
        <Route path="mocks" element={<MocksPage />} />
        <Route path="tests" element={<TopicTestsPage />} />
        <Route path="essays" element={<EssaysPage />} />
        <Route path="essays/new" element={<NewEssayPage />} />
        <Route path="essays/:id" element={<EssayPage />} />
        <Route path="subscribe" element={<SubscribePage />} />
        <Route path="parents" element={<ParentsPage />} />
        <Route path="stats" element={<StatsPage />} />
        <Route path="external/:id" element={<ExternalResultPage />} />
        <Route path="my-attendance" element={<MyAttendancePage />} />
        <Route path="settings" element={<SettingsPage />} />
        <Route path="chat" element={<ChatPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Suspense>
  );
}

function Splash() {
  return <LogoLoader screen />;
}

function FullScreen({ title, text, onRetry, busy }: { title: string; text: string; onRetry?: () => void; busy?: boolean }) {
  return (
    <div className="flex h-full flex-col items-center justify-center gap-2 p-8 text-center">
      <h1 className="text-lg font-bold">{title}</h1>
      <p className="text-sm text-hint">{text}</p>
      {onRetry && (
        <button className="btn-primary mt-3 w-auto px-6" disabled={busy} onClick={onRetry}>
          {busy ? "Ulanmoqda…" : "Qayta urinish"}
        </button>
      )}
    </div>
  );
}
