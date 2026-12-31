import { test, expect } from "@playwright/test";
import { isInResume } from "../../src/lib/quoteCheck";

const resume = "Dana Example\nLed a team of 6 engineers\nand 2 designers on card payments.\nWrote SQL weekly \u2013 \u201csize experiments\u201d.";

test("accepts a word-for-word quote across line breaks, case and punctuation styles", () => {
  expect(isInResume("led a team of 6 engineers and 2 designers", resume)).toBe(true);
  expect(isInResume('- Wrote SQL weekly - "size experiments".', resume)).toBe(true);
});

test("rejects joined, shortened, partial-word and trivial quotes", () => {
  expect(isInResume("Led a team of 6 engineers. Wrote SQL weekly", resume)).toBe(false);
  expect(isInResume("Led a team...on card payments", resume)).toBe(false);
  expect(isInResume("team of 6 engineer", resume)).toBe(false);
  expect(isInResume("none", resume)).toBe(false);
  expect(isInResume("", resume)).toBe(false);
});
