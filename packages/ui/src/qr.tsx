import qrcode from "qrcode-generator";
import { useMemo } from "react";

/** Chetidagi bo'sh joy (katakda): standart talabi, kamera kodni shundan ajratadi */
const QUIET = 4;

/** Matnning QR kodi bitta SVG `path` ko'rinishida (viewBox: 0 0 size size). O'rtacha himoya (M): ekrandan ham, qog'ozdan ham o'qiladi */
export function qrPath(text: string): { size: number; path: string } {
  const qr = qrcode(0, "M");
  qr.addData(text, "Byte");
  qr.make();
  const n = qr.getModuleCount();
  let path = "";
  for (let r = 0; r < n; r++)
    for (let c = 0; c < n; c++) {
      if (!qr.isDark(r, c)) continue;
      const from = c;
      while (c + 1 < n && qr.isDark(r, c + 1)) c++;
      path += `M${from + QUIET} ${r + QUIET}h${c - from + 1}v1h${from - c - 1}z`;
    }
  return { size: n + QUIET * 2, path };
}

/** Havolaning QR kodi. Foni qorong'i mavzuda ham oq: ko'p kamera teskari (oq kodli) QR'ni o'qimaydi */
export function QrCode({ value, label, className }: { value: string; label: string; className?: string }) {
  const { size, path } = useMemo(() => qrPath(value), [value]);
  return (
    <svg role="img" aria-label={label} viewBox={`0 0 ${size} ${size}`} shapeRendering="crispEdges" className={className}>
      <rect width={size} height={size} fill="#fff" />
      <path d={path} fill="#12352a" />
    </svg>
  );
}
