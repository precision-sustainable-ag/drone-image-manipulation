import { test } from "node:test";
import assert from "node:assert/strict";
import Observable from "ol/Observable.js";
import { attachDistanceMeasurement } from "../src/utils/distanceMeasurementInteraction.mjs";

function fixture(t) {
  const map = new Observable();
  const viewport = new EventTarget();
  const target = { style: {}, focus() {} };
  let layer;
  let state;
  let offset = 0;
  Object.assign(map, {
    getView: () => ({ getProjection: () => "EPSG:3857" }),
    getViewport: () => viewport,
    getSize: () => [500, 500],
    getCoordinateFromPixel: (pixel) => [pixel[0] + offset, pixel[1]],
    getPixelFromCoordinate: (coordinate) => [coordinate[0] - offset, coordinate[1]],
    addLayer: (value) => { layer = value; },
    removeLayer: (value) => { assert.equal(value, layer); layer = null; },
  });
  const controller = attachDistanceMeasurement(map, target, (next) => { state = next; });
  t.after(() => controller.dispose());
  const click = (coordinate, originalEvent = { button: 0 }) =>
    map.dispatchEvent({ type: "singleclick", coordinate, originalEvent });
  const move = (pixel, dragging = false) =>
    map.dispatchEvent({ type: "pointermove", pixel, dragging });
  return {
    map, viewport, target, controller, click, move,
    state: () => state,
    source: () => layer.getSource(),
    styles: () => layer.getStyleFunction()(layer.getSource().getFeatures()[0], 1),
    navigate: (value) => { offset = value; map.dispatchEvent("moveend"); },
  };
}

test("drag and navigation preserve the starting coordinate and refresh the live endpoint", (t) => {
  const f = fixture(t);
  f.controller.start();
  assert.equal(f.target.style.cursor, "crosshair");
  f.click([20, 30], { button: 0, shiftKey: true });
  assert.equal(f.state().phase, "armed");
  f.click([20, 30]);
  f.move([80, 90]);
  assert.equal(f.state().phase, "drawing");
  assert.deepEqual(f.state().start, [20, 30]);
  assert.deepEqual(f.state().end, [80, 90]);
  f.move([100, 110], true);
  assert.deepEqual(f.state().end, [80, 90]);
  f.map.dispatchEvent({ type: "pointerdrag", pixel: [110, 120] });
  f.navigate(200);
  assert.equal(f.state().phase, "drawing");
  assert.deepEqual(f.state().start, [20, 30]);
  assert.deepEqual(f.state().end, [310, 120]);
  f.click([310, 120]);
  assert.equal(f.state().phase, "complete");
  assert.equal(f.target.style.cursor, "");
  f.navigate(400);
  assert.deepEqual(f.state().end, [310, 120]);
});

test("provisional label follows the endpoint and completed label moves to the midpoint", (t) => {
  const f = fixture(t);
  f.controller.start();
  f.click([20, 30]);
  f.move([80, 90]);
  let styles = f.styles();
  assert.deepEqual(styles[0].getStroke().getLineDash(), [9, 6]);
  let label = styles.at(-1);
  assert.deepEqual(label.getGeometry().getCoordinates(), [80, 90]);
  assert.match(label.getText().getText(), / m$/);
  f.click([80, 90]);
  styles = f.styles();
  assert.equal(styles[0].getStroke().getLineDash(), null);
  label = styles.at(-1);
  assert.deepEqual(label.getGeometry().getCoordinates(), [50, 60]);
});

test("pointer exit, cancellation, clearing and restarting remove transient geometry", (t) => {
  const f = fixture(t);
  f.controller.start();
  f.click([20, 30]);
  f.move([80, 90]);
  f.viewport.dispatchEvent(new Event("pointerleave"));
  assert.equal(f.state().meters, null);
  assert.equal(f.source().getFeatures()[0].getGeometry().getType(), "Point");
  f.controller.clear();
  assert.equal(f.state().phase, "idle");
  assert.equal(f.source().getFeatures().length, 0);
  assert.equal(f.target.style.cursor, "");
  f.controller.start();
  f.click([20, 30]);
  f.click([80, 90]);
  f.controller.start();
  assert.equal(f.state().phase, "armed");
  assert.equal(f.source().getFeatures().length, 0);
});
