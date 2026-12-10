import { test } from "node:test";
import assert from "node:assert/strict";
import { classify, dedupe, type RoadMessage } from "../agent/lib/situations";

test("a closed lane is a lane restriction, not a closed road", () => {
  assert.equal(classify("RoadOrCarriagewayOrLaneManagement", {}, "Vegarbeid, ett stengt kjørefelt.|Lysregulering."), "lane_restriction");
  assert.equal(classify("RoadOrCarriagewayOrLaneManagement", {}, "Kjørefelt stengt på grunn av vegarbeid."), "lane_restriction");
});

test("a closed road is still closed", () => {
  assert.equal(classify("RoadOrCarriagewayOrLaneManagement", {}, "Vegen er stengt på grunn av sterk vind."), "closed");
  assert.equal(classify("RoadOrCarriagewayOrLaneManagement", { roadOrCarriagewayOrLaneManagementType: "roadClosed" }, "Ett felt."), "closed");
});

test("identical records for several directions become one message", () => {
  const base: RoadMessage = {
    id: "a", recordType: "MaintenanceWorks", effect: "lane_restriction", roads: ["E16"], text: "Vegarbeid.",
    locationText: "E16 Glashammar", start: "2026-12-08T00:00:00+01:00", end: "2026-12-15T23:59:00+01:00",
    points: [{ lat: 60.9, lon: 6.9 }],
  } as RoadMessage;
  const out = dedupe([base, { ...base, id: "b", points: [{ lat: 60.91, lon: 6.91 }] }, { ...base, id: "c", text: "Annen tekst." }]);
  assert.equal(out.length, 2);
  assert.equal(out[0].points.length, 2);
});
