import React, { useRef, useState } from "react";
import { Navigate, useLocation, useNavigate } from "react-router-dom";
import PlotMap from "./plot_map";
import PlotTable from "./plot_table";
import { Box } from "@mui/material";
import Header from "../../components/Header";
import Footer from "../../components/Footer";

const PlotFeatures = () => {
  const location = useLocation();
  const { state } = location;
  const plotMapRef = useRef(null);
  const navigate = useNavigate();
  const [features, setFeatures] = useState(state?.features);

  if (!state || !state.features || !state.flight_details) {
    return <Navigate to="/" replace />;
  }

  const output = { ...state, features };
  return (
    <Box
      style={{
        display: "flex",
        flexDirection: "column",
        minHeight: "100vh",
        justifyContent: "space-between",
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
          overflow: "auto",
          minHeight: 0,
          height: "calc(100vh - 111px)",
          backgroundColor: "rgba(240,247,235,.5)",
        }}
      >
        <Box
          sx={{
            width: "30%",
            display: "flex",
            flexDirection: "column",
            overflow: "auto",
            maxHeight: "calc(100vh - 111px)",
          }}
        >
          <PlotTable state={output} plotMapRef={plotMapRef}
            onFeaturesChange={updated => setFeatures({ ...features, features: updated })} />
        </Box>

        <Box
          sx={{
            width: "70%",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            p: 2,
          }}
        >
          <PlotMap apiOutput={output} ref={plotMapRef} />
        </Box>
      </Box>

      <Footer
        prevFunc={() => {
          navigate(-1);
        }}
      />
    </Box>
  );
};
export default PlotFeatures;
