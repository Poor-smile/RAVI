// Shared by the settings panel and the desktop storage boundary. Null values
// follow the current theme and the editor's original responsive font size.
export const WRITING_PREFERENCES_KEY = "raavi:writing-preferences:v1";
export const WRITING_SIZE = { min: 12, max: 32, step: 1 };
export const WRITING_SPACING = { min: 1.25, max: 2.5, step: 0.05 };

/** @param {unknown} color */
function hex(color) {
  return typeof color === "string" && /^#[\da-f]{6}$/i.test(color)
    ? color.toLowerCase() : null;
}

/** @param {unknown} value */
export function normalizeWritingPreferences(value) {
  const raw = /** @type {Record<string, unknown>} */ (value && typeof value === "object" ? value : {});
  const size = raw.fontSize;
  const spacing = raw.lineHeight;
  return {
    background: hex(raw.background),
    color: hex(raw.color),
    fontSize: typeof size === "number" && Number.isInteger(size) &&
      size >= WRITING_SIZE.min && size <= WRITING_SIZE.max ? size : null,
    lineHeight: typeof spacing === "number" &&
      spacing >= WRITING_SPACING.min && spacing <= WRITING_SPACING.max
      ? Math.round(spacing * 20) / 20 : 1.75,
  };
}
