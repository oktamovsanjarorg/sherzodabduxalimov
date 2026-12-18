import { generatePath, Navigate, useLocation, useParams } from "react-router-dom";

/** Eski manzildan yangisiga: parametrlar (`:id`), soʻrov qatori va `#` qismi saqlanadi; tarixda eski manzil qolmaydi */
export function LegacyRedirect({ to }: { to: string }) {
  const params = useParams();
  const { search, hash } = useLocation();
  return <Navigate replace to={{ pathname: generatePath(to, params), search, hash }} />;
}
