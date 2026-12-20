import "@fontsource-variable/fraunces";
import "@fontsource-variable/manrope";
import "@onatili/ui/fonts.css";
import "./index.css";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import React, { lazy, Suspense } from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import { App } from "./App";
import { ErrorBoundary } from "./components/ErrorBoundary";
import { installClientErrorReporting } from "./lib/client-errors";
import { persistQueries } from "./lib/query-cache";
import { initTelegram } from "./lib/telegram";

initTelegram();
installClientErrorReporting();

// Dizayn tizimi ko'rgazmasi (packages/ui): kirishsiz ochiladi, alohida bo'lak, ilovaning birinchi yuklanishiga qo'shilmaydi
const KitPage = lazy(() => import("@onatili/ui/kit").then((m) => ({ default: m.KitPage })));
const isKit = /^\/_kit\/?$/.test(location.pathname);

const queryClient = new QueryClient({
  defaultOptions: { queries: { staleTime: 60_000, retry: 1, refetchOnWindowFocus: false } },
});

// Oxirgi ko'rilgan ma'lumot darhol, yangisi fonda (lib/query-cache.ts)
persistQueries(queryClient);

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        {isKit ? (
          <Suspense fallback={null}>
            <KitPage />
          </Suspense>
        ) : (
          <ErrorBoundary>
            <App />
          </ErrorBoundary>
        )}
      </BrowserRouter>
    </QueryClientProvider>
  </React.StrictMode>,
);
