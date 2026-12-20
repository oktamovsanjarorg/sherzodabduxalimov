import { SheetAdd, SheetImage } from "@onatili/ui";
import { requestTiltPermission } from "@onatili/ui/camera";
import { Camera, Images, Loader2, X } from "lucide-react";
import { useId, useState } from "react";
import { createPortal } from "react-dom";
import { DocCamera } from "./DocCamera";

export interface PickedPhoto {
  blob: Blob;
  url: string;
}

/** Varoq ro'yxatidagi bitta element: `url` — rasm (hali yuklanmagan bo'lsa bo'sh) */
export interface PickerItem {
  key: string;
  url?: string;
}

/**
 * Varoqlar: olinganlari, ustida «oʻchirish», va yangi varoq qoʻshish (ilova ichidagi kamera yoki galereya).
 * Galereya: <label> + koʻrinmas (display:none emas) input: Telegram webview'larida dasturiy .click()
 * ba'zan fayl oynasini ochmaydi, label bosilishi esa doim ochadi.
 */
export function PhotoPicker({
  items,
  max,
  busy,
  autoOpenCamera,
  onAdd,
  onRemove,
}: {
  items: PickerItem[];
  max: number;
  busy?: boolean;
  /** Sahifa ochilishi bilan kamerani ochish (oldingi tugma bosilishi foydalanuvchi harakati sanaladi) */
  autoOpenCamera?: boolean;
  onAdd: (files: File[]) => void;
  onRemove: (i: number) => void;
}) {
  const inputId = useId();
  const [camera, setCamera] = useState(!!autoOpenCamera && items.length === 0);
  const remaining = max - items.length;
  return (
    <div className="grid grid-cols-2 gap-2.5" data-testid="photo-picker">
      {items.map((p, i) => (
        <div key={p.key} className="relative">
          <SheetImage src={p.url} alt={`${i + 1}-varaq`} />
          <span className="pointer-events-none absolute left-2 top-2 rounded-full bg-black/60 px-2 py-0.5 text-[12px] font-bold text-white">{i + 1}</span>
          <button
            type="button"
            onClick={() => onRemove(i)}
            className="absolute right-1 top-1 grid size-11 place-items-center text-white"
            aria-label={`${i + 1}-varaqni oʻchirish`}
          >
            <span className="grid size-8 place-items-center rounded-full bg-black/60">
              <X size={16} aria-hidden="true" />
            </span>
          </button>
        </div>
      ))}
      {remaining > 0 && (
        <>
          <SheetAdd
            onClick={() => {
              requestTiltPermission();
              setCamera(true);
            }}
          >
            <span className="flex flex-col items-center gap-1.5">
              {busy ? <Loader2 size={26} className="animate-spin" aria-hidden="true" /> : <Camera size={26} aria-hidden="true" />}
              {items.length ? "Yana varaq" : "Varaqni suratga olish"}
            </span>
          </SheetAdd>
          <label
            htmlFor={inputId}
            className="grid aspect-[3/4] cursor-pointer place-items-center rounded-lg border-[1.5px] border-dashed border-ds-line bg-ds-paper p-1 text-center text-[13px] font-semibold text-ds-ink2"
          >
            <span className="flex flex-col items-center gap-1.5">
              <Images size={22} aria-hidden="true" /> Galereyadan
            </span>
            <input
              id={inputId}
              type="file"
              accept="image/*"
              multiple
              className="sr-only"
              onChange={(e) => {
                const files = [...(e.target.files ?? [])];
                e.target.value = "";
                if (files.length) onAdd(files.slice(0, remaining));
              }}
            />
          </label>
        </>
      )}
      {camera &&
        createPortal(
          <DocCamera
            max={remaining}
            onClose={(files) => {
              setCamera(false);
              if (files.length) onAdd(files);
            }}
          />,
          document.body,
        )}
    </div>
  );
}
