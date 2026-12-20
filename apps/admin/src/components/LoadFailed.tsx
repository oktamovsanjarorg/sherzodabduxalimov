import { Link } from "react-router-dom";

/** Sahifa ochilmadi (oʻchirilgan yoki notoʻgʻri havola): sababi va roʻyxatga qaytish yoʻli (B-06) */
export function LoadFailed({ text, to, label }: { text: string; to: string; label: string }) {
  return (
    <div className="card flex flex-col items-center gap-3 px-4 py-10 text-center">
      <p className="font-semibold">{text}</p>
      <Link to={to} className="btn-secondary">
        {label}
      </Link>
    </div>
  );
}
