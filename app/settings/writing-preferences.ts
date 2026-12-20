import { normalizeWritingPreferences } from "../../desktop/writing-preferences.mjs";

export type WritingPreferences = ReturnType<typeof normalizeWritingPreferences>;
export const DEFAULT_WRITING_PREFERENCES = normalizeWritingPreferences(null);

function luminance(hex: string) {
  const [r, g, b] = [1, 3, 5].map(offset => {
    const channel = parseInt(hex.slice(offset, offset + 2), 16) / 255;
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return r * 0.2126 + g * 0.7152 + b * 0.0722;
}

export function writingColors(preferences: WritingPreferences, dark: boolean) {
  let background = preferences.background ?? (dark ? "#181e1a" : "#fcfdf9");
  let color = preferences.color ?? (dark ? "#e1e7e1" : "#20251f");
  const a = luminance(background);
  const b = luminance(color);
  const lowContrast = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05) < 4.5;
  // Only adapt automatic colors. Preserve every explicitly chosen value.
  if (lowContrast && !preferences.color) color = a > 0.179 ? "#000000" : "#ffffff";
  if (lowContrast && !preferences.background) background = b > 0.179 ? "#000000" : "#ffffff";
  return {
    background, color,
    warn: lowContrast && !!preferences.background && !!preferences.color,
  };
}
