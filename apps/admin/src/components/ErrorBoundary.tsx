import { Component, type ErrorInfo, type ReactNode } from "react";
import { reportClientError } from "../lib/client-errors";

/**
 * Sahifada kutilmagan xato bo'lsa butun panel bo'sh oq ekranga aylanmasin: xato matni va «Qayta yuklash» chiqadi.
 * resetKey o'zgarsa (boshqa sahifaga o'tilsa) qayta urinadi. fallback berilsa xato ekrani o'rniga shu chiqadi
 */
export class ErrorBoundary extends Component<{ children: ReactNode; resetKey?: string; fallback?: ReactNode }, { error: Error | null }> {
  state: { error: Error | null } = { error: null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    reportClientError(error);
    console.error("[admin] sahifa xatosi:", error, info.componentStack);
  }

  componentDidUpdate(prev: { resetKey?: string }) {
    if (this.state.error && prev.resetKey !== this.props.resetKey) this.setState({ error: null });
  }

  render() {
    const e = this.state.error;
    if (!e) return this.props.children;
    if (this.props.fallback !== undefined) return this.props.fallback;
    return (
      <div className="mx-auto max-w-lg p-6 text-center">
        <p className="text-lg font-bold">Sahifada xato yuz berdi</p>
        <p className="mt-2 text-sm text-ink-3">Qayta yuklab koʻring. Takrorlansa, quyidagi matnni rasmga olib yuboring.</p>
        <pre className="mt-4 max-h-48 overflow-auto whitespace-pre-wrap break-words rounded-xl bg-surface-2 p-3 text-left text-xs text-red-700">
          {`${e.name}: ${e.message}\n${navigator.userAgent}`}
        </pre>
        <button type="button" className="btn-primary mt-4" onClick={() => window.location.reload()}>
          Qayta yuklash
        </button>
      </div>
    );
  }
}
