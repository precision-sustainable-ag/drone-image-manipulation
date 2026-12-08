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
