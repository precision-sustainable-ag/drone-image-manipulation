import { API_BASE_URL } from "../../config/viewer";
import { useEffect, useState } from "react";
import { Navigate, useLocation, useNavigate } from "react-router-dom";
import axios from "axios";
import {
  Box,
  Button,
  CircularProgress,
  FormControl,
  Grid,
  InputLabel,
  MenuItem,
  Modal,
  Select,
  TextField,
  Typography,
} from "@mui/material";
import "../../styles/App.css";
import GeoTIFFMap from "./geotiffmap";
import FieldFeatureModal from "./field_features_modal";
import Header from "../../components/Header";
import Footer from "../../components/Footer";
import FlightAccordion from "../../components/FlightAccordion";
import { normalizeImportedGrid, validGridSettings } from "../../utils/plotGrid.mjs";
import { validateAnalysisResponse } from "../../utils/plotAnalysis.mjs";

const atlasMode = import.meta.env.VITE_ATLAS_VIEWER_DEMO === "true";

function DrawPlots() {
  const { state } = useLocation();
  const navigate = useNavigate();

  const [gridCols, setGridCols] = useState(2);
  const [gridRows, setGridRows] = useState(2);
  const [plotLength, setPlotLength] = useState(10);
  const [plotWidth, setPlotWidth] = useState(10);
  const [lengthAlleywaySize, setLengthAlleywaySize] = useState(0);
  const [widthAlleywaySize, setWidthAlleywaySize] = useState(0);

  const [walkPattern, setWalkPattern] = useState("dh");
  const [walkStartLocation, setWalkStartLocation] = useState("tl");
  const [fieldFeatures, setFieldFeatures] = useState({});

  const [coordinateFeatures, setCoordinateFeatures] = useState({});
  const [uploadedGeojson, setUploadedGeojson] = useState(null);
  const [importError, setImportError] = useState("");
  const [loading, setLoading] = useState(false);
  const [isSubmitted, setIsSubmitted] = useState(false);
  const [respData, setRespData] = useState(null);

  const handleGridColsChange = (event) => {
    const newCols = event.target.value === "" ? "" : Number(event.target.value);
    setGridCols(newCols);
  };

  const handleGridRowsChange = (event) => {
    const newRows = event.target.value === "" ? "" : Number(event.target.value);
    setGridRows(newRows);
  };

  const handlePlotLengthChange = (event) => {
    const newPlotLength = parseFloat(event.target.value) || 0;
    setPlotLength(newPlotLength);
  };

  const handlePlotWidthChange = (event) => {
    const newPlotWidth = parseFloat(event.target.value) || 0;
    setPlotWidth(newPlotWidth);
  };

  const handleLengthAlleywaySizeChange = (event) => {
    const newLengthAlleywaySize = parseFloat(event.target.value) || 0;
    setLengthAlleywaySize(newLengthAlleywaySize);
  };

  const handleWidthAlleywaySizeChange = (event) => {
    const newWidthAlleywaySize = parseFloat(event.target.value) || 0;
    setWidthAlleywaySize(newWidthAlleywaySize);
  };

  const handleFieldFeaturesUpdate = (newData) => {
    setFieldFeatures(newData);
  };

  const handleFileUpload = (event) => {
    const file = event.target.files[0];
    event.target.value = "";
    if (!file) return;
    setImportError("");
    if (file.size > 10 * 1024 * 1024) {
      setImportError("GeoJSON file exceeds the 10 MiB import limit.");
      return;
    }

    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const geojson = JSON.parse(e.target.result);
        setUploadedGeojson(normalizeImportedGrid(geojson));
      } catch (error) {
        setImportError(error.message || "Invalid GeoJSON file.");
      }
    };
    reader.onerror = () => setImportError("Unable to read GeoJSON file.");
    reader.readAsText(file);
  };

  const forceLoad = (d) => {
    let x = 0;

    const iterate = (data) => {
      for (const [key, value] of Object.entries(data)) {
        if (key && value) {
          if (typeof value === "object" && value !== null) {
            iterate(value);
          } else {
            x += 1;
          }
        }
      }
    };
    iterate(d);
    return x;
  };

  const sendGrid = async () => {
    if (loading || !settingsValid || !state?.flightDetails ||
        (!atlasMode && state.flightDetails.view_only)) return;
    // TODO: error handling, loading modal
    // TODO: sending field features
    if (
      [null, undefined, ""].includes(fieldFeatures["crop_type"]) ||
      [null, undefined, ""].includes(fieldFeatures["lead_scientist"])
    ) {
      alert('Please add required details by clicking "Add Field Features"');
      return;
    }
    const requestData = {
      flight_id: state.flightDetails.flight_id,
      coordinate_features: coordinateFeatures,
      data_collection_method: {
        start_point: walkStartLocation,
        pattern: walkPattern,
      },
      field_features: fieldFeatures,
      grid_dimensions: {
        cols: gridCols,
        rows: gridRows,
      },
    };

    if (
      !coordinateFeatures.features ||
      coordinateFeatures.features.length === 0
    ) {
      alert(
        "Grid data is incomplete. Please ensure to create a grid before moving to the next page."
      );
      return;
    }

    try {
      setLoading(true);
      const response = await axios.post(
        API_BASE_URL + "/set-grid",
        requestData,
        {
          headers: {
            "Content-Type": "application/json",
          },
        }
      );
      if (atlasMode) {
        const result = validateAnalysisResponse(response.data, requestData);
        navigate("/plot-features", { state: result });
        return;
      }
      setIsSubmitted(true);
      let responseData = response.data;
      if (typeof responseData === "string") {
        try {
          responseData = responseData.replace(/\bNaN\b/g, "null");
          responseData = JSON.parse(responseData);
        } catch (parseError) {
          console.error("Error parsing response data:", parseError);
          throw new Error("Could not parse response data");
        }
      }

      if (forceLoad(responseData) > 0) {
        setRespData(responseData);
        setIsSubmitted(true);
      } else {
        throw new Error("Improper response data");
      }
    } catch (error) {
      console.error("Error in sending grid", error);
      alert(atlasMode && typeof error.response?.data?.error === "string"
        ? error.response.data.error : "Could not process. Please try again later");
      setIsSubmitted(false);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (
      isSubmitted &&
      respData &&
      respData["features"] &&
      respData["flight_details"]
    ) {
      console.log("navigate");
      setIsSubmitted(false);
      navigate("/plot-features", {
        state: { ...respData, rotation: coordinateFeatures.rotation },
      });
    } else {
      console.log("couldnt navigate");
    }
  }, [isSubmitted, respData, navigate]);

  if (!state?.flightDetails) return <Navigate to="/" replace />;

  const settingsValid = validGridSettings(gridCols, gridRows, plotLength, plotWidth,
    lengthAlleywaySize, widthAlleywaySize);

  return (
    <Box
      style={{
        display: "flex",
        flexDirection: "column",
        minHeight: "100vh",
      }}
    >
      {/* HEADER */}
      <Header showHelp={false} />

      {/* MAIN */}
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
        {/* LEFT COLUMN - CREATE GRID */}
        <Box
          sx={{
            width: "30%",
            backgroundColor: "rgba(240,247,235,.5)",
            display: "flex",
            flexDirection: "column",
            overflow: "hidden",
            height: "calc(100vh - 127px)", // (top and bottom margin + top and bottom padding = 52+59+16+0 = 143px (py:2 -> py:16px))
            px: 2,
            pt: 2,
            overflowY: "auto",
          }}
        >
          <Typography variant="h5" gutterBottom align="left">
            Create your grid
          </Typography>
          <Typography variant="body1" gutterBottom align="left">
            First, set your grid dimensions and data collection method. Click the line tool in the map’s upper-right corner. Click the starting corner, then double-click a second point along the first row to set its direction.
          </Typography>
          <Typography variant="body1" align="left">
            Rotate the map view using one of these methods:
          </Typography>
          <Box component="ul" sx={{ pl: 2, margin: 0 }}>
            <Typography component="li" variant="body1">
              Click the compass in the top-left corner to reset north-up.
            </Typography>
            <Typography component="li" variant="body1">
              Right-click and drag horizontally to rotate the map.
            </Typography>
          </Box>

          {/* Selected mission */}
          <Box sx={{ pt: 2 }}>
            <Typography variant="h6" gutterBottom align="left">
              Selected Mission
            </Typography>
            <FlightAccordion flightDetails={state.flightDetails} />
          </Box>

          {/* Grid settings */}
          <Box sx={{ pt: 2, width: "80%" }}>
            <Typography variant="h6" align="left">
              Grid Settings & Data
            </Typography>
            <Typography variant="body1" align="left">
              What are your grid dimensions?
            </Typography>

            {/* Grid dimensions */}
            <Box
              sx={{
                display: "flex",
                justifyContent: "space-between",
                py: 2,
                alignItems: "center",
              }}
            >
              <TextField
                label="Rows"
                type="number"
                value={gridRows}
                onChange={handleGridRowsChange}
                inputProps={{ min: 1 }}
                size="small"
              />
              <Typography variant="body1" sx={{ px: 3 }}>
                X
              </Typography>
              <TextField
                label="Cols"
                type="number"
                value={gridCols}
                onChange={handleGridColsChange}
                inputProps={{ min: 1 }}
                size="small"
              />
            </Box>

            {/* Plot dimensions */}
            <Box
              sx={{
                display: "flex",
                justifyContent: "space-between",
                py: 2,
                alignItems: "center",
                gap: 1,
              }}
            >
              <TextField
                label="Plot length (meters)"
                type="number"
                value={plotLength}
                onChange={handlePlotLengthChange}
                inputProps={{ min: 0, step: "0.1" }}
                size="small"
              />
              <TextField
                label="Plot width (meters)"
                type="number"
                value={plotWidth}
                onChange={handlePlotWidthChange}
                inputProps={{ min: 0, step: "0.1" }}
                size="small"
              />
            </Box>

            {/* Alleyway dimensions */}
            <Box
              sx={{
                display: "flex",
                justifyContent: "space-between",
                py: 2,
                alignItems: "center",
                gap: 1,
              }}
            >
              <TextField
                label="Length-wise alleyway (meters)"
                type="number"
                value={lengthAlleywaySize}
                onChange={handleLengthAlleywaySizeChange}
                inputProps={{ min: 0, step: "0.1" }}
                size="small"
              />
              <TextField
                label="Width-wise alleyway (meters)"
                type="number"
                value={widthAlleywaySize}
                onChange={handleWidthAlleywaySizeChange}
                inputProps={{ min: 0, step: "0.1" }}
                size="small"
              />
            </Box>

            {!settingsValid && <Typography color="error" role="alert">
              Use positive whole row and column counts (up to 10,000 plots), positive plot dimensions and nonnegative alley widths.
            </Typography>}
            <Typography variant="body1" align="left">
              What is your data collection method?
            </Typography>

            {/* Data collections method */}
            <Box sx={{ py: 1 }}>
              <FormControl fullWidth variant="outlined" sx={{ my: 1 }}>
                <InputLabel id="walkPatternLabel">Collection Method</InputLabel>
                <Select
                  fullWidth
                  labelId="walkPatternLabel"
                  id="walkPatternSelect"
                  value={walkPattern}
                  onChange={(e) => setWalkPattern(e.target.value)}
                  label="Collection Method"
                >
                  <MenuItem value={"dh"}>Deadheaded</MenuItem>
                  <MenuItem value={"st"}>Serpentine</MenuItem>
                </Select>
              </FormControl>
              <FormControl fullWidth variant="outlined" sx={{ my: 1 }}>
                <InputLabel id="walkStartLabel">Collection Start</InputLabel>
                <Select
                  fullWidth
                  labelId="walkStartLabel"
                  id="walkStartSelect"
                  value={walkStartLocation}
                  onChange={(e) => setWalkStartLocation(e.target.value)}
                  label="Collection Start"
                >
                  <MenuItem value={"tl"}>Top left corner</MenuItem>
                  <MenuItem value={"tr"}>Top right corner</MenuItem>
                  <MenuItem value={"bl"}>Bottom left corner</MenuItem>
                  <MenuItem value={"br"}>Bottom right corner</MenuItem>
                </Select>
              </FormControl>
            </Box>

            <Grid item xs={6} sm={6} md={6} lg={6} align="left" sx={{ mb: 1 }}>
              <FieldFeatureModal
                setFieldFeatures={handleFieldFeaturesUpdate}
              ></FieldFeatureModal>
            </Grid>

            <input
              type="file"
              accept=".geojson,.json"
              style={{ display: "none" }}
              id="upload-shapefile"
              onChange={handleFileUpload}
            />
            <label htmlFor="upload-shapefile">
              <Button
                component="span"
                sx={{
                  color: "black",
                  textDecoration: "underline",
                  "&:hover": { textDecoration: "underline" },
                }}
              >
                + Upload shape file (GeoJSON)
              </Button>
            </label>
            {importError && <Typography color="error" role="alert">{importError}</Typography>}
          </Box>
        </Box>

        {/* RIGHT COLUMN - MAP */}
        <Box
          sx={{
            width: "70%",
            backgroundColor: "rgba(240,247,235,.5)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            p: 2,
          }}
        >
          <GeoTIFFMap
            gridCols={gridCols}
            gridRows={gridRows}
            plotLength={plotLength}
            plotWidth={plotWidth}
            lengthAlleywaySize={lengthAlleywaySize}
            widthAlleywaySize={widthAlleywaySize}
            flightDetails={state.flightDetails}
            walkPattern={walkPattern}
            walkStartLocation={walkStartLocation}
            setCoordinateFeatures={setCoordinateFeatures}
            uploadedGeojson={uploadedGeojson}
          />
        </Box>
      </Box>

      {/* FOOTER */}
      <Footer
        prevFunc={() => {
          navigate("/explore", { state: state.flightList });
        }}
        prevDisabled={loading}
        nextFunc={sendGrid}
        nextDisabled={
          (!atlasMode && state.flightDetails.view_only) || loading || !settingsValid ||
          !fieldFeatures.crop_type?.trim() || !fieldFeatures.lead_scientist?.trim() ||
          !coordinateFeatures.features ||
          coordinateFeatures.features.length === 0
        }
      />

      <Modal open={loading}>
        <Box
          sx={{
            position: "absolute",
            top: "50%",
            left: "50%",
            transform: "translate(-50%, -50%)",
            width: "50%",
            height: "50%",
            backgroundColor: "white",
            boxShadow: 24,
            p: 4,
            borderRadius: "8px",
            textAlign: "center",
            maxHeight: "100px",
          }}
        >
          <CircularProgress />
          <Typography>Calculating vegetation indices</Typography>
        </Box>
      </Modal>
    </Box>
  );
}

export default DrawPlots;
