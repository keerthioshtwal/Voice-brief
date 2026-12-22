import { test, expect } from "vitest";
import { seal, unseal } from "../lib/localBook";
import { example } from "../lib/studio";
test("synthetic planner restores in its original timezone", async () => {
  const b = example(),
    password = "test-only local fixture";
  expect(await unseal(await seal(b, password), password)).toEqual(b);
});
