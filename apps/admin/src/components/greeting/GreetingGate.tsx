import { type ComponentType, lazy, Suspense, useState } from "react";
import { greetingSeen, useGreeting } from "../../lib/greeting-api";
import type { GreetingProps } from "./Greeting";

// Boʻlak yuklanmasa (internet, yangi versiya) panel oddiy ochilaveradi: tabrik ishga xalaqit bermasin
const Greeting = lazy<ComponentType<GreetingProps>>(() =>
  import("./Greeting").then(
    (m) => ({ default: m.Greeting }),
    () => ({ default: () => null }),
  ),
);

const LATER = "onatili-greeting-later";

/** Tabrik daftari kerak boʻlsa panel ustida ochiladi. ?tabrik — ega uchun namuna: istalgan kuni, hech narsa yozilmaydi */
export function GreetingGate() {
  const { data } = useGreeting();
  const [preview] = useState(() => new URLSearchParams(window.location.search).has("tabrik"));
  const [closed, setClosed] = useState(() => !preview && sessionStorage.getItem(LATER) === "1");
  if (!data || closed || !(data.open || preview)) return null;

  const close = () => {
    // Belgi yozilmay qolsa ham shu seansda qayta chiqmaydi
    if (!preview) sessionStorage.setItem(LATER, "1");
    setClosed(true);
  };
  const finish = () => {
    if (!preview) void greetingSeen().catch(() => undefined);
    close();
  };
  return (
    <Suspense fallback={null}>
      <Greeting students={data.students} parents={data.parents} onLater={close} onDone={finish} />
    </Suspense>
  );
}
