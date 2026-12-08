import type { Theme, ThemeColors } from './types';

export interface FontOption {
  value: string;
  label: string;
  stack: string;
  /** Google Fonts family spec, when the font is loaded from Google Fonts. */
  google?: string;
}

const SANS = 'system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif';
const SERIF = 'Georgia, Cambria, "Times New Roman", Times, serif';

/** Fonts a theme may use. A fixed list, so theme values never reach CSS unchecked. */
export const FONT_OPTIONS: FontOption[] = [
  { value: 'system', label: 'System sans-serif', stack: SANS },
  { value: 'serif', label: 'System serif', stack: SERIF },
  { value: 'Inter', label: 'Inter', stack: `"Inter", ${SANS}`, google: 'Inter:wght@400;500;600;700;800' },
  { value: 'DM Sans', label: 'DM Sans', stack: `"DM Sans", ${SANS}`, google: 'DM+Sans:wght@400;500;700' },
  { value: 'Manrope', label: 'Manrope', stack: `"Manrope", ${SANS}`, google: 'Manrope:wght@400;500;600;700;800' },
  { value: 'Poppins', label: 'Poppins', stack: `"Poppins", ${SANS}`, google: 'Poppins:wght@400;500;600;700' },
  {
    value: 'Montserrat',
    label: 'Montserrat',
    stack: `"Montserrat", ${SANS}`,
    google: 'Montserrat:wght@400;500;600;700;800',
  },
  { value: 'Roboto', label: 'Roboto', stack: `"Roboto", ${SANS}`, google: 'Roboto:wght@400;500;700' },
  { value: 'Open Sans', label: 'Open Sans', stack: `"Open Sans", ${SANS}`, google: 'Open+Sans:wght@400;600;700' },
  { value: 'Lato', label: 'Lato', stack: `"Lato", ${SANS}`, google: 'Lato:wght@400;700;900' },
  { value: 'Nunito', label: 'Nunito', stack: `"Nunito", ${SANS}`, google: 'Nunito:wght@400;600;700;800' },
  {
    value: 'Playfair Display',
    label: 'Playfair Display',
    stack: `"Playfair Display", ${SERIF}`,
    google: 'Playfair+Display:wght@500;600;700',
  },
  {
    value: 'Merriweather',
    label: 'Merriweather',
    stack: `"Merriweather", ${SERIF}`,
    google: 'Merriweather:wght@400;700',
  },
  { value: 'Lora', label: 'Lora', stack: `"Lora", ${SERIF}`, google: 'Lora:wght@400;500;600;700' },
];

export const DEFAULT_THEME: Theme = {
  colors: {
    primary: '#2563eb',
    onPrimary: '#ffffff',
    secondary: '#0f766e',
    background: '#ffffff',
    surface: '#f4f6fb',
    text: '#111827',
    muted: '#5b6475',
    border: '#e3e7ef',
    dark: '#0b1220',
    onDark: '#f8fafc',
  },
  headingFont: 'Inter',
  bodyFont: 'Inter',
  radius: 10,
  containerWidth: 1180,
  baseSize: 16,
};

const HEX_COLOR = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;

export function isHexColor(value: unknown): value is string {
  return typeof value === 'string' && HEX_COLOR.test(value);
}

function clampNumber(value: unknown, min: number, max: number, fallback: number) {
  const n = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(n)) {
    return fallback;
  }
  return Math.min(max, Math.max(min, Math.round(n)));
}

function fontOrDefault(value: unknown, fallback: string) {
  return FONT_OPTIONS.some((font) => font.value === value) ? (value as string) : fallback;
}

/** Fill gaps and drop invalid values, so the result is always safe to put into CSS. */
export function normalizeTheme(input: unknown): Theme {
  const source = (input && typeof input === 'object' ? input : {}) as Partial<Theme>;
  const colorsIn = (source.colors && typeof source.colors === 'object' ? source.colors : {}) as Partial<ThemeColors>;
  const colors = { ...DEFAULT_THEME.colors };
  for (const key of Object.keys(colors) as (keyof ThemeColors)[]) {
    if (isHexColor(colorsIn[key])) {
      colors[key] = colorsIn[key];
    }
  }
  return {
    colors,
    headingFont: fontOrDefault(source.headingFont, DEFAULT_THEME.headingFont),
    bodyFont: fontOrDefault(source.bodyFont, DEFAULT_THEME.bodyFont),
    radius: clampNumber(source.radius, 0, 40, DEFAULT_THEME.radius),
    containerWidth: clampNumber(source.containerWidth, 720, 1600, DEFAULT_THEME.containerWidth),
    baseSize: clampNumber(source.baseSize, 14, 20, DEFAULT_THEME.baseSize),
  };
}

function fontStack(value: string) {
  return (FONT_OPTIONS.find((font) => font.value === value) ?? FONT_OPTIONS[0]).stack;
}

/** CSS custom properties for a (normalised) theme, scoped to `selector`. */
export function themeCss(theme: Theme, selector = ':root') {
  const c = theme.colors;
  return `${selector}{--wb-primary:${c.primary};--wb-on-primary:${c.onPrimary};--wb-secondary:${c.secondary};--wb-bg:${
    c.background
  };--wb-surface:${c.surface};--wb-text:${c.text};--wb-muted:${c.muted};--wb-border:${c.border};--wb-dark:${
    c.dark
  };--wb-on-dark:${c.onDark};--wb-radius:${theme.radius}px;--wb-container:${theme.containerWidth}px;--wb-base:${
    theme.baseSize
  }px;--wb-font-heading:${fontStack(theme.headingFont)};--wb-font-body:${fontStack(theme.bodyFont)};}`;
}

/** Google Fonts stylesheet URL for the theme, or null when it only uses system fonts. */
export function googleFontsUrl(theme: Theme) {
  const families = [...new Set([theme.headingFont, theme.bodyFont])]
    .map((value) => FONT_OPTIONS.find((font) => font.value === value)?.google)
    .filter(Boolean);
  if (!families.length) {
    return null;
  }
  return `https://fonts.googleapis.com/css2?${families.map((family) => `family=${family}`).join('&')}&display=swap`;
}
