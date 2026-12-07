import { Camera, Images, Loader2, X } from "lucide-react";
import { useId, useState } from "react";
import { createPortal } from "react-dom";
import { requestTiltPermission } from "../lib/useDocCamera";
import { DocCamera } from "./DocCamera";

export interface PickedPhoto {
  blob: Blob;
  url: string;
}

/**
 * Yangi varoq qo'shish katagi: ilova ichidagi kamera (ramka va maslahat bilan) yoki galereya.
 * Galereya: <label> + ko'rinmas (lekin display:none emas) input —
 * Telegram webview'larida dasturiy .click() ba'zan fayl oynasini ochmaydi, label bosilishi esa doim ochadi.
 */
export function AddPageTile({ busy, remaining, again, onFiles }: { busy?: boolean; remaining: number; again: boolean; onFiles: (files: File[]) => void }) {
  const id = useId();
  const [camera, setCamera] = useState(false);
  return (
    <div className={`flex aspect-[3/4] flex-col gap-2 ${busy ? "pointer-events-none opacity-60" : ""}`}>
      <button
        className="tap flex flex-1 flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-brand/50 bg-brand-soft text-brand"
        onClick={() => {
          requestTiltPermission();
          setCamera(true);
        }}
      >
        {busy ? <Loader2 size={30} className="animate-spin" /> : <Camera size={30} />}
        <span className="px-3 text-center text-sm font-bold">{again ? "Yana varoq olish" : "Varoqni suratga olish"}</span>
      </button>
      <label htmlFor={id} className="tap flex cursor-pointer items-center justify-center gap-2 rounded-xl bg-section py-2.5 text-sm font-semibold text-hint">
        <Images size={16} /> Galereyadan
        <input
          id={id}
          type="file"
          accept="image/*"
          multiple
          className="sr-only"
          onChange={(e) => {
            const files = [...(e.target.files ?? [])];
            e.target.value = "";
            if (files.length) onFiles(files.slice(0, remaining));
          }}
        />
      </label>
      {camera &&
        createPortal(
          <DocCamera
            max={remaining}
            onClose={(files) => {
              setCamera(false);
              if (files.length) onFiles(files);
            }}
          />,
          document.body,
        )}
    </div>
  );
}

/**
 * Varoq rasmlarini tanlash: olinganlar ko'rinishi va yangi varoq qo'shish katagi.
 */
export function PhotoPicker({
  photos,
  max,
  busy,
  onAdd,
  onRemove,
}: {
  photos: PickedPhoto[];
  max: number;
  busy?: boolean;
  onAdd: (files: File[]) => void;
  onRemove: (i: number) => void;
}) {
  return (
    <div className="grid grid-cols-2 gap-2">
      {photos.map((p, i) => (
        <div key={p.url} className="relative aspect-[3/4] overflow-hidden rounded-xl bg-section">
          <img src={p.url} alt={`${i + 1}-varoq`} className="h-full w-full object-contain" />
          <span className="absolute left-2 top-2 rounded-full bg-black/60 px-2 py-0.5 text-[11px] font-bold text-white">{i + 1}</span>
          <button
            onClick={() => onRemove(i)}
            className="absolute right-2 top-2 flex h-8 w-8 items-center justify-center rounded-full bg-black/60 text-white"
            aria-label="O'chirish"
          >
            <X size={16} />
          </button>
        </div>
      ))}
      {photos.length < max && <AddPageTile busy={busy} remaining={max - photos.length} again={photos.length > 0} onFiles={onAdd} />}
    </div>
  );
}
