import { useQuery } from "@tanstack/react-query";
import { useEffect } from "react";
import { useAuth } from "../store/auth";
import { api } from "./api";

/** Ustoz tasdigʻi yoki rad etishi ilova ochiq turganda ham koʻrinsin: har 30 soniyada /me */
export function useMeSync() {
  const token = useAuth((s) => s.token);
  const setSession = useAuth((s) => s.setSession);
  const me = useQuery({ queryKey: ["me"], queryFn: api.me, staleTime: 0, refetchOnMount: "always", refetchInterval: 30_000 });
  useEffect(() => {
    if (me.data && token) setSession(token, me.data);
  }, [me.data, token, setSession]);
}
