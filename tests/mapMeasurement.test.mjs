import { test } from "node:test";
import assert from "node:assert/strict";
import LineString from "ol/geom/LineString.js";
import { fromLonLat } from "ol/proj.js";
import { distanceMeters, formatDistance } from "../src/utils/mapMeasurement.mjs";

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
