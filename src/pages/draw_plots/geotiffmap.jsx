import { TILER_BASE_URL } from "../../config/viewer";
import React, { useEffect, useRef, useState } from "react";
import { Box, Typography } from "@mui/material";
import "../../styles/App.css";
import mapboxgl from "mapbox-gl";
import "mapbox-gl/dist/mapbox-gl.css";
import MapboxDraw from "@mapbox/mapbox-gl-draw";
import "@mapbox/mapbox-gl-draw/dist/mapbox-gl-draw.css";
import { makePlotGrid, validBaseline } from "../../utils/plotGrid.mjs";
import { CustomControl } from "../../components/MapControls";
import SelectPolygonsMode from "../../components/SelectPolygonsMode";

const GeoTIFFMap = ({
  gridCols, gridRows, plotLength, plotWidth, lengthAlleywaySize,
  widthAlleywaySize, flightDetails, walkPattern, walkStartLocation,
  setCoordinateFeatures, uploadedGeojson,
}) => {
  const mapRef = useRef(null);
  const mapContainerRef = useRef(null);
  const drawRef = useRef(null);
  const [baseline, setBaseline] = useState(null);
  const [ready, setReady] = useState(false);
  const [mapError, setMapError] = useState("");
  const [gridError, setGridError] = useState("");

  // The draw collection is the authoritative geometry, not its highlighting.
  const publish = () => {
    const collection = drawRef.current.getAll();
    const plots = { type: "FeatureCollection", features: collection.features
      .filter(feature => feature.geometry.type === "Polygon" &&
        feature.properties?.name !== "selection-rectangle") };
    setCoordinateFeatures(plots);
    mapRef.current.getSource("grid-labels")?.setData(plots);
  };

  useEffect(() => {
    if (!flightDetails?.flight_id) return;
    const controller = new AbortController();
    let map;
    setReady(false);
    setBaseline(null);
    setMapError("");
    setGridError("");
    setCoordinateFeatures({ type: "FeatureCollection", features: [] });
    const rasterBase = TILER_BASE_URL + "/flights/" +
      encodeURIComponent(flightDetails.flight_id) + "/orthophoto";
    try {
      mapboxgl.accessToken = import.meta.env.VITE_MAPBOX_ACCESS_TOKEN;
      map = new mapboxgl.Map({
        container: mapContainerRef.current,
        style: { version: 8, sources: {}, layers: [],
          glyphs: "mapbox://fonts/mapbox/{fontstack}/{range}.pbf" },
        pitchWithRotate: false,
        renderWorldCopies: false,
      });
      mapRef.current = map;
      map.addControl(new mapboxgl.NavigationControl(), "top-left");
      map.on("load", async () => {
        try {
          const response = await fetch(rasterBase + "/metadata", {
            signal: controller.signal, credentials: "same-origin",
          });
          if (!response.ok) throw new Error("Orthophoto metadata unavailable");
          const metadata = await response.json();
          if (controller.signal.aborted) return;
          map.addSource("cog-source", {
            type: "raster",
            tiles: [rasterBase + "/tiles/{z}/{x}/{y}.png"],
            tileSize: 256, minzoom: metadata.minzoom, maxzoom: metadata.maxzoom,
            bounds: metadata.geographic_bounds,
          });
          map.addLayer({ id: "cog-layer", type: "raster", source: "cog-source",
            paint: { "raster-opacity": 1, "raster-resampling": "linear" } });
          map.setMaxZoom(metadata.maxzoom);
          map.fitBounds(metadata.geographic_bounds, { padding: 50, duration: 0 });
          map.setMinZoom(Math.min(map.getZoom(), metadata.minzoom));
          map.addSource("grid-labels", { type: "geojson",
            data: { type: "FeatureCollection", features: [] } });
          map.addLayer({ id: "grid-text", type: "symbol", source: "grid-labels",
            layout: { "text-field": ["get", "name"], "text-size": 12,
              "text-anchor": "center" },
            paint: { "text-color": "#ffffff" } });
          const draw = new MapboxDraw({
            displayControlsDefault: false,
            controls: { line_string: true, trash: true },
            modes: { ...MapboxDraw.modes, select_polygons: SelectPolygonsMode },
          });
          drawRef.current = draw;
          map.addControl(draw);
          // Match Hazel: plot labels render above the Draw polygon fills.
          map.moveLayer("grid-text");
          map.addControl(new CustomControl(() =>
            draw.changeMode("select_polygons"), "Select plots"));
          map.addControl(new mapboxgl.FullscreenControl());
          map.on("draw.create", event => {
            const feature = event.features[0];
            if (feature?.geometry?.type !== "LineString" ||
                !validBaseline(feature.geometry.coordinates)) {
              if (feature?.id != null) draw.delete(feature.id);
              setGridError("Draw a baseline using exactly two distinct points.");
              return;
            }
            setGridError("");
            draw.delete(feature.id);
            setBaseline(feature.geometry.coordinates);
          });
          const onEdit = () => {
            // Do not silently resurrect deleted or manually edited plots.
            setBaseline(null);
            publish();
          };
          map.on("draw.update", onEdit);
          map.on("draw.delete", onEdit);
          setReady(true);
        } catch (error) {
          if (!controller.signal.aborted) setMapError("Unable to load the published orthophoto or drawing controls.");
        }
      });
    } catch {
      setMapError("Unable to initialize the grid map.");
    }
    return () => {
      controller.abort();
      if (map) map.remove();
      mapRef.current = null;
      drawRef.current = null;
    };
  }, [flightDetails, setCoordinateFeatures]);

  useEffect(() => {
    if (!ready || !baseline || !drawRef.current) return;
    try {
      const grid = makePlotGrid(baseline, gridCols, gridRows, plotLength,
        plotWidth, lengthAlleywaySize, widthAlleywaySize, walkPattern, walkStartLocation);
      drawRef.current.set(grid);
      setGridError("");
    } catch (error) {
      drawRef.current.deleteAll();
      setGridError(error.message || "Unable to create grid.");
    }
    publish();
  }, [ready, baseline, gridCols, gridRows, plotLength, plotWidth,
      lengthAlleywaySize, widthAlleywaySize, walkPattern, walkStartLocation]);

  useEffect(() => {
    if (!ready || !uploadedGeojson || !drawRef.current) return;
    setBaseline(null);
    drawRef.current.set(uploadedGeojson);
    setGridError("");
    publish();
  }, [ready, uploadedGeojson]);

  return (
    <Box sx={{ width: "100%", height: "100%", display: "flex",
      flexDirection: "column", position: "relative" }}>
      {(mapError || gridError) && <Typography role="alert" color="error"
        sx={{ position: "absolute", top: 8, left: "15%", zIndex: 10, bgcolor: "white", p: 1 }}>
        {mapError || gridError}
      </Typography>}
      <div id="map-container" ref={mapContainerRef}
        style={{ width: "100%", height: "calc(100vh - 159px)" }} />
    </Box>
  );
};

export default GeoTIFFMap;
