import type { AdminToday } from "@onatili/shared";
import { useQuery } from "@tanstack/react-query";
import { request } from "./api";

/** Panel «Bugun»: kutayotgan ishlar soni va bugungi darslar. Menyudagi sonlar ham shu bitta soʻrovdan */
export const useAdminToday = () =>
  useQuery({ queryKey: ["admin-today"], queryFn: () => request<AdminToday>("/admin/today"), refetchInterval: 30_000 });
