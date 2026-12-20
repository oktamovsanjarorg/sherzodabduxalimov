import { TextLink } from "@onatili/ui";
import type { ReactNode } from "react";
import { useHref, useNavigate } from "react-router-dom";

/** Matn ichidagi havola (packages/ui TextLink), ilova ichida sahifani qayta yuklamasdan oʻtadi */
export function AppLink({ to, children }: { to: string; children: ReactNode }) {
  const navigate = useNavigate();
  return (
    <TextLink
      href={useHref(to)}
      onClick={(e) => {
        e.preventDefault();
        navigate(to);
      }}
    >
      {children}
    </TextLink>
  );
}
