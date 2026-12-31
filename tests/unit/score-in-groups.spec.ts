import { test, expect } from "@playwright/test";
import { runPool } from "../../src/lib/pool";
import { scoreInGroups } from "../../src/lib/scoreInGroups";

const ids = (n: number) => Array.from({ length: n }, (_, i) => String(i));

test("scores 500 resumes in groups of 10, with three groups at a time", async () => {
  let running = 0, most = 0, last = 0;
  const seen: string[] = [];
  const { unscored } = await scoreInGroups(ids(500), async (group) => {
    expect(group.length).toBeLessThanOrEqual(10);
    most = Math.max(most, ++running);
    await new Promise((r) => setTimeout(r, 1));
    running--;
    seen.push(...group);
    return [];
  }, (n) => { expect(n).toBeGreaterThan(last); last = n; });
  expect(unscored).toEqual([]);
  expect(new Set(seen).size).toBe(500);
  expect(seen).toHaveLength(500);
  expect(most).toBe(3);
  expect(last).toBe(500);
});

test("tries failed resumes again while that helps, then reports the rest", async () => {
  const tries = new Map<string, number>();
  const { unscored } = await scoreInGroups(ids(30), async (group) => {
    group.forEach((id) => tries.set(id, (tries.get(id) ?? 0) + 1));
    return group.filter((id) => id === "7" || (id === "12" && tries.get(id) === 1));
  }, () => {});
  expect(unscored).toEqual(["7"]);
  // Round 2 scored resume 12, so there was a round 3. That scored nothing, so it stopped.
  expect(tries.get("7")).toBe(3);
  expect(tries.get("12")).toBe(2);
});

test("stops soon after the AI credit runs out, and keeps what was scored", async () => {
  let calls = 0, scored = 0;
  const { unscored } = await scoreInGroups(ids(500), async (group) => (++calls <= 5 ? [] : group), (n) => (scored = n));
  expect(scored).toBe(50);
  expect(unscored).toHaveLength(450);
  expect(calls).toBeLessThanOrEqual(12);
});

test("stops at once when the server says to stop", async () => {
  let calls = 0;
  const { unscored } = await scoreInGroups(ids(500), async () => { calls++; return "stop"; }, () => {});
  expect(calls).toBeLessThanOrEqual(3);
  expect(unscored).toHaveLength(500);
});

test("the pool runs every item once", async () => {
  const seen: number[] = [];
  await runPool([1, 2, 3, 4, 5], 2, async (n) => void seen.push(n));
  expect(seen.sort()).toEqual([1, 2, 3, 4, 5]);
  await runPool([], 3, async () => { throw new Error("never"); });
});
