import { useState } from "react";
import { DocCamera } from "../camera";
import { Button } from "../components/Button";
import { Card, CardHead } from "../components/layout";
import { compressImage } from "../image";
import { LogoLoader } from "../LogoLoader";

const kb = (bytes: number) => `${Math.max(1, Math.round(bytes / 1024))} KB`;

/** Ikkala ilovada bitta nusxa: hujjat kamerasi, rasm siqish va yuklanish belgisi */
export function CameraSection() {
  const [open, setOpen] = useState(false);
  const [result, setResult] = useState<string | null>(null);

  const onClose = async (files: File[]) => {
    setOpen(false);
    if (!files.length) return setResult("Surat olinmadi.");
    try {
      const small = await Promise.all(files.map((f) => compressImage(f, 800)));
      const before = files.reduce((s, f) => s + f.size, 0);
      const after = small.reduce((s, b) => s + b.size, 0);
      setResult(`${files.length} ta surat olindi: ${kb(before)}, siqilgach ${kb(after)}.`);
    } catch (e) {
      setResult(e instanceof Error ? e.message : "Rasmni oʻqib boʻlmadi");
    }
  };

  return (
    <div className="grid items-start gap-3 lg:grid-cols-2">
      <Card data-testid="kit-doc-camera">
        <CardHead title="Hujjat kamerasi" />
        <div className="flex flex-col gap-2.5">
          <p className="text-ds-sm text-ds-ink2">A4 ramka, yorugʻlik va qiyalik maslahati, har suratni koʻrib chiqish. Eng koʻpi 2 ta varaq.</p>
          <Button onClick={() => setOpen(true)}>Kamerani ochish</Button>
          {result ? (
            <p role="status" className="text-ds-sm font-semibold">
              {result}
            </p>
          ) : null}
        </div>
        {open ? <DocCamera max={2} onClose={(files) => void onClose(files)} /> : null}
      </Card>
      <Card data-testid="kit-loader">
        <CardHead title="Yuklanish belgisi" />
        <div className="flex items-center gap-6 text-ds-brand-ink">
          <LogoLoader />
          <LogoLoader small />
        </div>
      </Card>
    </div>
  );
}
