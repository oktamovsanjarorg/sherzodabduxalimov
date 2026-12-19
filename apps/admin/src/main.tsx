import "@fontsource-variable/fraunces";
import "@fontsource-variable/inter";
// Natija rasmlari (result-image.ts) Manrope bilan chiziladi
import "@fontsource-variable/manrope";
import "./index.css";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import React from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import { App } from "./App";
import { ErrorBoundary } from "./components/ErrorBoundary";
import { installClientErrorReporting } from "./lib/client-errors";
import { ToastProvider } from "./lib/toast";
import { initTelegram, telegramReady } from "./lib/telegram";
import { initTheme } from "./lib/theme";

initTheme();
installClientErrorReporting();
// Telegram skripti fonda yuklanadi: kelgach panel ranglari va «Orqaga» ulanadi (initTheme ranglarni qayta yuboradi)
void telegramReady().then(() => {
  initTelegram();
  initTheme();
});

const qc = new QueryClient({ defaultOptions: { queries: { retry: 1, refetchOnWindowFocus: false, staleTime: 10_000 } } });

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <QueryClientProvider client={qc}>
      <ToastProvider>
        <BrowserRouter basename="/admin">
          <ErrorBoundary>
            <App />
          </ErrorBoundary>
        </BrowserRouter>
      </ToastProvider>
    </QueryClientProvider>
  </React.StrictMode>,
);
