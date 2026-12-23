import type { GreetingView } from "@onatili/shared";
import { useQuery } from "@tanstack/react-query";
import { json, request } from "./api";
import { isOwner } from "./session";

/** Bir martalik tabrik daftari: faqat ega soʻraydi, kimga ochilishini server hal qiladi (apps/api/src/greeting) */
export const useGreeting = () =>
  useQuery({ queryKey: ["greeting"], queryFn: () => request<GreetingView>("/admin/greeting"), enabled: isOwner(), staleTime: Infinity });

export const greetingSeen = () => request<{ ok: true }>("/admin/greeting/seen", json("POST", {}));
