import { encode } from "uqr";

/** Kod atrofidagi boʻsh joy (modul): standart boʻyicha 4, kamerada tez topiladi */
const QUIET = 4;

/**
 * QR kod: telefonning oʻzida chiziladi, matn hech qayerga yuborilmaydi.
 * Tungi rejimda ham oq fonda qora: teskari rangli kodni baʼzi kameralar oʻqimaydi.
 */
export function QrCode({ text, label, className }: { text: string; label: string; className?: string }) {
  const { data, size } = encode(text, { ecc: "M", border: QUIET });
  const path = data.flatMap((row, y) => row.map((on, x) => (on ? `M${x} ${y}h1v1h-1z` : ""))).join("");
  return (
    <svg viewBox={`0 0 ${size} ${size}`} role="img" aria-label={label} shapeRendering="crispEdges" className={className}>
      <rect width={size} height={size} rx="2" fill="#ffffff" />
      <path d={path} fill="#1b2620" />
    </svg>
  );
}
