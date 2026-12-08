import { test } from "node:test";
import assert from "node:assert/strict";
import LineString from "ol/geom/LineString.js";
import { fromLonLat } from "ol/proj.js";
import { distanceMeters, formatDistance, initialMeasurement, updateMeasurement } from "../src/utils/mapMeasurement.mjs";

test("one degree at the equator gives the spherical distance", () => {
  const line = new LineString([[0, 0], [1, 0]]);
  assert.ok(Math.abs(distanceMeters(line, "EPSG:4326") - 111195.08) < 0.1);
});

test("Sandhills latitude corrects Web Mercator planar distance", () => {
  const points = [[-79.691, 35.185], [-79.690, 35.185]];
  const line = new LineString(points.map((point) => fromLonLat(point)));
  const meters = distanceMeters(line, "EPSG:3857");
  assert.ok(meters > 90.8 && meters < 91.0);
  assert.ok(line.getLength() > 111);
  assert.ok(Math.abs(meters - distanceMeters(new LineString(points), "EPSG:4326")) < 0.001);
});

test("distance is symmetric and coincident points measure zero", () => {
  const a = fromLonLat([-79.691, 35.185]);
  const b = fromLonLat([-79.690, 35.1855]);
  const length = (points) => distanceMeters(new LineString(points), "EPSG:3857");
  assert.ok(Math.abs(length([a, b]) - length([b, a])) < 1e-8);
  assert.equal(length([a, a]), 0);
});

test("display uses metric units and rejects invalid values", () => {
  assert.equal(formatDistance(0), "0.0 m");
  assert.equal(formatDistance(25.123), "25.1 m");
  assert.equal(formatDistance(1234), "1.234 km");
  assert.equal(formatDistance(NaN), "Unavailable");
  assert.equal(formatDistance(-1), "Unavailable");
});


test("measurement follows explicit idle, armed, drawing and complete states", () => {
  const update = (state, action) => updateMeasurement(state, action, "EPSG:3857");
  const start = fromLonLat([-79.691, 35.185]);
  const end = fromLonLat([-79.690, 35.185]);
  let state = initialMeasurement();
  assert.equal(update(state, { type: "select", coordinate: start }), state);
  state = update(state, { type: "start" });
  assert.equal(state.phase, "armed");
  assert.equal(update(state, { type: "preview", coordinate: start }), state);
  state = update(state, { type: "select", coordinate: start });
  assert.equal(state.phase, "drawing");
  assert.equal(state.meters, 0);
  assert.notEqual(state.start, start);
  state = update(state, { type: "preview", coordinate: end });
  assert.ok(state.meters > 90.8 && state.meters < 91);
  assert.deepEqual(state.start, start);
  assert.equal(update(state, { type: "preview", coordinate: end }), state);
  state = update(state, { type: "select", coordinate: end });
  assert.equal(state.phase, "complete");
  assert.equal(update(state, { type: "preview", coordinate: start }), state);
  assert.deepEqual(update(state, { type: "clear" }), initialMeasurement());
  assert.deepEqual(update(state, { type: "start" }), { ...initialMeasurement(), phase: "armed" });
});

test("leaving the map hides only the provisional endpoint and distance", () => {
  const update = (state, action) => updateMeasurement(state, action, "EPSG:3857");
  let state = update(initialMeasurement(), { type: "start" });
  state = update(state, { type: "select", coordinate: [100, 200] });
  state = update(state, { type: "preview", coordinate: [300, 400] });
  state = update(state, { type: "hide-preview" });
  assert.equal(state.phase, "drawing");
  assert.deepEqual(state.start, [100, 200]);
  assert.equal(state.end, null);
  assert.equal(state.meters, null);
  state = update(state, { type: "preview", coordinate: [500, 600] });
  assert.deepEqual(state.start, [100, 200]);
  assert.deepEqual(state.end, [500, 600]);
  assert.ok(state.meters > 0);
});

test("invalid coordinates and repeated start cannot disrupt active measurement", () => {
  const update = (state, action) => updateMeasurement(state, action, "EPSG:3857");
  let state = update(initialMeasurement(), { type: "start" });
  assert.equal(update(state, { type: "select", coordinate: [NaN, 1] }), state);
  state = update(state, { type: "select", coordinate: [1, 2] });
  assert.equal(update(state, { type: "start" }), state);
  assert.equal(update(state, { type: "preview", coordinate: null }), state);
  assert.deepEqual(update(state, { type: "clear" }), initialMeasurement());
});
