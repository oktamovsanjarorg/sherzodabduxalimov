import { Row, type RowProps } from "@onatili/ui";
import { useHref, useNavigate } from "react-router-dom";

/** Roʻyxat qatori (packages/ui Row) panel ichidagi havola sifatida: sahifa qayta yuklanmaydi, yangi oynada ochish ham ishlaydi */
export function LinkRow({ to, ...row }: Omit<RowProps, "href" | "onClick" | "chevron"> & { to: string }) {
  const navigate = useNavigate();
  return (
    <Row
      {...row}
      chevron
      href={useHref(to)}
      onClick={(e) => {
        if (e.metaKey || e.ctrlKey || e.shiftKey) return;
        e.preventDefault();
        navigate(to);
      }}
    />
  );
}
