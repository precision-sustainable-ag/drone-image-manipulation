import { API_BASE_URL, TILER_BASE_URL } from "../../config/viewer";
import { useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { Box, Button, Divider, Typography } from "@mui/material";
import "../../styles/App.css";
import FlightList from "./flight_list";
import FlightFilters from './flight_filters';
import Header from "../../components/Header";
import Footer from "../../components/Footer";
import mapboxgl from "mapbox-gl";
import "mapbox-gl/dist/mapbox-gl.css";
import OlMap from "ol/Map.js";
import View from "ol/View.js";
import TileLayer from "ol/layer/Tile.js";
import XYZ from "ol/source/XYZ.js";
import { createXYZ } from "ol/tilegrid.js";
import { transformExtent } from "ol/proj.js";
import { intersects } from "ol/extent.js";
import ScaleLine from "ol/control/ScaleLine.js";
import { initialMeasurement, formatDistance } from "../../utils/mapMeasurement.mjs";
import { attachDistanceMeasurement } from "../../utils/distanceMeasurementInteraction.mjs";
import "ol/ol.css";

const demoMode = import.meta.env.VITE_ATLAS_VIEWER_DEMO === "true";

function Explore() {
  const { state } = useLocation();
  const navigate = useNavigate();
  const mapRef = useRef();
  const mapContainerRef = useRef();
  const scaleTargetRef = useRef(null);
  const resetViewRef = useRef(null);
  const [mapReady, setMapReady] = useState(false);
  const measurementRef = useRef(null);
  const [measurement, setMeasurement] = useState(initialMeasurement);
  const measuring = measurement.phase === "armed" || measurement.phase === "drawing";
  const distance = measurement.meters;

  // const INITIAL_CENTER = [-78.99, 35.43];
  // const INITIAL_ZOOM = 7;
  const [catalog, setCatalog] = useState(null);
  const [catalogError, setCatalogError] = useState("");
  const flightList = useMemo(() => {
    return Object.values(state || catalog || {});
  }, [state, catalog]);

  useEffect(() => {
    if (!demoMode || state) return;
    const controller = new AbortController();
    (async () => {
      try {
        const response = await fetch(API_BASE_URL + "/flight-list", {
          signal: controller.signal,
          credentials: "same-origin",
        });
        if (!response.ok) throw new Error("HTTP " + response.status);
        const data = await response.json();
        if (controller.signal.aborted) return;
        setCatalog(data.flights || {});
        if (!Object.keys(data.flights || {}).length) {
          setCatalogError("No published flights are available.");
        }
      } catch (error) {
        if (!controller.signal.aborted) {
          setCatalogError("Unable to load published flights. " + error.message);
        }
      }
    })();
    return () => controller.abort();
  }, [state]);
  const [flightDetails, setFlightDetails] = useState("");
  const [mapError, setMapError] = useState("");
  const [filteredFlights, setFilteredFlights] = useState(flightList);

  const handleFlightDetailsUpdate = (newFlightDetails) => {
    setMapError("");
    if (newFlightDetails !== flightDetails) setMapReady(false);
    setFlightDetails(newFlightDetails);
  };

  useEffect(() => {
    if (demoMode) {
      setMapReady(false);
      setMeasurement(initialMeasurement());
    }
    if (!flightDetails) return;

    if (demoMode && flightDetails.view_only) {
      const controller = new AbortController();
      const rasterBase = `${TILER_BASE_URL}/flights/${encodeURIComponent(flightDetails.flight_id)}/orthophoto`;
      let map;
      let resetOnKey;
      let measurementController;
      const target = mapContainerRef.current;
      (async () => {
        try {
          const response = await fetch(rasterBase + "/metadata", {
            signal: controller.signal,
            credentials: "same-origin",
          });
          if (!response.ok) throw new Error("HTTP " + response.status);
          const metadata = await response.json();
          if (controller.signal.aborted) return;
          const extent = transformExtent(metadata.geographic_bounds,
            "EPSG:4326", "EPSG:3857");
          const grid = createXYZ({
            minZoom: metadata.minzoom,
            maxZoom: metadata.maxzoom,
            tileSize: 256,
          });
          const source = new XYZ({
            tileGrid: grid,
            wrapX: false,
            tileUrlFunction: (coord) => {
              if (!coord || !intersects(grid.getTileCoordExtent(coord), extent)) {
                return undefined;
              }
              return `${rasterBase}/tiles/${coord[0]}/${coord[1]}/${coord[2]}.png`;
            },
          });
          const view = new View({
            projection: "EPSG:3857",
            maxZoom: metadata.maxzoom,
            minZoom: Math.max(0, metadata.minzoom - 2),
          });
          map = new OlMap({
            target,
            layers: [new TileLayer({ source, extent })],
            view,
          });
          const resetView = () => {
            measurementController?.clear();
            view.cancelAnimations();
            view.setRotation(0);
            map.updateSize();
            view.fit(extent, {
              padding: [40, 40, 40, 40],
              maxZoom: metadata.maxzoom,
            });
          };

          map.addControl(new ScaleLine({
            target: scaleTargetRef.current,
            units: "metric",
            minWidth: 100,
          }));
          resetViewRef.current = resetView;

          measurementController = attachDistanceMeasurement(map, target, setMeasurement);
          measurementRef.current = measurementController;

          // Preserve Ctrl/Cmd+0 for the browser's own page zoom.
          // Unmodified 0 resets the map only when its container has focus.
          resetOnKey = (event) => {
            if (event.key === "Escape" && measurementController.active()) {
              event.preventDefault();
              measurementRef.current?.clear();
              return;
            }
            if (event.key === "0" && !event.ctrlKey && !event.metaKey &&
                !event.altKey && !event.shiftKey && event.target === target) {
              event.preventDefault();
              resetView();
            }
          };
          target.addEventListener("keydown", resetOnKey);
          resetView();
          setMapReady(true);
        } catch (error) {
          if (!controller.signal.aborted) {
            setMapError("Unable to load the published orthophoto. " + error.message);
          }
        }
      })();
      return () => {
        controller.abort();
        resetViewRef.current = null;
        measurementRef.current = null;
        measurementController?.dispose();
        if (resetOnKey) target.removeEventListener("keydown", resetOnKey);
        if (map) {
          // External controls must be detached before disposing the map.
          map.getControls().clear();
          map.setTarget(undefined);
          map.dispose();
        }
      };
    }

    mapboxgl.accessToken = import.meta.env.VITE_MAPBOX_ACCESS_TOKEN;

    mapRef.current = new mapboxgl.Map({
      container: mapContainerRef.current,
      // center: INITIAL_CENTER,
      // zoom: INITIAL_ZOOM,
      // style: "mapbox://styles/mapbox/satellite-streets-v12",
      style: {
        version: 8,
        sources: {},
        layers: [],
      },
    });
    mapRef.current.addControl(new mapboxgl.NavigationControl(), "top-left");

    const map = mapRef.current;
    const controller = new AbortController();
    const rasterBase = `${TILER_BASE_URL}/flights/${encodeURIComponent(flightDetails.flight_id)}/orthophoto`;

    map.on("load", async () => {
      try {
        const response = await fetch(`${rasterBase}/metadata`, {
          signal: controller.signal,
        });
        if (!response.ok) {
          throw new Error("Orthophoto metadata unavailable");
        }
        const metadata = await response.json();
        if (controller.signal.aborted) return;

        map.addSource("cog-source", {
          type: "raster",
          tiles: [`${rasterBase}/tiles/{z}/{x}/{y}.png`],
          tileSize: 256,
          minzoom: metadata.minzoom,
          maxzoom: metadata.maxzoom,
          bounds: metadata.geographic_bounds,
        });

        map.addLayer({
          id: "cog-layer",
          type: "raster",
          source: "cog-source",
          paint: {
            "raster-opacity": 1,
            "raster-resampling": "linear",
          },
        });

        map.setMaxZoom(metadata.maxzoom);
        map.fitBounds(metadata.geographic_bounds, {
          padding: 50,
          duration: 0,
        });
        map.setMinZoom(Math.min(map.getZoom(), metadata.minzoom));
      } catch (error) {
        if (!controller.signal.aborted) {
          setMapError("Unable to load the published orthophoto.");
        }
      }
    });

    return () => {
      controller.abort();
      map.remove();
    };
  }, [flightDetails]);

  return (
    <Box
      style={{
        display: "flex",
        flexDirection: "column",
        minHeight: "100vh",
      }}
    >
     <Header showHelp={false} />

      <Box
        component="main"
        sx={{
          flexGrow: 1,
          mt: "100px",
          mb: "59px",
          display: "flex",
          overflow: "hidden",
          minHeight: 0,
        }}
      >
        <Box
          sx={{
            width: "30%",
            backgroundColor: "rgba(240,247,235,.5)",
            display: "flex",
            flexDirection: "column",
            overflow: demoMode ? "auto" : "hidden",
            height: "calc(100vh - 111px)",
          }}
        >
          <Typography
            variant="h5"
            align="center"
            sx={{
              position: "sticky",
              top: 0,
              zIndex: 10,
              pt: 1,
            }}
          >
            Flights
          </Typography>

          {catalogError && <Typography role="alert" sx={{ p: 2 }}>{catalogError}</Typography>}

          <FlightFilters
            flightList={flightList}
            setFilteredFlights={setFilteredFlights}
          />
          
          <Box
            sx={{
              overflowY: demoMode ? "visible" : "auto",
              flexGrow: demoMode ? 0 : 1,
              px: 1,
            }}
          >
            <FlightList
              sendData={handleFlightDetailsUpdate}
              flightList={filteredFlights}
            />
          </Box>

          {demoMode && (
            <Box component="section" aria-labelledby="map-controls-heading"
              sx={{ px: 2, py: 2, flexShrink: 0 }}>
              <Divider sx={{ mb: 2 }} />
              <Typography id="map-controls-heading" variant="h6" gutterBottom>
                Map controls
              </Typography>
              <Button fullWidth variant="contained" disabled={!mapReady}
                onClick={() => resetViewRef.current?.()}
                aria-keyshortcuts="0"
                title="Fit the complete orthophoto and clear temporary measurements. Press 0 when the map has focus."
                sx={{ justifyContent: "space-between", textTransform: "none",
                  bgcolor: "#516B42", "&:hover": { bgcolor: "#405535" } }}>
                Reset view
                <Box component="kbd" aria-hidden="true" sx={{ fontFamily: "inherit",
                  fontSize: "0.8rem", border: "1px solid currentColor",
                  borderRadius: 1, px: 0.75, ml: 1 }}>0</Box>
              </Button>
              <Typography variant="body2" sx={{ mt: 2, fontWeight: 600 }}>
                Map scale
              </Typography>
              <Box ref={scaleTargetRef} sx={{ minHeight: 32, mt: 0.5,
                "& .ol-scale-line": { position: "static", display: "inline-block",
                  backgroundColor: "#516B42", padding: "4px 8px" },
                "& .ol-scale-line-inner": { fontSize: "14px", color: "#fff",
                  borderColor: "#fff" } }} />
              {!mapReady && <Typography variant="caption" color="text.secondary">
                Select a flight to enable map controls.
              </Typography>}
              <Divider sx={{ my: 2 }} />
              <Typography variant="body2" sx={{ fontWeight: 600 }} id="measurement-heading">
                Measurements
              </Typography>
              <Box sx={{ display: "flex", gap: 1, mt: 1 }}>
                <Button variant={measuring ? "contained" : "outlined"}
                  disabled={!mapReady || measuring}
                  aria-pressed={measuring}
                  onClick={() => measurementRef.current?.start()}
                  sx={{ flex: 2, textTransform: "none", color: "#405535",
                    borderColor: "#516B42",
                    ...(measuring ? { "&.Mui-disabled": {
                      bgcolor: "#516B42", color: "#fff",
                    } } : {}) }}>
                  Measure distance
                </Button>
                <Button variant="outlined" disabled={!mapReady || measurement.phase === "idle"}
                  onClick={() => measurementRef.current?.clear()}
                  sx={{ flex: 1, textTransform: "none", color: "#405535", borderColor: "#516B42" }}>
                  {measurement.phase === "complete" ? "Clear" : "Cancel"}
                </Button>
              </Box>
              <Typography variant="caption" component="div" sx={{ mt: 1, minHeight: "2.8em" }}>
                {measurement.phase === "armed" ? "Click the starting point on the map."
                  : measurement.phase === "drawing" ? "Move to preview; click to finish. Pan or zoom as needed. Esc cancels."
                  : measurement.phase === "complete" ? "Start another measurement or clear this one."
                  : "Measure the horizontal distance between two points."}
              </Typography>
              <Box sx={{ mt: 1 }}>
                <Typography variant="caption" component="div" color="text.secondary">
                  {measurement.phase === "drawing" ? "Live distance"
                    : measurement.phase === "complete" ? "Measured distance" : "Distance"}
                </Typography>
                <Typography variant="h6" component="div" sx={{ fontVariantNumeric: "tabular-nums" }}
                  aria-live={measurement.phase === "complete" ? "polite" : "off"}>
                  {distance === null ? "—" : formatDistance(distance)}
                </Typography>
                <Typography variant="caption" component="div" color="text.secondary">
                  Approximate spherical ground distance; elevation excluded.
                </Typography>
              </Box>
              <Typography variant="body2" sx={{ mt: 2, fontWeight: 600 }}>
                Navigation
              </Typography>
              <Box component="ul" sx={{ pl: 2.5, mt: 0.5, mb: 0, fontSize: "0.875rem",
                "& li": { mb: 0.5 } }}>
                <li>Scroll or + / − to zoom</li>
                <li>Drag to pan</li>
                <li>Shift + drag to zoom into an area</li>
                <li>Press 0 when the map has focus to reset and clear</li>
              </Box>
            </Box>
          )}
        </Box>

        <Box
          sx={{
            width: "70%",
            backgroundColor: "rgba(240,247,235,.5)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            p: 2,
            position: "relative",
          }}
        >
          {mapError && (
            <Typography role="alert" sx={{ position: "absolute", top: 20, zIndex: 10, bgcolor: "white", p: 1 }}>
              {mapError}
            </Typography>
          )}
          {flightDetails ? (
            <div
              id="map-container"
              ref={mapContainerRef}
              tabIndex={demoMode ? 0 : undefined}
              aria-label={demoMode ? "Orthophoto map. Press 0 to reset view and clear measurements. Escape cancels an active measurement." : undefined}
              style={{ width: "100%", height: demoMode ? "calc(100vh - 190px)" : "100%" }}
            />
          ) : (
            "Select a mission from the list"
          )}
        </Box>
      </Box>

      <Footer
        prevFunc={() => {
          navigate("/");
        }}
        nextFunc={demoMode || flightDetails?.view_only ? undefined : () => {
          if (!flightDetails) {
            alert("Select a flight to proceed");
            return;
          }
          navigate("/draw-plots", {
            state: { flightDetails, flightList },
          });
        }}
        nextDisabled={!flightDetails}
      />
    </Box>
  );
}

export default Explore;
