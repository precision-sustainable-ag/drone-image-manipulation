import { test } from "node:test";
import assert from "node:assert/strict";
import { resolveViewerUrls } from "../src/utils/viewerUrls.mjs";

test("root deployment uses same-origin API and tiler", () => {
  assert.deepEqual(resolveViewerUrls("http://localhost:5173/#/explore"), {
    appBase: "http://localhost:5173/",
    apiBase: "http://localhost:5173",
    tilerBase: "http://localhost:5173/tiler",
  });
});

test("OOD routes retain the application prefix", () => {
  const root = "https://ood.example.org/rnode/compute-1/34567/";
  for (const route of ["", "#/", "#/explore", "#/draw-plots", "#/plot-features", "#/feedback"]) {
    assert.deepEqual(resolveViewerUrls(root + route), {
      appBase: root,
      apiBase: root.slice(0, -1),
      tilerBase: root + "tiler",
    });
  }
});

test("another OOD host and port work without rebuilding", () => {
  const root = "https://ood.example.org/rnode/compute-2/45678/";
  assert.equal(resolveViewerUrls(root + "?session=example#/feedback").tilerBase, root + "tiler");
});

test("Passenger-style mount is also preserved", () => {
  const root = "https://ood.example.org/pun/dev/viewer/";
  assert.equal(resolveViewerUrls(root + "#/explore").apiBase, root.slice(0, -1));
});

test("independent development can override either service", () => {
  const root = "http://localhost:5173/";
  assert.deepEqual(resolveViewerUrls(root, {
    apiUrl: "http://localhost:5000/",
    tilerUrl: "http://localhost:8000///",
  }), {
    appBase: root,
    apiBase: "http://localhost:5000",
    tilerBase: "http://localhost:8000",
  });
  assert.equal(resolveViewerUrls(root, { apiUrl: "http://localhost:5000" }).tilerBase, root + "tiler");
});

test("relative overrides resolve within the mount", () => {
  const root = "https://ood.example.org/rnode/compute-1/34567/";
  assert.equal(resolveViewerUrls(root, { apiUrl: "./api/" }).apiBase, root + "api");
  assert.equal(resolveViewerUrls(root, { tilerUrl: "/custom-tiler/" }).tilerBase, "https://ood.example.org/custom-tiler");
});

test("empty overrides retain defaults", () => {
  const root = "http://localhost:5173/";
  assert.equal(resolveViewerUrls(root, { apiUrl: " " }).apiBase, "http://localhost:5173");
});

test("noncanonical entry URLs and invalid service bases are rejected", () => {
  assert.throws(() => resolveViewerUrls("https://ood.example.org/rnode/compute-1/34567"), /end with a slash/);
  assert.throws(() => resolveViewerUrls("http://localhost:5173/", { apiUrl: "ftp://example.org/" }), /HTTP/);
  assert.throws(() => resolveViewerUrls("http://localhost:5173/", { tilerUrl: "./tiler?x=1" }), /query or fragment/);
});
