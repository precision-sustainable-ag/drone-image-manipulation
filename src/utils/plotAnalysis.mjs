// Reject a successful-looking but incomplete or misassociated scientific response.
export function validateAnalysisResponse(result, request) {
  const fail = () => { throw new Error("Invalid plot analysis response"); };
  if (result?.status !== "success" ||
      result.flight_details?.flight_id !== request.flight_id ||
      result.analysis?.policy !== "rgb-plot-mean-v1" ||
      result.features?.type !== "FeatureCollection" ||
      !Array.isArray(result.features.features)) fail();
  const input = request.coordinate_features.features;
  const actual = result.features.features;
  if (input.length !== actual.length) fail();
  const submitted = new Map(input.map(f => [f.properties.id, f]));
  const seen = new Set();
  for (const feature of actual) {
    const p = feature?.properties, original = submitted.get(p?.id);
    if (!original || seen.has(p.id) || feature.id !== p.id ||
        feature.type !== "Feature" || feature.geometry?.type !== "Polygon" ||
        p.plot_num !== original.properties.plot_num ||
        p.name !== original.properties.name ||
        JSON.stringify(feature.geometry.coordinates) !==
          JSON.stringify(original.geometry.coordinates)) fail();
    seen.add(p.id);
    const counts = p.analysis_counts;
    if (!counts || !Number.isSafeInteger(counts.polygon_pixels_in_raster) ||
        !Number.isSafeInteger(counts.alpha_valid_pixels) ||
        counts.alpha_valid_pixels < 0 ||
        counts.polygon_pixels_in_raster < counts.alpha_valid_pixels) fail();
    for (const key of ["gli", "vari"]) {
      const n = counts[key + "_valid_pixels"];
      if (!Number.isSafeInteger(n) || n < 0 || n > counts.alpha_valid_pixels ||
          (n === 0 ? p[key] !== null : !Number.isFinite(p[key]))) fail();
    }
  }
  if (!result.field_features || Object.entries(request.field_features)
      .some(([key,value]) => value !== undefined && result.field_features[key] !== value)) fail();
  return result;
}
