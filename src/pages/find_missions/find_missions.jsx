import { API_BASE_URL } from "../../config/viewer";
import React, { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Box,
  Typography,
  Backdrop,
  CircularProgress,
} from "@mui/material";
import { AdapterDayjs } from "@mui/x-date-pickers/AdapterDayjs";
import { LocalizationProvider } from "@mui/x-date-pickers/LocalizationProvider";
import { DatePicker } from "@mui/x-date-pickers/DatePicker";
import "../../styles/App.css";
import Header from "../../components/Header";
import Footer from "../../components/Footer";
import { discoveryCoordinates, makeDiscoveryRequest } from "../../utils/missionDiscovery.mjs";
import cc_field_details from "../../shared/cc_fields_2024.json";
import srs_field_details from "../../shared/srs_fields_2024.json";
import mapboxgl from "mapbox-gl";
import "mapbox-gl/dist/mapbox-gl.css";
import MapboxDraw from "@mapbox/mapbox-gl-draw";
import "@mapbox/mapbox-gl-draw/dist/mapbox-gl-draw.css";
import DrawRectangle from "mapbox-gl-draw-rectangle-mode";
import MapboxGeocoder from "@mapbox/mapbox-gl-geocoder";
import "@mapbox/mapbox-gl-geocoder/dist/mapbox-gl-geocoder.css";

const atlasMode = import.meta.env.VITE_ATLAS_VIEWER_DEMO === "true";

