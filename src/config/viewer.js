import { resolveViewerUrls } from "../utils/viewerUrls.mjs";

const { appBase, apiBase, tilerBase } = resolveViewerUrls(window.location.href, {
  apiUrl: import.meta.env.VITE_API_URL,
  tilerUrl: import.meta.env.VITE_TILING_SERVER_URL,
});

export const APP_BASE_URL = appBase;
export const API_BASE_URL = apiBase;
export const TILER_BASE_URL = tilerBase;
