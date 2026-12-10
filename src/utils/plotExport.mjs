// Preserve CSV structure and prevent spreadsheet formula execution in text fields.
export function csvCell(value) {
  if (value === null || value === undefined) return "";
  let text = String(value);
  if (typeof value === "string" && (/^[\s]*[=+\-@]/u.test(text) || /^[\t\r\n]/u.test(text))) {
    text = "'" + text;
  }
  return /[",\r\n]/u.test(text) ? '"' + text.replace(/"/g, '""') + '"' : text;
}

export function csvRows(rows) {
  return rows.map(row => row.map(csvCell).join(",")).join("\r\n") + "\r\n";
}

export function exportGeoJSON(state) {
  // A GeoJSON foreign member preserves the scientific provenance without
  // altering the feature geometry or properties.
  return { ...state.features, ...(state.analysis ? { analysis: state.analysis } : {}) };
}

export function brapiRequest(state) {
  const body = [{
    studyName: state.field_features.lead_scientist + "_" + state.field_features.crop_type,
    additionalInfo: {
      features: state.features.features,
      flight_id: state.flight_details.flight_id,
      mission_start_time: state.flight_details.mission_start_time,
      ...(state.analysis ? { analysis: state.analysis } : {}),
    },
    commonCropName: state.field_features.crop_type,
    contacts: [{ name: state.field_features.lead_scientist }],
  }];
  // Single-quote shell data, including apostrophes in user-entered metadata.
  const data = "'" + JSON.stringify(body).replace(/'/g, "'\"'\"'") + "'";
  return 'curl "https://<your-brapi-instance>/brapi/v2/studies" -H "Content-Type: application/json" -H "Authorization: Bearer <login_token>" -H "Cookie: sgn_session_id=<login_token>; user_prefs=" -d ' + data;
}
