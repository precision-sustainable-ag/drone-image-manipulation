// The browser entry URL must identify the application directory (trailing slash).
// Hash routes do not change that directory.
export function resolveViewerUrls(href, { apiUrl, tilerUrl } = {}) {
  const root = new URL(href);
  root.hash = "";
  root.search = "";
  if (!root.pathname.endsWith("/")) {
    throw new Error("Viewer entry URL must end with a slash");
  }

  function serviceBase(override, fallback) {
    const url = new URL(override?.trim() || fallback, root);
    if (!["http:", "https:"].includes(url.protocol) || url.search || url.hash) {
      throw new Error("Service base must be an HTTP(S) URL without a query or fragment");
    }
    return url.href.replace(/\/+$/, "");
  }

  return {
    appBase: root.href,
    apiBase: serviceBase(apiUrl, "."),
    tilerBase: serviceBase(tilerUrl, "./tiler/"),
  };
}
