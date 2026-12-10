import { createGrid, reorderGrid } from "./mapUtils.js";
import { booleanValid, kinks } from "@turf/turf";

export const MAX_PLOTS = 10000;
const coordinate = p => Array.isArray(p) && p.length === 2 &&
  p.every(Number.isFinite) && Math.abs(p[0]) <= 180 && Math.abs(p[1]) < 85.05112878;

export function validGridSettings(cols, rows, length, width, lengthAlley, widthAlley) {
  return Number.isSafeInteger(cols) && Number.isSafeInteger(rows) &&
    cols > 0 && rows > 0 && cols * rows <= MAX_PLOTS &&
    [length, width].every(v => Number.isFinite(v) && v > 0) &&
    [lengthAlley, widthAlley].every(v => Number.isFinite(v) && v >= 0) &&
    Number.isFinite(rows * length + (rows - 1) * lengthAlley) &&
    Number.isFinite(cols * width + (cols - 1) * widthAlley);
}

export function validBaseline(line) {
  return Array.isArray(line) && line.length === 2 && line.every(coordinate) &&
    (line[0][0] !== line[1][0] || line[0][1] !== line[1][1]) &&
    Math.abs(line[0][0] - line[1][0]) < 180;
}

// Preserve Hazel's local spherical metric construction and numbering.
// The baseline fixes the origin and direction, not the grid's dimensions.
export function makePlotGrid(line, cols, rows, length, width, lengthAlley, widthAlley, method, start) {
  if (!validBaseline(line) ||
      !validGridSettings(cols, rows, length, width, lengthAlley, widthAlley) ||
      !["dh", "st"].includes(method) || !["tl", "tr", "bl", "br"].includes(start)) {
    throw new Error("Invalid baseline or grid settings.");
  }
  const cells = reorderGrid(createGrid(line, cols, rows, length, width,
    lengthAlley, widthAlley), rows, cols, method, start);
  if (cells.some(ring => !ring.every(coordinate) ||
      new Set(ring.slice(0, 4).map(p => p.join(","))).size !== 4)) {
    throw new Error("Grid coordinates fall outside the supported map area.");
  }
  return { type: "FeatureCollection", features: cells.map((ring, i) => ({
    type: "Feature", id: "grid-cell-" + i,
    geometry: { type: "Polygon", coordinates: [ring] },
    properties: { id: "grid-cell-" + i, name: "Plot " + (i + 1), plot_num: i + 1 },
  })) };
}

export function normalizeImportedGrid(data) {
  if (data?.type !== "FeatureCollection" || data.crs != null ||
      !Array.isArray(data.features) || !data.features.length ||
      data.features.length > MAX_PLOTS) {
    throw new Error("Expected a WGS84 GeoJSON FeatureCollection with 1–10,000 plots.");
  }
  const ids = new Set(), numbers = new Set();
  const features = data.features.map((feature, i) => {
    const rings = feature?.geometry?.coordinates;
    if (feature?.type !== "Feature" || feature.geometry?.type !== "Polygon" ||
        !Array.isArray(rings) || !rings.length || !rings.every(ring =>
          Array.isArray(ring) && ring.length >= 4 && ring.every(coordinate) &&
          ring[0][0] === ring.at(-1)[0] && ring[0][1] === ring.at(-1)[1]) ||
        !booleanValid(feature) || kinks(feature).features.length) {
      throw new Error("Invalid WGS84 plot polygon at position " + (i + 1) + ".");
    }
    const p = feature.properties || {};
    const id = String(p.id ?? feature.id ?? ("grid-cell-" + i));
    const number = p.plot_num ?? (i + 1);
    if (!id || ids.has(id) || !Number.isSafeInteger(number) || number < 1 || numbers.has(number)) {
      throw new Error("Plot identities and numbers must be unique.");
    }
    ids.add(id); numbers.add(number);
    return { type: "Feature", id, geometry: feature.geometry, properties: {
      id, plot_num: number, name: typeof p.name === "string" ? p.name : "Plot " + number,
    }};
  });
  return { type: "FeatureCollection", features };
}

export function studyDates(planting, harvest) {
  const format = date => date?.isValid() ? date.format("YYYY-MM-DD") : null;
  return { planting_date: format(planting), harvest_date: format(harvest) };
}
