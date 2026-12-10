import { API_BASE_URL, TILER_BASE_URL } from "../../config/viewer";
import React, {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from "react";
import {
  Typography,
  Backdrop,
  CircularProgress,
} from "@mui/material";
import "../../styles/App.css";
import { saveAs } from "file-saver";
import mapboxgl from "mapbox-gl";
import "mapbox-gl/dist/mapbox-gl.css";

const PlotMap = forwardRef(({ apiOutput }, ref) => {

  const [isLoading, setIsLoading] = useState(false);
  const exporting = useRef(false);
  const [flightDetails] = useState(apiOutput["flight_details"] || {});

  useImperativeHandle(ref, () => ({
    exportPlotImages,
  }));

  const mapRef = useRef();
  const mapContainerRef = useRef();
  const featuresRef = useRef(apiOutput.features);
  const [mapError, setMapError] = useState("");
  useEffect(() => {
    featuresRef.current = apiOutput.features;
    mapRef.current?.getSource("grids")?.setData(apiOutput.features);
  }, [apiOutput.features]);

  useEffect(() => {
    if (!flightDetails?.flight_id) return;
    const controller = new AbortController();
    let map;
    setMapError("");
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
            type: "raster", tiles: [rasterBase + "/tiles/{z}/{x}/{y}.png"],
            tileSize: 256, minzoom: metadata.minzoom, maxzoom: metadata.maxzoom,
            bounds: metadata.geographic_bounds,
          });
          map.addLayer({ id: "cog-layer", type: "raster", source: "cog-source",
            paint: { "raster-opacity": 1, "raster-resampling": "linear" } });
          map.addSource("grids", { type: "geojson", data: featuresRef.current });
          map.addLayer({ id: "grid-layer", type: "line", source: "grids",
            paint: { "line-color": "white", "line-width": 2 } });
          map.addLayer({ id: "grids-labels", type: "symbol", source: "grids",
            layout: { "text-field": ["get", "name"], "text-size": 12,
              "text-anchor": "center" },
            paint: { "text-color": "#ffffff" } });
          map.setMaxZoom(metadata.maxzoom);
          map.fitBounds(metadata.geographic_bounds, { padding: 50, duration: 0 });
          map.setMinZoom(Math.min(map.getZoom(), metadata.minzoom));
        } catch (error) {
          if (!controller.signal.aborted) setMapError("Unable to load the published plot map.");
        }
      });
    } catch {
      setMapError("Unable to initialize the plot map.");
    }
    return () => {
      controller.abort();
      if (map) map.remove();
      mapRef.current = undefined;
    };
  }, [flightDetails]);

  const exportPlotImages = async () => {
    if (exporting.current || !apiOutput.features?.features.length) return;
    exporting.current = true;

    try {
      setIsLoading(true);

      const response = await fetch(`${API_BASE_URL}/export-images`, {
        method: "POST",
        credentials: "same-origin",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          flight_id: apiOutput.flight_details.flight_id,
          features: apiOutput.features.features.map(f => ({
            type: f.type, id: f.id, geometry: f.geometry,
            properties: { id: f.properties.id, name: f.properties.name, plot_num: f.properties.plot_num },
          })),
        }),
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(errorData.error || errorData.message || `HTTP ${response.status}`);
      }

      if (!response.headers.get("Content-Type")?.includes("application/zip")) {
        throw new Error("Unexpected image archive response");
      }
      const blob = await response.blob();
      saveAs(blob, "plot_images.zip");
    } catch (error) {
      alert("Error in exporting images " + error);
    } finally {
      exporting.current = false;
      setIsLoading(false);
    }
  };

  return (
    <React.Fragment>
      {mapError && <Typography role="alert" color="error">{mapError}</Typography>}
      <div
        id="map-container"
        ref={mapContainerRef}
        style={{ width: "100%", height: "calc(100vh - 159px)" }}
      />

      <Backdrop
        sx={{
          color: "#ffffff",
          zIndex: (theme) => theme.zIndex.drawer + 1,
          display: "flex",
          flexDirection: "column",
          gap: 2,
        }}
        open={isLoading}
      >
        <CircularProgress color="inherit" />
        <Typography variant="h6">
          Please wait while the data is being exported...
        </Typography>
      </Backdrop>
    </React.Fragment>
  );
});

export default PlotMap;
