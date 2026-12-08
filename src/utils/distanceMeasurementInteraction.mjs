import Feature from "ol/Feature.js";
import LineString from "ol/geom/LineString.js";
import MultiPoint from "ol/geom/MultiPoint.js";
import Point from "ol/geom/Point.js";
import VectorLayer from "ol/layer/Vector.js";
import VectorSource from "ol/source/Vector.js";
import { Style, Stroke, Fill, Circle as CircleStyle, Text } from "ol/style.js";
import { unByKey } from "ol/Observable.js";
import { noModifierKeys } from "ol/events/condition.js";
import { formatDistance, initialMeasurement, updateMeasurement } from "./mapMeasurement.mjs";

// Keep OpenLayers' native pan, zoom and box-zoom interactions enabled.
// Only its singleclick event (not pointerup) selects measurement endpoints.
export function attachDistanceMeasurement(map, target, onChange) {
  const projection = map.getView().getProjection();
  const source = new VectorSource({ wrapX: false });
  const feature = new Feature();
  const lineStyle = (provisional) => {
    const dash = provisional ? [9, 6] : undefined;
    return [
      new Style({ stroke: new Stroke({ color: "#202020", width: 6, lineDash: dash }) }),
      new Style({ stroke: new Stroke({ color: "#ffe34d", width: 3, lineDash: dash }) }),
    ];
  };
  const markerStyle = new Style({
    geometry: (item) => {
      const geometry = item.getGeometry();
      return geometry.getType() === "LineString"
        ? new MultiPoint(geometry.getCoordinates()) : geometry;
    },
    image: new CircleStyle({
      radius: 5, fill: new Fill({ color: "#ffe34d" }),
      stroke: new Stroke({ color: "#202020", width: 2 }),
    }),
  });
  const solid = lineStyle(false);
  const dashed = lineStyle(true);
  let state = initialMeasurement();
  let pointerPixel = null;
  let disposed = false;

  const layer = new VectorLayer({
    source,
    updateWhileAnimating: true,
    updateWhileInteracting: true,
    style: (item) => {
      const geometry = item.getGeometry();
      if (!geometry) return [];
      if (geometry.getType() !== "LineString") return [markerStyle];

      const provisional = state.phase === "drawing";
      const coordinate = provisional
        ? geometry.getLastCoordinate() : geometry.getCoordinateAt(0.5);
      const pixel = map.getPixelFromCoordinate(coordinate);
      const size = map.getSize();
      const flipX = provisional && pixel && size && size[0] - pixel[0] < 100;
      const flipY = pixel && pixel[1] < 30;
      const label = new Style({
        geometry: new Point(coordinate),
        text: new Text({
          text: formatDistance(state.meters),
          font: "600 13px sans-serif",
          fill: new Fill({ color: "#ffffff" }),
          backgroundFill: new Fill({ color: "#202020" }),
          padding: [4, 6, 4, 6],
          textAlign: provisional ? (flipX ? "right" : "left") : "center",
          textBaseline: "middle",
          offsetX: provisional ? (flipX ? -14 : 14) : 0,
          offsetY: flipY ? 20 : -20,
          overflow: true,
        }),
        zIndex: 10,
      });
      return [...(provisional ? dashed : solid), markerStyle, label];
    },
  });
  map.addLayer(layer);

  function dispatch(action) {
    if (disposed) return;
    const next = updateMeasurement(state, action, projection);
    if (next === state) return;
    state = next;
    if (!state.start) {
      source.clear();
      feature.setGeometry(undefined);
    } else {
      feature.setGeometry(state.end
        ? new LineString([state.start, state.end]) : new Point(state.start));
      if (!source.hasFeature(feature)) source.addFeature(feature);
    }
    target.style.cursor = active() ? "crosshair" : "";
    onChange(state);
  }

  function active() {
    return state.phase === "armed" || state.phase === "drawing";
  }

  function refreshPreview() {
    if (state.phase !== "drawing" || !pointerPixel) return;
    const size = map.getSize();
    if (!size || pointerPixel[0] < 0 || pointerPixel[1] < 0 ||
        pointerPixel[0] >= size[0] || pointerPixel[1] >= size[1]) return;
    const coordinate = map.getCoordinateFromPixel(pointerPixel);
    if (coordinate) dispatch({ type: "preview", coordinate });
  }

  const keys = [
    map.on("singleclick", (event) => {
      if (!active() || !noModifierKeys(event) ||
          (event.originalEvent.button != null && event.originalEvent.button !== 0)) return;
      dispatch({ type: "select", coordinate: event.coordinate });
      // A singleclick is delayed to distinguish a doubleclick. Use the
      // latest cursor position for the preview, not the earlier click pixel.
      refreshPreview();
    }),
    map.on("pointermove", (event) => {
      pointerPixel = event.pixel.slice();
      if (!event.dragging) refreshPreview();
    }),
    map.on("pointerdrag", (event) => {
      pointerPixel = event.pixel.slice();
    }),
    // Reproject the stationary cursor during and after navigation. The
    // state reducer ignores unchanged coordinates, avoiding a render loop.
    map.on("postrender", refreshPreview),
    map.on("moveend", refreshPreview),
  ];

  const viewport = map.getViewport();
  const leave = () => {
    pointerPixel = null;
    dispatch({ type: "hide-preview" });
  };
  viewport.addEventListener("pointerleave", leave);

  return {
    start() {
      if (active()) return;
      pointerPixel = null;
      dispatch({ type: "start" });
      target.focus({ preventScroll: true });
    },
    clear() {
      pointerPixel = null;
      dispatch({ type: "clear" });
    },
    active,
    dispose() {
      disposed = true;
      unByKey(keys);
      viewport.removeEventListener("pointerleave", leave);
      source.clear();
      map.removeLayer(layer);
      target.style.cursor = "";
    },
  };
}
