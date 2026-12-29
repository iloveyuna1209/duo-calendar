/**
 * WCAG 2.1 contrast helper so user-chosen custom background colors always
 * pair with crisp, readable hand-drawn ink & muted secondary typography.
 */
export const DARK_INK_HEX = '#1F1F1F';
export const DARK_MUTED_HEX = '#6E6A63';
export const LIGHT_INK_HEX = '#F9F7F2';
export const LIGHT_MUTED_HEX = '#C8C4BC';

export function parseHexToRgb(hex: string): number {
  const cleaned = hex.replace(/^#/, '').trim();
  if (!/^[0-9a-fA-F]{6}$/.test(cleaned)) return 0xfdfcf9;
  return Number.parseInt(cleaned, 16);
}

export function relativeLuminance(hex: string): number {
  const rgb = parseHexToRgb(hex);
  const r = ((rgb >> 16) & 0xff) / 255;
  const g = ((rgb >> 8) & 0xff) / 255;
  const b = (rgb & 0xff) / 255;

  const linearize = (c: number) =>
    c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);

  return 0.2126 * linearize(r) + 0.7152 * linearize(g) + 0.0722 * linearize(b);
}

export function contrastRatio(hexA: string, hexB: string): number {
  const l1 = relativeLuminance(hexA);
  const l2 = relativeLuminance(hexB);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

export interface AutoInkResult {
  inkHex: string;
  mutedInkHex: string;
  isDarkBg: boolean;
}

export function autoInkForBackground(bgHex: string): AutoInkResult {
  const darkRatio = contrastRatio(bgHex, DARK_INK_HEX);
  const lightRatio = contrastRatio(bgHex, LIGHT_INK_HEX);
  if (lightRatio > darkRatio) {
    return { inkHex: LIGHT_INK_HEX, mutedInkHex: LIGHT_MUTED_HEX, isDarkBg: true };
  }
  return { inkHex: DARK_INK_HEX, mutedInkHex: DARK_MUTED_HEX, isDarkBg: false };
}
