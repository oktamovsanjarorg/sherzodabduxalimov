import { buildClientError, clientErrorKey, ErrorThrottle } from "@onatili/shared";

declare const __APP_VERSION__: string;

const throttle = new ErrorThrottle();

/** Brauzer xatosini serverga yuboradi (Loki'da ko'rinadi). Hech qachon o'zi xato bermaydi; daqiqasiga 5 ta, takrorlar bir marta. */
export function reportClientError(error: unknown) {
  try {
    const body = buildClientError("miniapp", error, location.pathname, __APP_VERSION__);
    if (!throttle.allow(clientErrorKey(body))) return;
    void fetch("/api/client-errors", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), keepalive: true }).catch(
      () => {},
    );
  } catch {
    /* xabar berishning o'zi ilovani buzmasin */
  }
}

/** Ushlanmagan xatolar va va'dalar (ErrorBoundary ushlamaydigan: hodisa ishlovchilari, so'rovlar) */
export function installClientErrorReporting() {
  window.addEventListener("error", (e) => reportClientError(e.error ?? e.message));
  window.addEventListener("unhandledrejection", (e) => reportClientError(e.reason));
}
