import { Camera, Images } from "lucide-react";
import { useState } from "react";
import { createPortal } from "react-dom";
import { requestTiltPermission } from "../../lib/useDocCamera";
import { Spinner } from "../ui";
import { DocCamera } from "./DocCamera";

/**
 * Esse varog'ini qo'shish: «Kamera» — ilova ichidagi kamera (A4 ramka, yorug'lik va qiyalik maslahati, har suratni ko'rib chiqish),
 * «Galereya» — oddiy fayl tanlash. Android'da fayl tanlash ko'pincha faqat galereyani ochadi, shuning uchun kamera alohida.
 */
export function PageButtons({
  max,
  disabled,
  busy,
  label = "Varoq",
  onFiles,
}: {
  /** Ko'pi bilan nechta varoq qo'shish mumkin */
  max: number;
  disabled?: boolean;
  busy?: boolean;
  label?: string;
  onFiles: (files: File[]) => void;
}) {
  const [camera, setCamera] = useState(false);
  const off = disabled || busy || max < 1;
  return (
    <span className="inline-flex gap-1.5">
      <button
        type="button"
        className="btn-secondary btn-sm"
        disabled={off}
        onClick={() => {
          requestTiltPermission();
          setCamera(true);
        }}
      >
        {busy ? <Spinner /> : <Camera size={14} />} {label}
      </button>
      <label className={`btn-ghost btn-sm ${off ? "pointer-events-none opacity-50" : "cursor-pointer"}`} title="Galereyadan">
        <Images size={14} /> <span className="sr-only sm:not-sr-only">Galereya</span>
        <input
          type="file"
          accept="image/*"
          multiple={max > 1}
          className="sr-only"
          disabled={off}
          onChange={(e) => {
            const files = Array.from(e.target.files ?? []);
            e.target.value = "";
            if (files.length) onFiles(files.slice(0, max));
          }}
        />
      </label>
      {camera &&
        createPortal(
          <DocCamera
            max={max}
            onClose={(files) => {
              setCamera(false);
              if (files.length) onFiles(files);
            }}
          />,
          document.body,
        )}
    </span>
  );
}
