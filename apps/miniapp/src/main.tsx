import "@fontsource-variable/fraunces";
import "@fontsource-variable/manrope";
import "./index.css";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import React from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import { App } from "./App";
import { persistQueries } from "./lib/query-cache";
import { initTelegram } from "./lib/telegram";

initTelegram();

const queryClient = new QueryClient({
  defaultOptions: { queries: { staleTime: 60_000, retry: 1, refetchOnWindowFocus: false } },
});

// Oxirgi ko'rilgan ma'lumot darhol, yangisi fonda (lib/query-cache.ts)
persistQueries(queryClient);

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <App />
      </BrowserRouter>
    </QueryClientProvider>
  </React.StrictMode>,
);
