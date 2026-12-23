import type { CSSProperties } from 'react';

/** Cookie with the chosen light or dark mode. The server reads it to render that mode. */
export const THEME_COOKIE = 'theme';

/** Venue colour as CSS variables, with black or white text, whichever is easier to read on it. */
export function venueTheme(primaryColor: string | null): CSSProperties | undefined {
  const hex = /^#([0-9a-f]{6})$/i.exec(primaryColor ?? '')?.[1];
  if (!hex) return undefined;
  const [r = 0, g = 0, b = 0] = [0, 2, 4].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return {
    '--accent': `#${hex}`,
    '--on-accent': luminance > 0.179 ? '#000000' : '#ffffff',
  } as CSSProperties;
}
