import { test } from "node:test";
import assert from "node:assert/strict";
import dayjs from "dayjs";
import { makePlotGrid, normalizeImportedGrid, studyDates, validGridSettings } from "../src/utils/plotGrid.mjs";
import { distance, point } from "@turf/turf";

const origin = [-79.6908, 35.1856], baseline = [origin, [-79.6905, 35.1857]];
const build = (method="st", corner="tl") => makePlotGrid(baseline, 10, 2, 10, 10, 1, 1, method, corner);
const metric = (a,b) => distance(point(a), point(b), {units:"meters"});
const close = (actual, expected, tolerance=0.05) =>
  assert.ok(Math.abs(actual-expected) < tolerance, actual + " versus " + expected);

test("rotated 2x10 grid has closed polygons, unique IDs and metric dimensions and alleys", () => {
  const features = build().features;
  assert.equal(features.length, 20);
  assert.equal(new Set(features.map(f=>f.id)).size, 20);
  const a = features[0].geometry.coordinates[0];
  const b = features[1].geometry.coordinates[0];
  const c = features[19].geometry.coordinates[0];
  assert.deepEqual(a[0], origin);
  assert.deepEqual(a[0], a[4]);
  close(metric(a[0], a[1]), 10);
  close(metric(a[0], a[3]), 10);
  close(metric(a[1], b[0]), 1);
  close(metric(a[3], c[0]), 1);
  assert.ok(a[1][1] > a[0][1]);
  assert.deepEqual(features.map(f=>f.properties.plot_num), Array.from({length:20},(_,i)=>i+1));
});

test("both collection patterns preserve all plots at each starting corner", () => {
  const canonical = build("dh","tl").features.map(f=>JSON.stringify(f.geometry));
  const expected = {
    "dh-tl":[0,1,10], "dh-tr":[9,8,19], "dh-bl":[10,11,0], "dh-br":[19,18,9],
    "st-tl":[0,1,19], "st-tr":[9,8,10], "st-bl":[10,11,9], "st-br":[19,18,0],
  };
  for (const method of ["dh","st"]) for (const corner of ["tl","tr","bl","br"]) {
    const actual=build(method,corner).features.map(f=>canonical.indexOf(JSON.stringify(f.geometry)));
    assert.equal(new Set(actual).size,20);
    assert.deepEqual([actual[0],actual[1],actual[10]],expected[method+"-"+corner]);
  }
});

test("rejects invalid dimensions and zero-length baseline", () => {
  for (const args of [[0,2,10,10,0,0],[1.5,2,10,10,0,0],[10001,1,10,10,0,0],
    [2,2,-1,10,0,0],[2,2,10,10,-1,0],[2,2,10,Infinity,0,0]]) {
    assert.equal(validGridSettings(...args),false);
  }
  assert.throws(()=>makePlotGrid([origin,origin],2,2,10,10,0,0,"dh","tl"));
});

test("GeoJSON import preserves valid identities and rejects duplicate IDs and malformed geometry", () => {
  const input=build();
  assert.deepEqual(normalizeImportedGrid(input),input);
  const duplicate=structuredClone(input);
  duplicate.features[1].properties.id=duplicate.features[0].properties.id;
  assert.throws(()=>normalizeImportedGrid(duplicate),/unique/);
  assert.throws(()=>normalizeImportedGrid({...input,crs:{}}),/WGS84/);
  const invalid=structuredClone(input);
  invalid.features[0].geometry.coordinates[0].pop();
  assert.throws(()=>normalizeImportedGrid(invalid),/polygon/);
});

test("planting and harvest dates remain independent, including cleared dates", () => {
  assert.deepEqual(studyDates(dayjs("2024-05-01"),dayjs("2024-07-30")),
    {planting_date:"2024-05-01",harvest_date:"2024-07-30"});
  assert.deepEqual(studyDates(null,dayjs("invalid")),
    {planting_date:null,harvest_date:null});
});
