import { fmtScore } from "@onatili/ui";

/** Sertifikat berilishi boshlanadigan umumiy ball (Milliy sertifikat: 75 dan 46) */
export const CERT_LINE = 46;
const W = 326;
const H = 92;

/**
 * Umumiy ball oʻsishi: eskisidan yangisiga, har nuqta ustida ball. Oltin uzuq chiziq — sertifikat chegarasi.
 * Ikkitadan kam nuqtada chizilmaydi (oʻsish koʻrinmaydi).
 */
export function ScoreChart({ points, max }: { points: readonly number[]; max: number }) {
  if (points.length < 2) return null;
  const lo = Math.min(...points, CERT_LINE) - 4;
  const hi = Math.min(max, Math.max(...points, CERT_LINE) + 4);
  const y = (v: number) => 14 + (1 - (v - lo) / (hi - lo || 1)) * (H - 36);
  const x = (i: number) => 16 + (i * (W - 32)) / (points.length - 1);
  const line = points.map((v, i) => `${x(i)},${y(v)}`).join(" ");
  const label = `Umumiy ball oʻsishi: ${points.map(fmtScore).join(", ")}`;
  return (
    <svg width="100%" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label} className="mx-auto mt-1 max-w-xl">
      <line x1="0" x2={W} y1={y(CERT_LINE)} y2={y(CERT_LINE)} className="stroke-ds-gold" strokeDasharray="4 4" />
      <text x={W} y={y(CERT_LINE) + 14} textAnchor="end" fontSize="11.5" className="fill-ds-gold">
        sertifikat chegarasi, {CERT_LINE}
      </text>
      <polyline points={line} fill="none" strokeWidth="2.5" className="stroke-ds-siyoh" />
      {points.map((v, i) => (
        <g key={i}>
          <circle cx={x(i)} cy={y(v)} r="4.5" className="fill-ds-siyoh" />
          <text x={x(i)} y={y(v) - 10} textAnchor="middle" fontSize="12.5" fontWeight="600" className="fill-ds-ink">
            {fmtScore(v)}
          </text>
        </g>
      ))}
    </svg>
  );
}
