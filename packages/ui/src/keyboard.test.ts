import { expect, test } from "vitest";
import { keyboardTracker } from "./keyboard";

const at = (height: number, typing: boolean, width = 390) => ({ width, height, typing });

test("yozish maydoni fokusda va ekran pasaysa: klaviatura ochiq", () => {
  const track = keyboardTracker();
  expect(track(at(844, false))).toBe(false);
  expect(track(at(844, true))).toBe(false);
  expect(track(at(510, true))).toBe(true);
});

test("«Saqlash» bosilib fokus ketsa ham, ekran qaytmaguncha ochiq hisoblanadi", () => {
  const track = keyboardTracker();
  track(at(844, true));
  track(at(510, true));
  expect(track(at(510, false))).toBe(true);
  expect(track(at(844, false))).toBe(false);
});

test("Telegram sarlavhasi yoki telefonni burish klaviatura emas", () => {
  const track = keyboardTracker();
  track(at(844, true));
  expect(track(at(760, true))).toBe(false);
  expect(track(at(390, true, 844))).toBe(false);
});
