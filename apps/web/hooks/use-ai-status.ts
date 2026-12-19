"use client";

import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";

/** Whether the shop assistant has an AI key set up on the server (never the key itself). */
export function useAiStatus() {
  return useQuery({
    queryKey: ["ai", "status"],
    queryFn: () => api.get<{ configured: boolean }>("/ai/status"),
    staleTime: 5 * 60_000,
  });
}
