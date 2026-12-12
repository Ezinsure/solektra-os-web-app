import { QueryClient } from "@tanstack/react-query";

/** Shared client. Data is treated as fresh for 20 seconds, and the window-focus refetch is off. */
export const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: false, refetchOnWindowFocus: false, staleTime: 20_000 } },
});
