import { useQuery } from "@tanstack/react-query";
import { lazy, Suspense, useState } from "react";
import { Button, EmptyState } from "@onatili/ui";
import { LogoLoader } from "@onatili/ui/loader";
import { keepAdminLink, StaffRedirect } from "./components/StaffRedirect";
import { StaffViewBar } from "./components/StaffViewBar";
import { STAFF_ROLES } from "@onatili/shared";
import { api, ApiError } from "./lib/api";
import { rememberStaff, useStaffView } from "./lib/staffView";
import { getInitData, setOpeningAdmin } from "./lib/telegram";
import { ParentRoutes } from "./routes/ParentRoutes";
import { StudentRoutes } from "./routes/StudentRoutes";
import { ViewAsBar } from "./components/ViewAsBar";
import { getViewAs } from "./lib/viewAs";
import { useAuth } from "./store/auth";

const ParentPhonePage = lazy(() => import("./pages/ParentPhonePage").then((m) => ({ default: m.ParentPhonePage })));
const ClaimCheckPage = lazy(() => import("./pages/ClaimCheckPage").then((m) => ({ default: m.ClaimCheckPage })));
const StudentNamePage = lazy(() => import("./pages/StudentNamePage").then((m) => ({ default: m.StudentNamePage })));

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
        text={`${(blocked ?? session.error?.message ?? "").replace(/^Hisob bloklangan:?\s*/, "") || "Ustoz hisobingizni vaqtincha yopgan."} Savol boʻlsa, ustoz yoki yordamchiga murojaat qiling.`}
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
        {staffView === "parent" ? <ParentRoutes fallback={<Splash />} /> : <StudentRoutes fallback={<Splash />} />}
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
  if (user?.role === "PARENT") return <ParentRoutes fallback={<Splash />} />;
  // Raqami ustoz roʻyxatidagi oʻquvchiga mos kelgan: natijalar ochilishidan oldin "Bu sizmisiz?"
  if (user?.claimCheck && !viewAs)
    return (
      <Suspense fallback={<Splash />}>
        <ClaimCheckPage />
      </Suspense>
    );
  if (user?.needsName && !viewAs)
    return (
      <Suspense fallback={<Splash />}>
        <StudentNamePage />
      </Suspense>
    );

  return <StudentRoutes fallback={<Splash />} />;
}

function Splash() {
  return <LogoLoader screen />;
}

/** Ilova ochilmaydigan holatlar: Telegram'dan tashqarida, bloklangan, kirish xatosi. Nima boʻlgani va nima qilish mumkinligi */
function FullScreen({ title, text, onRetry, busy }: { title: string; text: string; onRetry?: () => void; busy?: boolean }) {
  return (
    <div className="flex h-full flex-col bg-ds-ground font-ds text-ds-base text-ds-ink" data-testid="entry-stop">
      <EmptyState
        title={title}
        text={text}
        action={
          onRetry && (
            <Button disabled={busy} onClick={onRetry}>
              {busy ? "Ulanmoqda…" : "Qayta urinish"}
            </Button>
          )
        }
      />
    </div>
  );
}
