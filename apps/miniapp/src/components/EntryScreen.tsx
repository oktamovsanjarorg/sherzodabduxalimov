import { Foot, Page, PageHead } from "@onatili/ui";
import type { ReactNode } from "react";
import { SafeTopBar } from "./AppLayout";

/**
 * Kirish ekranlari (maket ilova-01): sarlavha, bitta ish va pastda asosiy tugma. Pastki menyu yoʻq:
 * odam avval shu savolga javob beradi.
 */
export function EntryScreen({ title, sub, foot, children, testId }: { title: string; sub: ReactNode; foot: ReactNode; children: ReactNode; testId: string }) {
  return (
    <div className="flex min-h-full flex-col bg-ds-ground" data-testid={testId}>
      <SafeTopBar />
      <Page className="mx-auto min-h-0 w-full max-w-xl flex-1 !pt-[calc(theme(spacing.safe-top)+12px)]">
        <PageHead title={title} sub={sub} />
        {children}
      </Page>
      <Foot className="!mt-0 font-ds">
        <div className="mx-auto flex w-full max-w-xl flex-col gap-2">{foot}</div>
      </Foot>
    </div>
  );
}
