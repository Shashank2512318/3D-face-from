// The angle control widens at landmarks 4 and 12 and adds forward prominence.
export function applyJawAngle(
  vertexWidth, centerWidth, leftAngle3, rightAngle3,
  leftWeight, rightWeight, jawAngle, context
) {
  const strength = Number(jawAngle ?? 0) / 50;
  const leftDirection = Math.sign(leftAngle3[context.widthIndex] - centerWidth) || -1;
  const rightDirection = Math.sign(rightAngle3[context.widthIndex] - centerWidth) || 1;
  return {
    width: strength * 15 *
      (leftDirection * leftWeight + rightDirection * rightWeight),
    forward: strength * 12 * (leftWeight + rightWeight) * context.forwardSign,
  };
}
