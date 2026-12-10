import { test } from "node:test";
import assert from "node:assert/strict";
import dayjs from "dayjs";
import { discoveryCoordinates, makeDiscoveryRequest } from "../src/utils/missionDiscovery.mjs";

const feature = ring => ({ geometry: { type: "Polygon", coordinates: [ring] } });
const valid = [[-80, 35], [-79, 35], [-79, 36], [-80, 36], [-80, 35]];

test("discovery projects the drawn rectangle into EPSG:3857", () => {
  const result = discoveryCoordinates(feature(valid));
  assert.equal(result.length, 1);
  const ring = result[0];
  assert.equal(ring.length, 5);
  assert.ok(ring[0][0] < -8e6 && ring[0][1] > 4e6);
  assert.deepEqual(ring[0], ring[4]);
  assert.equal(ring[0][1], ring[1][1]);
  assert.equal(ring[1][0], ring[2][0]);
});

test("discovery rejects missing, malformed and nonrectangular selections", () => {
  for (const ring of [
    [], valid.slice(0, 4), [[0, 0], [1, 1], [0, 1], [1, 0], [0, 0]],
    [[0, 0], [1, 0], [2, 1], [0, 1], [0, 0]],
    [[0, 0], [1, 0], [1, Infinity], [0, 1], [0, 0]],
  ]) assert.deepEqual(discoveryCoordinates(feature(ring)), []);
  assert.deepEqual(discoveryCoordinates(null), []);
});

test("Atlas discovery sends inclusive calendar dates, not UTC timestamps", () => {
  const coordinates = discoveryCoordinates(feature(valid));
  const date = dayjs("2024-05-16T23:45:00");
  assert.deepEqual(makeDiscoveryRequest(date, date, coordinates, true), {
    start_date: "2024-05-16", end_date: "2024-05-16", polygon_coordinates: coordinates,
  });
  const legacy = makeDiscoveryRequest(date, date, coordinates, false);
  assert.equal(legacy.start_date, date);
});

test("discovery cannot advance without a valid ordered date range and rectangle", () => {
  const coordinates = discoveryCoordinates(feature(valid));
  const date = dayjs("2024-05-16");
  assert.equal(makeDiscoveryRequest(null, date, coordinates, true), null);
  assert.equal(makeDiscoveryRequest(date, dayjs("invalid"), coordinates, true), null);
  assert.equal(makeDiscoveryRequest(date, dayjs("2024-05-15"), coordinates, true), null);
  assert.equal(makeDiscoveryRequest(date, date, [], true), null);
});
