import { test } from "node:test";
import assert from "node:assert/strict";
import { brapiRequest, csvRows, csvCell, exportGeoJSON } from "../src/utils/plotExport.mjs";

test("CSV quotes delimiters, quotes and newlines while preserving numeric and null values", () => {
  assert.equal(csvRows([["Plot, one", 'a"b', "line\nbreak", -0.01, null, 0]]),
    '"Plot, one","a""b","line\nbreak",-0.01,,0\r\n');
});

test("CSV neutralizes spreadsheet formula text without altering scientific numbers", () => {
  for (const value of ["=1+1", "+SUM(A1)", "-1+2", "@SUM(A1)", " =1+1", "\tfoo"]) {
    assert.ok(csvCell(value).startsWith("'"));
  }
  assert.equal(csvCell(-0.02436), "-0.02436");
});

test("GeoJSON and BrAPI preserve edited names and scientific provenance", () => {
  const state = {
    field_features: { lead_scientist: "O'Neil", crop_type: "Rye" },
    flight_details: { flight_id: "flight", mission_start_time: "2024-05-16" },
    features: { type: "FeatureCollection", features: [{ id: "1", properties: { name: "Edited" } }] },
    analysis: { policy: "rgb-plot-mean-v1" },
  };
  assert.deepEqual(exportGeoJSON(state).analysis, state.analysis);
  assert.equal(exportGeoJSON(state).features[0].properties.name, "Edited");
  const command = brapiRequest(state);
  assert.ok(command.includes("O'\"'\"'Neil"));
  assert.ok(command.includes('"name":"Edited"'));
  assert.ok(command.includes('"policy":"rgb-plot-mean-v1"'));
  assert.ok(command.includes("<login_token>"));
});
