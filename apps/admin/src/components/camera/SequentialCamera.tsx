import { createPortal } from "react-dom";
import { requestTiltPermission } from "@onatili/ui/camera";
import { DocCamera } from "./DocCamera";

/**
 * Ketma-ket kamera (R-10d): bitta o'quvchining varoqlari olinadi, yopilganda keyingisiga o'tiladi.
 * Hech narsa olinmasdan yopilsa — ketma-ketlik to'xtaydi. Tepada kim suratga olinayotgani yozilgan.
 */
export function SequentialCamera({
  name,
  position,
  max,
  onDone,
}: {
  name: string;
  /** «3 / 20» uchun: nechanchi o'quvchi va jami nechta */
  position: { n: number; of: number };
  max: number;
  /** `files` bo'sh bo'lsa ketma-ketlik to'xtaydi */
  onDone: (files: File[]) => void;
}) {
  requestTiltPermission();
  return createPortal(
    <>
      <div
        role="status"
        className="pointer-events-none fixed inset-x-0 top-[calc(var(--safe-top,0px)+10px)] z-[10000] mx-auto w-fit max-w-[90vw] truncate rounded-full bg-black/70 px-4 py-1.5 text-sm font-semibold text-white"
      >
        {name} · {position.n} / {position.of}
      </div>
      <DocCamera key={name} max={max} onClose={onDone} />
    </>,
    document.body,
  );
}
