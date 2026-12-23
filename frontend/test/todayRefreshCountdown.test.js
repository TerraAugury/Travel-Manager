import test from "node:test";
import assert from "node:assert/strict";
import { nextUpdateSuffix } from "../src/insightsModules/todayRefreshCountdown.js";

test("nextUpdateSuffix shows minutes until refresh window expires", () => {
  const now = Date.UTC(2026, 2, 9, 12, 0, 0);
  const refreshedAt = now - (4 * 60 * 1000);
  const text = nextUpdateSuffix(refreshedAt, 15 * 60 * 1000, now);
  assert.equal(text, "Next update possible in 11 min.");
});

test("nextUpdateSuffix shows now when refresh is already allowed", () => {
  const now = Date.UTC(2026, 2, 9, 12, 0, 0);
  const refreshedAt = now - (16 * 60 * 1000);
  const text = nextUpdateSuffix(refreshedAt, 15 * 60 * 1000, now);
  assert.equal(text, "Next update possible now.");
});
