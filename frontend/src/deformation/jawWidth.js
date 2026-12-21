// Expand or contract only vertices inside the localized mandibular influence
// band. Positive values expand away from the width-plane centre; negative
// values contract toward it.
export function applyJawWidth(vertexWidth, centerWidth, jawWeight, jawWidth) {
  const amount = Number(jawWidth ?? 0);
  const strength = (amount / 50) * 0.08;
  return (vertexWidth - centerWidth) * strength * jawWeight;
}
