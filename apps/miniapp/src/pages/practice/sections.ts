import { hasLessons, hasTests, type CourseView, type Me, type TestSummary } from "@onatili/shared";
import type { ComponentType } from "react";
import { R } from "../../lib/routes";
import { GamesSection } from "./GamesSection";
import { LessonsSection } from "./LessonsSection";
import { TestsSection } from "./TestsSection";

export interface PracticeData {
  courses: CourseView[];
  mocks: TestSummary[];
}
export interface SectionProps {
  data: PracticeData;
  me: Me;
}

/**
 * "Mashq" boʻlimlari. Yangisini qoʻshish: shu yerga bitta qator va `R` ga manzil (`/mashq/...`).
 * `has` yolgʻon boʻlsa, boʻlim koʻrsatilmaydi: boʻsh sahifa yoʻq. Istisno: "Oʻyinlar" hali tayyor emas, "Tez orada" deb
 * turadi (Sanjar qarori, 2026-12-26) va oxirgi oʻrinda, shuning uchun "Mashq" hech qachon undan ochilmaydi.
 */
export const SECTIONS: readonly { path: string; label: string; has: (d: PracticeData) => boolean; View: ComponentType<SectionProps> }[] = [
  { path: R.practice, label: "Darslar", has: (d) => hasLessons(d.courses), View: LessonsSection },
  { path: R.practiceTests, label: "Testlar", has: (d) => hasTests(d.courses, d.mocks), View: TestsSection },
  { path: R.practiceGames, label: "Oʻyinlar", has: (d) => hasLessons(d.courses) || hasTests(d.courses, d.mocks), View: GamesSection },
];
