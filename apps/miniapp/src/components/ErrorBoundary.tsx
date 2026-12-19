import { Component, type ErrorInfo, type ReactNode } from "react";
import { reportClientError } from "../lib/client-errors";

/** Kutilmagan xatoda oq ekran o'rniga «Qayta ochish» tugmasi chiqadi, xato esa serverga yoziladi (Loki) */
export class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    reportClientError(error);
    console.error("[miniapp] xato:", error, info.componentStack);
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 p-6 text-center">
        <p className="text-lg font-bold">Nimadir xato ketdi</p>
        <p className="text-sm text-ink-3">Ilovani qayta oching. Takrorlansa, ustozga xabar bering.</p>
        <button type="button" className="btn-primary" onClick={() => window.location.reload()}>
          Qayta ochish
        </button>
      </div>
    );
  }
}
