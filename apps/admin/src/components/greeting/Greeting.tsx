import "@fontsource/bad-script/latin.css";
import "@fontsource/old-standard-tt/latin-400.css";
import "@fontsource/old-standard-tt/latin-700.css";
import "./greeting.css";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { AnalysisPage, AttendancePage, Cover, CoverBack, NumbersPage, WishPage } from "./sheets";
import { usePetals } from "./petals";

export interface GreetingProps {
  students: number;
  parents: number;
  onLater: () => void;
  onDone: () => void;
}

/** Varaqlash tugaguncha (oxirgi betda tilak oʻqilguncha) bosish hisobga olinmaydi: ikki marta tez bosilsa bet oʻtib ketmasin */
const FLIP_MS = 900;
const LAST_MS = 1500;

/**
 * Maktab daftari: muqova va toʻrt bet, birma-bir varaqlanadi.
 * Varaqning old va orqa tomoni varaqlash yarmida almashadi (greeting.css): iPhone'da backface-visibility ishonchsiz
 */
export function Greeting({ students, parents, onLater, onDone }: GreetingProps) {
  const [at, setAt] = useState(0);
  const root = useRef<HTMLDivElement>(null);
  const sheets: { front: ReactNode; back?: ReactNode; cover?: boolean }[] = [
    { front: <Cover />, back: <CoverBack />, cover: true },
    { front: <AttendancePage /> },
    { front: <AnalysisPage /> },
    { front: <NumbersPage students={students} parents={parents} /> },
    { front: <WishPage /> },
  ];
  const last = sheets.length - 1;
  const canvas = usePetals(at === last);
  const busyUntil = useRef(0);
  const tap = (act: () => void) => () => {
    if (Date.now() >= busyUntil.current) act();
  };
  const go = (n: number) =>
    tap(() => {
      busyUntil.current = Date.now() + (n === last ? LAST_MS : FLIP_MS);
      setAt(n);
    });

  useEffect(() => {
    root.current?.focus({ preventScroll: true });
    const before = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = before;
    };
  }, []);

  return (
    <div ref={root} tabIndex={-1} className="gr-root" role="dialog" aria-modal="true" aria-label="Tabrik daftari">
      <div className={at > 0 ? "gr-book gr-open" : "gr-book"}>
        {sheets.map((s, i) => (
          <div
            key={i}
            className={`gr-sheet ${s.cover ? "gr-cover" : "gr-page"} ${i < at ? "gr-off" : ""} ${i === at ? "gr-live" : ""}`}
            style={{ zIndex: i < at ? i + 1 : 10 - i }}
            aria-hidden={i !== at}
            onClick={i === 0 && at === 0 ? go(1) : undefined}
          >
            <div className="gr-front">{s.front}</div>
            <div className="gr-back">{s.back}</div>
          </div>
        ))}
      </div>
      <div className="gr-nav">
        <button type="button" className="gr-ghost" onClick={at === 0 ? tap(onLater) : go(at - 1)}>
          {at === 0 ? "Keyinroq" : "Orqaga"}
        </button>
        <button type="button" onClick={at === last ? tap(onDone) : go(at + 1)}>
          {at === 0 ? "Daftarni ochish" : at === last ? "Panelga oʻtish" : "Keyingi bet"}
        </button>
      </div>
      <canvas ref={canvas} className="gr-petals" aria-hidden="true" />
    </div>
  );
}
