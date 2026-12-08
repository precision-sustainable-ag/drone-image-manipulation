import { API_BASE_URL, TILER_BASE_URL } from "../../config/viewer";
import { useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { Box, Typography } from "@mui/material";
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
import Control from "ol/control/Control.js";
import "ol/ol.css";

const demoMode = import.meta.env.VITE_ATLAS_VIEWER_DEMO === "true";

function Explore() {
  const { state } = useLocation();
  const navigate = useNavigate();
  const mapRef = useRef();
  const mapContainerRef = useRef();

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
    setFlightDetails(newFlightDetails);
  };

  useEffect(() => {
    if (!flightDetails) return;

    if (demoMode && flightDetails.view_only) {
      const controller = new AbortController();
      const rasterBase = `${TILER_BASE_URL}/flights/${encodeURIComponent(flightDetails.flight_id)}/orthophoto`;
      let map;
      let resetOnKey;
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
            view.cancelAnimations();
            view.setRotation(0);
            map.updateSize();
            view.fit(extent, {
              padding: [40, 40, 40, 40],
              maxZoom: metadata.maxzoom,
            });
          };

          map.addControl(new ScaleLine({ units: "metric", minWidth: 100 }));

          const resetElement = document.createElement("div");
          resetElement.className = "ol-control";
          Object.assign(resetElement.style, { top: "0.5em", right: "0.5em" });
          const resetButton = document.createElement("button");
          resetButton.type = "button";
          resetButton.textContent = "Reset view";
          resetButton.title = "Fit the complete orthophoto (0 when map is focused)";
          resetButton.setAttribute("aria-keyshortcuts", "0");
          Object.assign(resetButton.style, {
            width: "auto", padding: "0 0.6em", fontSize: "0.875rem",
            height: "2em", backgroundColor: "#516B42", color: "#fff",
          });
          resetButton.addEventListener("click", resetView);
          resetElement.appendChild(resetButton);
          map.addControl(new Control({ element: resetElement }));

          // Preserve Ctrl/Cmd+0 for the browser's own page zoom.
          // Unmodified 0 resets the map only when its container has focus.
          resetOnKey = (event) => {
            if (event.key === "0" && !event.ctrlKey && !event.metaKey &&
                !event.altKey && !event.shiftKey && event.target === target) {
              event.preventDefault();
              resetView();
            }
          };
          target.addEventListener("keydown", resetOnKey);
          resetView();
        } catch (error) {
          if (!controller.signal.aborted) {
            setMapError("Unable to load the published orthophoto. " + error.message);
          }
        }
      })();
      return () => {
        controller.abort();
        if (resetOnKey) target.removeEventListener("keydown", resetOnKey);
        if (map) {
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
            overflow: "hidden",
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
              overflowY: "auto",
              flexGrow: 1,
              px: 1,
            }}
          >
            <FlightList
              sendData={handleFlightDetailsUpdate}
              flightList={filteredFlights}
            />
          </Box>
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
              aria-label={demoMode ? "Orthophoto map. Press 0 to reset view." : undefined}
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
