import LineString from "ol/geom/LineString.js";
import { getLength } from "ol/sphere.js";

// Horizontal great-circle distance, not Web Mercator planar distance or
// terrain-following distance. OpenLayers uses a mean-radius Earth sphere.
export function distanceMeters(line, projection) {
  return getLength(line, { projection });
}

export function formatDistance(meters) {
  if (!Number.isFinite(meters) || meters < 0) return "Unavailable";
  return meters >= 1000
    ? `${(meters / 1000).toFixed(3)} km`
    : `${meters.toFixed(1)} m`;
}


// Coordinates are in the map projection and never stored as screen pixels.
export function initialMeasurement() {
  return { phase: "idle", start: null, end: null, meters: null };
}

export function updateMeasurement(state, action, projection) {
  if (action.type === "clear") return initialMeasurement();
  if (action.type === "start") {
    if (state.phase === "armed" || state.phase === "drawing") return state;
    return { ...initialMeasurement(), phase: "armed" };
  }
  if (action.type === "hide-preview" && state.phase === "drawing") {
    if (state.end === null) return state;
    return { ...state, end: null, meters: null };
  }
  if (action.type !== "select" && action.type !== "preview") return state;
  const coordinate = action.coordinate;
  if (!Array.isArray(coordinate) || coordinate.length < 2 ||
      !coordinate.slice(0, 2).every(Number.isFinite)) return state;
  const point = coordinate.slice(0, 2);
  if (state.phase === "armed" && action.type === "select") {
    return { phase: "drawing", start: point, end: point.slice(), meters: 0 };
  }
  if (state.phase !== "drawing") return state;
  const complete = action.type === "select";
  if (!complete && state.end && state.end[0] === point[0] &&
      state.end[1] === point[1]) return state;
  const meters = distanceMeters(new LineString([state.start, point]), projection);
  return { ...state, phase: complete ? "complete" : "drawing", end: point, meters };
}
