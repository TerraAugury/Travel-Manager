import test from "node:test";
import assert from "node:assert/strict";
import { buildTripShareSummaryHtml, summarizeTripShares } from "../src/tripShareSummary.js";

test("summarizeTripShares keeps selected trip shares and all-trip shares", () => {
  const items = [
    { id: "1", trip_id: "trip-1", shared_with_user_id: "u1", shared_with_email: "a@example.com" },
    { id: "2", trip_id: null, shared_with_user_id: "u2", shared_with_email: "b@example.com" },
    { id: "3", trip_id: "trip-2", shared_with_user_id: "u3", shared_with_email: "c@example.com" }
  ];
  assert.deepEqual(summarizeTripShares(items, "trip-1"), [
    { label: "b@example.com", sharedAllTrips: true },
    { label: "a@example.com", sharedAllTrips: false }
  ]);
});

test("summarizeTripShares prefers all-trips access when both scopes exist", () => {
  const items = [
    { id: "1", trip_id: "trip-1", shared_with_user_id: "u1", shared_with_email: "a@example.com" },
    { id: "2", trip_id: null, shared_with_user_id: "u1", shared_with_email: "a@example.com" }
  ];
  assert.deepEqual(summarizeTripShares(items, "trip-1"), [
    { label: "a@example.com", sharedAllTrips: true }
  ]);
});

test("the summary names who a Trip is shared with, and is empty for nobody", () => {
  const items = [
    { id: "1", trip_id: "trip-1", shared_with_user_id: "u1", shared_with_email: "a@example.com" },
    { id: "2", trip_id: null, shared_with_user_id: "u2", shared_with_email: "<b>@example.com" }
  ];
  assert.equal(buildTripShareSummaryHtml(items, "trip-1"), "Shared with &lt;b&gt;@example.com (all trips), a@example.com");
  assert.equal(buildTripShareSummaryHtml([], "trip-1"), "");
});
