// Chin projection follows the per-reconstruction forward axis.
// Chin height remains vertical (Y).
export function applyChinDeformation(chinWeight, params, context) {
  return {
    forward: Number(params.chinProjection ?? 0) * chinWeight * context.forwardSign,
    vertical: -Number(params.chinHeight ?? 0) * 0.7 * chinWeight,
  };
}
