import type { SinovProgress } from "@onatili/shared";
import { Flow } from "@onatili/ui";

/** Sinovning 4 qadami tepada: har birining tagida nima qolgani aytiladi (panel-20) */
export function SinovSteps({ p }: { p: SinovProgress }) {
  const done = p.steps.every((s) => s.state !== "todo");
  return (
    <div className="[&_li]:min-w-0 [&_li]:px-2.5 md:[&_li]:px-3.5 [&_li_span]:[overflow-wrap:anywhere]">
      <Flow
        label="Sinov qadamlari"
        current={done ? p.steps.length : p.current - 1}
        steps={p.steps.map((s) => ({ label: `${s.n}. ${s.title}`, left: s.hint }))}
      />
    </div>
  );
}
