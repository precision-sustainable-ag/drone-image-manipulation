import { test } from "node:test";
import assert from "node:assert/strict";
import { validateAnalysisResponse } from "../src/utils/plotAnalysis.mjs";

function fixture() {
  const f = { type:"Feature", id:"one",
    geometry:{type:"Polygon",coordinates:[[[0,0],[1,0],[1,1],[0,0]]]},
    properties:{id:"one",plot_num:1,name:"Plot 1"} };
  const request = { flight_id:"flight",coordinate_features:{type:"FeatureCollection",features:[f]},
    field_features:{crop_type:"Rye",lead_scientist:"Test",planting_date:"2024-05-01",harvest_date:"2024-07-30"} };
  const response = {status:"success",flight_details:{flight_id:"flight"},
    analysis:{policy:"rgb-plot-mean-v1"},field_features:{...request.field_features},
    features:{type:"FeatureCollection",features:[{...structuredClone(f),properties:{
      ...f.properties,gli:0,vari:null,analysis_counts:{polygon_pixels_in_raster:10,
        alpha_valid_pixels:8,gli_valid_pixels:8,vari_valid_pixels:0}}}]}};
  return {request,response};
}

test("scientific response accepts genuine zero and null for no valid pixels", () => {
  const {request,response}=fixture();
  assert.equal(validateAnalysisResponse(response,request),response);
});

test("scientific response rejects wrong flight, geometry or plot identity", () => {
  for (const mutate of [
    r=>r.flight_details.flight_id="other",
    r=>r.features.features[0].properties.id="other",
    r=>r.features.features[0].geometry.coordinates[0][0]=[2,2],
    r=>r.features.features[0].properties.plot_num=2,
    r=>r.features.features=[]
  ]) {
    const {request,response}=fixture(); mutate(response);
    assert.throws(()=>validateAnalysisResponse(response,request));
  }
});

test("scientific response rejects invalid statistics, counts and study metadata", () => {
  for (const mutate of [
    r=>r.features.features[0].properties.gli=NaN,
    r=>r.features.features[0].properties.vari=0,
    r=>r.features.features[0].properties.analysis_counts.gli_valid_pixels=9,
    r=>r.field_features.harvest_date=r.field_features.planting_date
  ]) {
    const {request,response}=fixture(); mutate(response);
    assert.throws(()=>validateAnalysisResponse(response,request));
  }
});
