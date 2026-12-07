# Viewer URL contract

The viewer is served at an application directory URL ending in a slash.
For example, an Open OnDemand (OOD) launch URL is
`https://ood.example.org/rnode/compute-1/34567/`.
The launcher must provide the trailing slash (or the server must redirect
to the canonical entry URL). Vite builds relative HTML asset references
and React Router uses hash routes, such as `#/explore`. Browser navigation
does not change the application directory.

The default browser-facing URLs are derived at runtime from the entry URL:

| Purpose | Relative path |
| --- | --- |
| Frontend | `./` |
| Flight discovery | `./flight-list` |
| Plot processing | `./set-grid` |
| Image export | `./export-images` |
| Tiler proxy | `./tiler/` |
| Health endpoint | `./ping` |
| Built assets | `./assets/` |

The viewer backend must serve the frontend and the API at the same
application mount. The tiler must be reachable through the viewer's
`/tiler/` proxy, not directly exposed to the browser in OOD. Backend
proxy correctness, authorization, raster-path validation, and actual
OOD behavior must be verified separately before deployment.

For independent development, optional Vite build-time variables
`VITE_API_URL` and `VITE_TILING_SERVER_URL` can override their respective
service bases. They are resolved independently, accept HTTP(S) absolute
URLs or relative paths, and must not contain queries or fragments.
Leave both unset for normal same-origin deployment. Cross-origin overrides
require appropriate server CORS settings. Never include secrets in Vite
variables; `VITE_MAPBOX_ACCESS_TOKEN` remains the existing browser-visible
Mapbox configuration and is not migrated to runtime configuration here.

Run URL-resolution tests with `npm test` (Node's built-in test runner),
then `npm run build`. These tests do not require a backend. Browser tests
must still verify navigation, refresh, assets, service requests and
flight-selection state. A direct hash link does not reconstruct selected
flight data; this change does not add persistent workflow state.

Existing external services (such as the feedback endpoint and Mapbox)
are not redirected by this URL configuration.
