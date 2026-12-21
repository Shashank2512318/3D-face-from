import { applyChinDeformation } from "./chin.js";
import { applyJawWidth } from "./jawWidth.js";
import { applyJawDefinition } from "./jawDefinition.js";
import { applyJawAngle } from "./jawAngle.js";
import {
  createDeformationContext, gaussian, getAngleWeight, getChinWeight,
  getJawlineDistance, getJawWidthWeight,
} from "./weights.js";

export const DEFAULT_PARAMS = {
  chinProjection: 0, jawWidth: 0, jawDefinition: 0, chinHeight: 0, jawAngle: 0,
};

export function applyFacialDeformations(originalGeometry, landmarkData, params = {}) {
  if (!originalGeometry) throw new Error("An original geometry is required.");
  const geometry = originalGeometry.clone();
  const position = geometry.getAttribute("position");
  if (!position) throw new Error("Mesh has no position attribute.");

  const c = createDeformationContext(landmarkData);
  const settings = { ...DEFAULT_PARAMS, ...params };
  const f = c.forwardIndex, w = c.widthIndex, v = c.verticalIndex;

  for (let i = 0; i < position.count; i++) {
    const original = [position.getX(i), position.getY(i), position.getZ(i)];
    const vw = original[w], vv = original[v];

    const chinWeight = getChinWeight(vw, vv, c);
    // Keep the broader contour influence for prominence, but use a much
    // tighter lower-jaw band for width so the cheeks/upper face stay stable.
    const jawWeight = gaussian(getJawlineDistance(vw, vv, c.jawline), 95);
    const jawWidthWeight = getJawWidthWeight(vw, vv, c);
    const leftWeight = getAngleWeight(vw, vv, c.leftAngle, 85);
    const rightWeight = getAngleWeight(vw, vv, c.rightAngle, 85);

    const chin = applyChinDeformation(chinWeight, settings, c);
    const widthDelta = applyJawWidth(
      vw, c.centerWidth, jawWidthWeight, settings.jawWidth
    );
    const definitionDelta = applyJawDefinition(jawWeight, settings.jawDefinition, c);
    const angleDelta = applyJawAngle(
      vw, c.centerWidth, c.leftAngle3, c.rightAngle3,
      leftWeight, rightWeight, settings.jawAngle, c
    );

    const result = [...original];
    result[f] += chin.forward + definitionDelta + angleDelta.forward;
    result[w] += widthDelta + angleDelta.width;
    result[v] += chin.vertical;
    position.setXYZ(i, result[0], result[1], result[2]);
  }

  position.needsUpdate = true;
  geometry.computeVertexNormals();
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  return geometry;
}

export {
  applyChinDeformation, applyJawWidth, applyJawDefinition, applyJawAngle,
  createDeformationContext, getChinWeight, getJawlineDistance, getAngleWeight,
  getJawWidthWeight,
};
