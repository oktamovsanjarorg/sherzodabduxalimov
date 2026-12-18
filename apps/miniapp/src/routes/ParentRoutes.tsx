import { Suspense, type ReactNode } from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import { LegacyRedirect } from "../components/LegacyRedirect";
import { page } from "../lib/lazy-page";
import { P, PARENT_LEGACY } from "../lib/routes";
import { ChildHomePage } from "../pages/parent/ChildHomePage";
import { ParentShell } from "../pages/parent/ParentShell";

// «Farzandim» darhol yuklanadi; qolgan sahifalar ochilganda
const ParentProfilePage = page(() => import("../pages/ParentProfilePage"), "ParentProfilePage");
const ChildEssaysPage = page(() => import("../pages/parent/ChildEssaysPage"), "ChildEssaysPage");
const ChildTestsPage = page(() => import("../pages/parent/ChildTestsPage"), "ChildTestsPage");
const ChildAttendancePage = page(() => import("../pages/parent/ChildAttendancePage"), "ChildAttendancePage");
const ChildPaymentPage = page(() => import("../pages/parent/ChildPaymentPage"), "ChildPaymentPage");
const ChatPage = page(() => import("../pages/ChatPage"), "ChatPage");
const ExternalResultPage = page(() => import("../pages/ExternalResultPage"), "ExternalResultPage");

/** Ota-ona ilovasi: pastki menyuli tablar (Farzandim, Profil), ichki sahifalar va eski manzillardan yoʻnaltirish */
export function ParentRoutes({ fallback }: { fallback: ReactNode }) {
  return (
    <Suspense fallback={fallback}>
      <Routes>
        <Route element={<ParentShell />}>
          <Route index element={<ChildHomePage />} />
          <Route path={P.profile} element={<OldProfile />} />
        </Route>
        {/* Pastki menyusiz ichki sahifalar */}
        <Route path={P.essays} element={<ChildEssaysPage />} />
        <Route path={P.tests} element={<ChildTestsPage />} />
        <Route path={P.test(":id")} element={<ExternalResultPage />} />
        <Route path={P.attendance} element={<ChildAttendancePage />} />
        <Route path={P.payment} element={<ChildPaymentPage />} />
        <Route path={P.chat} element={<ChatPage />} />
        {PARENT_LEGACY.map(([from, to]) => (
          <Route key={from} path={from} element={<LegacyRedirect to={to} />} />
        ))}
        <Route path="*" element={<Navigate to={P.child} replace />} />
      </Routes>
    </Suspense>
  );
}

/** Eski koʻrinishdagi profil: chetdan joy karkasda emas, shu yerda. R-07b da yangilanadi */
function OldProfile() {
  return (
    <div className="px-4 pb-4 pt-4">
      <ParentProfilePage />
    </div>
  );
}