const FindMissions = () => {
  const navigate = useNavigate();
  const mapRef = useRef();
  const mapContainerRef = useRef();
  const [mapError, setMapError] = useState("");
  const [selectionError, setSelectionError] = useState("");

  useEffect(() => {
    const INITIAL_CENTER = [-78.99, 35.43];
    const INITIAL_ZOOM = 7;
    const token = import.meta.env.VITE_MAPBOX_ACCESS_TOKEN;
    if (!token?.startsWith("pk.")) {
      setMapError("The discovery map requires an approved public Mapbox access token.");
      return;
    }
    mapboxgl.accessToken = token;
    setMapError("");
    try {
      mapRef.current = new mapboxgl.Map({
        container: mapContainerRef.current,
        center: INITIAL_CENTER,
        zoom: INITIAL_ZOOM,
        style: "mapbox://styles/mapbox/satellite-streets-v12",
      });
    } catch {
      setMapError("Unable to initialize the discovery map.");
      return;
    }
    const map = mapRef.current;
    let loaded = false;
    map.on("error", () => {
      if (!loaded) setMapError("Unable to load the discovery map. Check map service access.");
    });
    mapRef.current.addControl(new mapboxgl.NavigationControl(), "top-left");

    const geocoder = new MapboxGeocoder({
      accessToken: mapboxgl.accessToken,
      placeholder: "Search for an address...",
      marker: false,
      flyTo: {
        bearing: 0,
        speed: 2,
        curve: 1,
      },
      countries: "us",
    });
    mapRef.current.addControl(geocoder, "top");

    mapRef.current.on("load", () => {
      loaded = true;
      setMapError("");
      const addFieldLayoutLayer = (
        field_data,
        name,
        markerCoords,
        markerText
      ) => {
        mapRef.current.addSource(name, {
          type: "geojson", // Ensure 'geojson' type is used
          data: field_data, // Your JSON object
        });

        mapRef.current.addLayer({
          id: `${name}-fill`,
          type: "fill",
          source: name,
          layout: {},
          paint: {
            "fill-color": "#0080ff",
            "fill-opacity": 0.1,
          },
        });

        mapRef.current.addLayer({
          id: `${name}-outline`,
          type: "line",
          source: name,
          layout: {},
          paint: {
            "line-color": "#ffffff",
            "line-width": 2,
          },
        });

        mapRef.current.addLayer({
          id: `${name}-labels`,
          type: "symbol",
          source: name,
          layout: {
            "text-field": ["get", "field"],
            "text-size": [
              "interpolate",
              ["linear"],
              ["zoom"],
              13.99,
              0,
              14,
              8,
              15,
              10,
              16,
              12,
            ],
            "text-anchor": "center",
          },
          paint: {
            "text-color": "#ffffff",
          },
        });

        if (markerCoords) {
          const marker = new mapboxgl.Marker({ color: "red" })
            .setLngLat(markerCoords)
            .addTo(mapRef.current);

          const popup = new mapboxgl.Popup({
            offset: 25,
            closeButton: false,
            closeOnClick: false,
          }).setHTML(`<h4>${markerText}</h4>`);

          marker.getElement().addEventListener("mouseenter", () => {
            popup.setLngLat(marker.getLngLat()).addTo(mapRef.current);
          });

          marker.getElement().addEventListener("mouseleave", () => {
            popup.remove();
          });

          marker.getElement().addEventListener("click", () => {
            mapRef.current.flyTo({
              center: markerCoords,
              zoom: 14.66,
              essential: true,
            });
          });
        }
      };

      addFieldLayoutLayer(
        srs_field_details,
        "srs",
        [-79.6808, 35.1876],
        "Sandhills Research Station"
      );
      addFieldLayoutLayer(
        cc_field_details,
        "cc",
        [-78.5025, 35.6689],
        "Central Research Station"
      );

      const draw = new MapboxDraw({
        displayControlsDefault: false,
        controls: {
            polygon: true,
          trash: true,
        },
        modes: {
          ...MapboxDraw.modes,
          draw_rectangle: DrawRectangle,
        },
      });

      const syncSelection = () => {
        const features = draw.getAll().features;
        const coordinates = features.length === 1
          ? discoveryCoordinates(features[0])
          : [];
        setCoordinates(coordinates);
        setSelectionError(features.length && !coordinates.length
          ? "Draw a nonempty rectangular selection." : "");
      };

      map.on("draw.modechange", (event) => {
        if (event.mode === "draw_polygon") draw.changeMode("draw_rectangle");
      });

      map.on("draw.create", (event) => {
        const id = event.features[0]?.id;
        if (id != null) {
          const previous = draw.getAll().features
            .filter(feature => feature.id !== id)
            .map(feature => feature.id);
          if (previous.length) draw.delete(previous);
        }
        syncSelection();
      });
      map.on("draw.update", syncSelection);
      map.on("draw.delete", syncSelection);
      mapRef.current.addControl(draw);
    });

    return () => {
      map.remove();
      mapRef.current = null;
    };
  }, []);

  const [startDate, setStartDate] = useState(null);
  const [endDate, setEndDate] = useState(null);
  const [coordinates, setCoordinates] = useState([]);
  const [isLoading, setIsLoading] = useState(false);

  const requestJson = makeDiscoveryRequest(startDate, endDate, coordinates, atlasMode);

  const buttonClick = async () => {
    if (!requestJson || isLoading) return;

    try {
      setIsLoading(true);
      const response = await fetch(
        API_BASE_URL + "/flight-list",
        {
          method: "POST",
          credentials: "same-origin",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify(requestJson),
        }
      );

      if (!response.ok) throw new Error("Flight discovery failed");
      const data = await response.json();

      if (data.flights && Object.keys(data.flights).length > 0) {
        navigate("/explore", { state: data.flights });
      } else {
        alert("No flights found for the selected options");
      }
    } catch {
      alert("Error in fetching flights");
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <Box
      style={{
        display: "flex",
        flexDirection: "column",
        minHeight: "100vh",
        justifyContent: "space-between",
      }}
    >
      <Header showHelp={true} />

      <Box
        component="main"
        sx={{
          flexGrow: 1,
          mt: "100px",
          mb: "59px",
          display: "flex",
          overflow: "hidden",
          minHeight: 0,
          height: "calc(100vh - 111px)",
          backgroundColor: "rgba(240,247,235,.5)",
        }}
      >
        <Box
          sx={{
            width: "40%",
            display: "flex",
            flexDirection: "column",
            overflow: "auto",
            p: 2,
          }}
        >
          <Typography variant="h4" gutterBottom align="left">
            Find Missions
          </Typography>
          <Typography variant="body1" gutterBottom align="left">
            First, draw a box on the map to see missions in that area. For help using the map, click "HELP" in the header.
          </Typography>
          <Typography variant="body1" gutterBottom align="left" mt={2}>
            Next, select the dates you’d like to see missions within.
          </Typography>
          <LocalizationProvider dateAdapter={AdapterDayjs}>
            <div style={{ display: "flex", gap: "10px", marginTop: "10px" }}>
              <DatePicker
                slotProps={{ textField: { required: true } }}
                label="Start Date"
                value={startDate}
                onChange={(newValue) => {
                  setStartDate(newValue);
                }}
              />
              <DatePicker
                slotProps={{ textField: { required: true } }}
                label="End Date"
                value={endDate}
                onChange={(newValue) => {
                  setEndDate(newValue);
                }}
              />
            </div>
          </LocalizationProvider>
          {mapError && <Typography role="alert" color="error" sx={{ mt: 2 }}>{mapError}</Typography>}
          {selectionError && <Typography role="alert" color="error" sx={{ mt: 2 }}>{selectionError}</Typography>}
          {startDate?.isValid() && endDate?.isValid() &&
            startDate.format("YYYY-MM-DD") > endDate.format("YYYY-MM-DD") &&
            <Typography role="alert" color="error" sx={{ mt: 2 }}>End date must not precede start date.</Typography>}
        </Box>

        <Box
          sx={{
            width: "60%",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            p: 2,
          }}
        >
          <div
            id="map-container"
            ref={mapContainerRef}
            style={{ width: "100%", height: "100%" }}
          />
        </Box>
      </Box>

      <Footer
        nextFunc={buttonClick}
        nextDisabled={!requestJson || isLoading}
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
        <Typography variant="h6">Fetching flight list...</Typography>
      </Backdrop>
    </Box>
  );
};

export default FindMissions;
