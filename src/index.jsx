import React from 'react';
import ReactDOM from 'react-dom/client';
import './styles/index.css';
import reportWebVitals from './reportWebVitals';
import { ThemeProvider } from '@mui/material';
import { PSATheme } from 'shared-react-components/src';
import '@fontsource/ibm-plex-sans';

import { createHashRouter, RouterProvider, useNavigate } from 'react-router-dom';
import { API_BASE_URL } from './config/viewer';
import FindMissions from './pages/find_missions/find_missions';
import Explore from './pages/explore/explore';
import DrawPlots from './pages/draw_plots/draw_plots';
import PlotFeatures from './pages/plot_features/plot_features';
import ErrorPage from './pages/error_page';
import FeedbackComponent from './pages/Feedback/feedback';

// Explicitly opt into the read-only demo at build time. The normal
// mission-search workflow remains the default for other builds.
function DemoEntry() {
  const navigate = useNavigate();
  const [message, setMessage] = React.useState("Loading published flights...");
  React.useEffect(() => {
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
        if (!data.flights || Object.keys(data.flights).length === 0) {
          setMessage("No published flights are available.");
          return;
        }
        navigate("/explore", { state: data.flights, replace: true });
      } catch (error) {
        if (!controller.signal.aborted) {
          setMessage("Unable to load published flights. " + error.message);
        }
      }
    })();
    return () => controller.abort();
  }, [navigate]);
  return <main style={{ padding: "2rem" }}><h1>Drone Data Viewer</h1><p role="status">{message}</p></main>;
}

const router = createHashRouter(
  [
    {
      path: "/explore",
      element: <Explore />,
      errorElement: <ErrorPage />,
    },
    {
      path: "/draw-plots",
      element: <DrawPlots />,
      errorElement: <ErrorPage />,
    },
    {
      path: "/plot-features",
      element: <PlotFeatures />,
    },
    {
      path: "/feedback",
      element: <FeedbackComponent />,
    },
    {
      path: "/",
      element: import.meta.env.VITE_ATLAS_VIEWER_DEMO === 'true' ? <DemoEntry /> : <FindMissions />,
      errorElement: <ErrorPage />,
    },
  ]
);

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <ThemeProvider theme={PSATheme}>
      <RouterProvider router = {router} />
    </ThemeProvider>
  </React.StrictMode>
)

// If you want to start measuring performance in your app, pass a function
// to log results (for example: reportWebVitals(console.log))
// or send to an analytics endpoint. Learn more: https://bit.ly/CRA-vitals
reportWebVitals();
