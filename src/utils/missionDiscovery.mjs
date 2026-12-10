import { fromLonLat } from "ol/proj.js";

// The drawing control produces one axis-aligned geographic rectangle.
// Reject invalid edits instead of querying a stale or different selection.
export function discoveryCoordinates(feature) {
  if (feature?.geometry?.type !== "Polygon" ||
      feature.geometry.coordinates.length !== 1) return [];
  const ring = feature.geometry.coordinates[0];
  if (!Array.isArray(ring) || ring.length !== 5 ||
      !ring.every(p => Array.isArray(p) && p.length === 2 &&
        p.every(Number.isFinite) && Math.abs(p[0]) <= 180 &&
        Math.abs(p[1]) <= 85.0511287798066)) return [];
  const [first, ...rest] = ring;
  if (first[0] !== ring[4][0] || first[1] !== ring[4][1]) return [];
  const corners = ring.slice(0, 4);
  if (new Set(corners.map(p => p[0])).size !== 2 ||
      new Set(corners.map(p => p[1])).size !== 2 ||
      new Set(corners.map(p => p.join(","))).size !== 4) return [];
  if (!rest.every((p, i) =>
      (p[0] === ring[i][0]) !== (p[1] === ring[i][1]))) return [];
  return [ring.map(coord => fromLonLat(coord))];
}

export function makeDiscoveryRequest(startDate, endDate, coordinates, atlasMode) {
  if (!startDate?.isValid() || !endDate?.isValid() ||
      !Array.isArray(coordinates) || coordinates.length !== 1) return null;
  const start = startDate.format("YYYY-MM-DD");
  const end = endDate.format("YYYY-MM-DD");
  if (start > end) return null;
  return {
    start_date: atlasMode ? start : startDate,
    end_date: atlasMode ? end : endDate,
    polygon_coordinates: coordinates,
  };
}
