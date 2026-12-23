import type { CSSProperties } from "react";

const Gap = () => <div className="gr-gap" />;

export const Cover = () => (
  <>
    <span className="gr-staple" style={{ top: "24%" }} />
    <span className="gr-staple" style={{ top: "70%" }} />
    <span className="gr-kind">Tekshirilmagan bitta ish bor</span>
    <svg className="gr-orn" viewBox="0 0 200 74" fill="none" stroke="currentColor" strokeWidth="2.6" aria-hidden="true">
      <circle cx="84" cy="40" r="25" />
      <circle cx="116" cy="40" r="25" />
      <circle cx="84" cy="40" r="20.5" strokeWidth="1" />
      <circle cx="116" cy="40" r="20.5" strokeWidth="1" />
      <path
        strokeWidth="1.8"
        d="M52 44C36 44 24 38 10 24M148 44c16 0 28-6 42-20M38 41c-2-9-8-13-16-14 1 9 7 14 16 14ZM162 41c2-9 8-13 16-14-1 9-7 14-16 14ZM30 37c-9 1-14 6-15 13 8 1 14-4 15-13ZM170 37c9 1 14 6 15 13-8 1-14-4-15-13Z"
      />
    </svg>
    <p className="gr-title">Daftar</p>
    <div className="gr-lines">
      <div>
        Fan: <b>Ona tili</b>
      </div>
      <div>
        Mavzu: <b>Baxt</b>
      </div>
      <div>
        Tekshiruvchi: <b>Ustozning oʻzi</b>
      </div>
    </div>
  </>
);

const PARTS = [
  ["Ega", "ega"],
  ["Kesim", "kesim"],
  ["Toʻldiruvchi", "toldi"],
  ["Hol", "hol"],
] as const;

/** Muqovaning ichki tomoni: 2-betdagi chiziqlar izohi (faqat keng ekranda koʻrinadi) */
export const CoverBack = () => (
  <>
    <p className="gr-legend">Gap boʻlaklarining chizilishi</p>
    {PARTS.map(([name, k]) => (
      <div key={k} className="gr-part">
        <span>{name}</span>
        <i className={`gr-${k}`} />
      </div>
    ))}
  </>
);

export const AttendancePage = () => (
  <>
    <h2>28-dekabr, dushanba</h2>
    <p>Davomat.</p>
    <p>Ustoz bugun darsda yoʻq.</p>
    <p>Sababi: toʻyi bor.</p>
    <div className="gr-stamp">
      Sababli<small>uzrli va juda quvonchli</small>
    </div>
  </>
);

const WORDS = [
  ["Kelin va kuyov", "ega"],
  ["bir umr", "hol"],
  ["baxtli", "hol"],
  ["yashaydi.", "kesim"],
] as const;

export const AnalysisPage = () => (
  <>
    <h2>Gap tahlili</h2>
    <div className="gr-sentence">
      {WORDS.map(([w, k], i) => (
        <span key={w} style={{ "--i": i } as CSSProperties}>
          {w}
          <i className={`gr-${k}`} />
          <em>{k}</em>
        </span>
      ))}
    </div>
    <Gap />
    <Gap />
    <p>Izoh: ega uyushiq, endi doim birga keladi. Bogʻlovchisi «va» boʻlib koʻrinadi, aslida muhabbat.</p>
  </>
);

export const NumbersPage = ({ students, parents }: { students: number; parents: number }) => (
  <>
    <h2>Hisob-kitob</h2>
    <p>Platformangizda:</p>
    <div className="gr-num">
      <b>{students}</b> oʻquvchi
    </div>
    <div className="gr-num">
      <b>{parents}</b> ota-ona
    </div>
    <Gap />
    <p>Hammasi sizga ishonadi.</p>
    <Gap />
    <p>Bugun esa daftarlar kutib tursin. Bu kun faqat sizniki.</p>
  </>
);

export const WishPage = () => (
  <>
    <h2>Yakun</h2>
    <p>Toʻyingiz muborak, ustoz!</p>
    <p>Ikkingizga bir umr baxt, sogʻlik va tinch, fayzli xonadon tilayman.</p>
    <Gap />
    <p>Bu gapning oxiriga nuqta qoʻymadim, chunki davomi bor…</p>
    <Gap />
    <p>Hurmat bilan,</p>
    <p>Sanjar</p>
    <svg className="gr-five" viewBox="0 0 100 110" role="img" aria-label="Baho: besh">
      <path pathLength="1" d="M38 16 L31 48 C48 36 74 44 70 68 C66 92 34 94 24 78" />
      <path pathLength="1" d="M38 16 C50 20 62 18 76 11" />
      <path pathLength="1" d="M12 104 C36 97 66 97 92 101" />
    </svg>
  </>
);
