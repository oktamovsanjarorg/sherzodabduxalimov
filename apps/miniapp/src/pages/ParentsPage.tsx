import { useNavigate } from "react-router-dom";
import { FullPage } from "../components/FullPage";
import { useBackButton } from "../lib/hooks";
import { R } from "../lib/routes";
import { ParentGatePage } from "./ParentGatePage";

/** Profil → Ota-onam: holatni ko'rish va ikkinchi ota-onani ulash */
export function ParentsPage() {
  const navigate = useNavigate();
  useBackButton(() => navigate(R.profile));
  return (
    <FullPage>
      <h1 className="mb-4 px-1 text-xl font-extrabold">Ota-onam</h1>
      <ParentGatePage />
    </FullPage>
  );
}
