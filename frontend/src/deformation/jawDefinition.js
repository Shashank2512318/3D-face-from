// Jawline prominence follows the reconstruction's forward direction.
export function applyJawDefinition(jawWeight, jawDefinition, context) {
  return Number(jawDefinition ?? 0) / 50 * 20 *
    jawWeight * context.forwardSign;
}
