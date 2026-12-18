import { DocCamera as UiDocCamera } from "@onatili/ui/camera";

const SAFE = { top: "var(--safe-top, 0px)", bottom: "var(--safe-bottom, 0px)" };

/** Hujjat kamerasi (packages/ui) panelning xavfsiz chetlari bilan (index.css: --safe-top, --safe-bottom) */
export function DocCamera(props: { max: number; onClose: (files: File[]) => void }) {
  return <UiDocCamera {...props} safe={SAFE} />;
}
