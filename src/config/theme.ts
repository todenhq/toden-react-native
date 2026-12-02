// ---------------------------------------------------------------------------
// Design tokens — ported from the Flutter SDK's `theme.dart` (UiColorScheme)
// and the web SDK's `globals.css`. Token-based so `appearance` overrides cascade
// (mirrors Flutter's `_applyAppearance`): set `primaryColor` and the whole tint
// family follows.
// ---------------------------------------------------------------------------

import type { VerificationAppearance } from '../types/config';

export interface UiColorScheme {
  background: string;
  backgroundSecondary: string;
  /** The soft cards' fill (the chip intro's grouped card): the secondary
   *  surface deepened with the brand colour on a light theme, so a card shows
   *  on a white page (user, 2026-12-02). Derived in resolveColors. */
  surfaceSoft: string;
  textDark: string;
  textSecondary: string;
  textMuted: string;
  border: string;
  primary: string;
  /** Text/icon color on top of `primary` (e.g. button labels). */
  onPrimary: string;
  primary50: string;
  primary100: string;
  primary200: string;
  gray300: string;
  gray400: string;
  success: string;
  successBg: string;
  error: string;
  errorBg: string;
  warning: string;
  warningBg: string;
  info: string;
  infoBg: string;
}

export const LIGHT_COLORS: UiColorScheme = {
  background: '#FFFFFF',
  backgroundSecondary: '#F3F5F9',
  surfaceSoft: '#EBECF9',
  textDark: '#121522',
  textSecondary: '#646C7D',
  // React's muted-foreground, exactly. The mobile SDKs had invented a THIRD,
  // dimmer text tier that web does not have, and it failed WCAG AA in both
  // modes: 3.79:1 on white and 2.97:1 on the default dark, dropping to 2.45:1
  // on the dark backgrounds orgs actually brand with. Nothing is gained by a
  // tier nobody can read, so it takes the same value as the tier above it, the
  // way web does with one token for both.
  textMuted: '#646C7D',
  border: '#DFE3EA',
  primary: '#5645F5',
  onPrimary: '#FFFFFF',
  primary50: '#F6F5FE',
  primary100: '#E9E7FE',
  primary200: '#D3CFFC',
  gray300: '#CDD2DC',
  gray400: '#B8BDC8',
  success: '#0DA211',
  successBg: '#D8F4DC',
  error: '#BD1B09',
  errorBg: '#FCD8D8',
  warning: '#FFC107',
  warningBg: '#FFF1D6',
  info: '#004FAF',
  infoBg: '#C8E9FF',
};

export const DARK_COLORS: UiColorScheme = {
  background: '#080A12',
  backgroundSecondary: '#191E2E',
  surfaceSoft: '#191E2E',
  textDark: '#F6F5FE',
  textSecondary: '#858B9F',
  textMuted: '#858B9F',
  border: '#262B3A',
  primary: '#7B6EF7',
  onPrimary: '#FFFFFF',
  primary50: '#1A1730',
  primary100: '#2A2651',
  primary200: '#3D3870',
  gray300: '#262B3A',
  gray400: '#646C7D',
  success: '#0DA211',
  successBg: '#0B2B0C',
  error: '#BD1B09',
  errorBg: '#2B0A0A',
  warning: '#FFC107',
  warningBg: '#2B1B00',
  info: '#004FAF',
  infoBg: '#001B3B',
};

export type ThemeMode = 'light' | 'dark';

// The shipped scale, and the basis every override derives from.
const DEFAULT_RADIUS = { xs: 8, sm: 12, md: 16, lg: 20, xl: 24, full: 999 };

/**
 * MUTABLE, so `appearance.borderRadius` can scale it.
 *
 * A mutable module object is a real trade-off, taken deliberately: 43 call sites
 * read `radius.md` directly, and threading it through context buys nothing here
 * — exactly one KYC flow is on screen at a time, and the scale is set once from
 * the resolved config before that flow renders. The alternative is a 43-site
 * refactor carrying far more risk.
 */
export const radius = { ...DEFAULT_RADIUS, md: DEFAULT_RADIUS.sm, lg: DEFAULT_RADIUS.sm, xl: DEFAULT_RADIUS.sm };

/**
 * `sm` (12) is the base — what buttons, inputs and cards use — so it is the rung
 * a consumer is choosing when they say "our corners are 4px". `xs` scales with
 * it; `md`, `lg` and `xl` are capped at it, so nothing is rounder than the
 * workflow asked for.
 *
 * `full` is deliberately untouched: it renders avatars and the camera circle,
 * and scaling it turns circles into squircles.
 */
export function applyRadiusScale(base?: number): void {
  const b = base == null || !Number.isFinite(base) ? DEFAULT_RADIUS.sm : Math.min(Math.max(base, 0), 32);
  const ratio = b / DEFAULT_RADIUS.sm;
  radius.xs = DEFAULT_RADIUS.xs * ratio;
  radius.sm = DEFAULT_RADIUS.sm * ratio;
  // No corner rounder than the workflow's own (user, 2026-12-02): the larger
  // rungs stop at its value. Circles (`full`) and the sheets' own corners
  // (FloatingSheet's SHEET_RADIUS, the display's curve) are not corners of
  // this kind and keep theirs.
  radius.md = radius.sm;
  radius.lg = radius.sm;
  radius.xl = radius.sm;
  radius.full = DEFAULT_RADIUS.full;
}
export const spacing = { xs: 4, sm: 8, md: 16, lg: 24, xl: 32 } as const;
export const sizing = {
  buttonHeight: 48,
  inputHeight: 48,
  iconSize: 24,
  avatarSize: 80,
  cameraCircleSize: 260,
} as const;

/** Font families — registered via `expo-font` (see `loadUiFonts`). */
export const fonts = {
  heading: 'BricolageGrotesque_700Bold',
  headingSemibold: 'BricolageGrotesque_600SemiBold',
  body: 'Geist_400Regular',
  bodyMedium: 'Geist_500Medium',
  bodySemibold: 'Geist_600SemiBold',
} as const;

// ---------------------------------------------------------------------------
// Color helpers — hex parsing + alpha blend (for deriving tints from primary)
// ---------------------------------------------------------------------------

interface Rgb {
  r: number;
  g: number;
  b: number;
}

function parseHex(hex: string): Rgb | null {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return null;
  const n = parseInt(m[1]!, 16);
  return { r: (n >> 16) & 0xff, g: (n >> 8) & 0xff, b: n & 0xff };
}

function toHex({ r, g, b }: Rgb): string {
  const h = (v: number) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0');
  return `#${h(r)}${h(g)}${h(b)}`;
}

/** Alpha-blends `fg` over `bg` at opacity `alpha` (0–1). */
/**
 * `color` at `alpha`, as an 8-digit hex React Native composites itself.
 *
 * Falls back to blending against `fallbackBg` when the colour is not hex (an
 * `rgb()` or a named colour), which is the old behaviour rather than a crash.
 */
export function withAlpha(color: string, alpha: number, fallbackBg: string): string {
  const parsed = parseHex(color);
  if (!parsed) return alphaBlend(color, fallbackBg, alpha);
  const byte = Math.round(Math.min(Math.max(alpha, 0), 1) * 255)
    .toString(16)
    .padStart(2, '0');
  const hex = (n: number) => Math.round(n).toString(16).padStart(2, '0');
  return `#${hex(parsed.r)}${hex(parsed.g)}${hex(parsed.b)}${byte}`;
}

function alphaBlend(fg: string, bg: string, alpha: number): string {
  const f = parseHex(fg);
  const b = parseHex(bg);
  if (!f || !b) return fg;
  return toHex({
    r: f.r * alpha + b.r * (1 - alpha),
    g: f.g * alpha + b.g * (1 - alpha),
    b: f.b * alpha + b.b * (1 - alpha),
  });
}

// ---------------------------------------------------------------------------
// Appearance mapping — overlay VerificationAppearance onto a base scheme.
// Mirrors Flutter's `_applyAppearance`: when `primaryColor` is set, derive the
// 50/100/200 tint family from it (alpha-blended over the background); an explicit
// `accentColor` overrides the 100 tint.
// ---------------------------------------------------------------------------

export function applyAppearance(
  base: UiColorScheme,
  appearance: VerificationAppearance | undefined,
): UiColorScheme {
  if (!appearance) return base;

  const background = appearance.backgroundColor ?? base.background;
  const next: UiColorScheme = {
    ...base,
    background,
    backgroundSecondary: appearance.surfaceColor ?? base.backgroundSecondary,
    border: appearance.borderColor ?? base.border,
    textDark: appearance.textColor ?? base.textDark,
    onPrimary: appearance.primaryTextColor ?? base.onPrimary,
  };

  if (appearance.primaryColor) {
    next.primary = appearance.primaryColor;
    // Real alpha, not a pre-blend. These tints are drawn on several different
    // surfaces - the sheet, a card, a pill - and pre-blending has to guess ONE
    // of them. It guessed `background`, so on a card (backgroundSecondary) the
    // 10% tint landed within 3/255 of the card it sat on and the supporting
    // documents step drew its numbered markers invisibly (user report
    // 2026-09-25). Carrying the alpha lets each one composite against whatever
    // it is actually on, which is what the web SDK's `bg-primary/10` does and
    // why it never had this bug. On `background` the result matches the old
    // pre-blend to within 1/255 - an alpha byte cannot hold 0.1 exactly - so
    // nothing that was already correct moves perceptibly.
    next.primary50 = withAlpha(appearance.primaryColor, 0.04, background);
    next.primary100 = withAlpha(appearance.primaryColor, 0.1, background);
    next.primary200 = withAlpha(appearance.primaryColor, 0.2, background);
  }
  if (appearance.accentColor) {
    next.primary100 = appearance.accentColor;
  }

  return next;
}

/**
 * The edge of a bottom sheet: a faint pale line on a dark flow, and a deeper
 * tint on a light one, so the panel stands off the page in both without the
 * line drawing the eye. Drawn from `primary` so it follows an organisation's
 * brand.
 */
export function sheetBorderColor(primary: string, mode: ThemeMode): string {
  if (mode === 'dark') return withAlpha(alphaBlend(primary, '#FFFFFF', 0.15), 0.28, '#000000');
  return alphaBlend(primary, '#FFFFFF', 0.5);
}

/** Resolves the active color scheme for a mode + appearance override. */
export function resolveColors(mode: ThemeMode, appearance?: VerificationAppearance): UiColorScheme {
  // The appearance is applied ON TOP of the active base scheme, so without the
  // dark overrides an org's LIGHT background simply overwrote the dark one and
  // the theme toggle stopped working for any branded flow.
  const forMode =
    mode === 'dark' && appearance?.dark ? { ...appearance, ...appearance.dark } : appearance;
  const colors = applyAppearance(mode === 'dark' ? DARK_COLORS : LIGHT_COLORS, forMode);
  return { ...colors, surfaceSoft: softSurface(mode, colors) };
}

/** How much of the brand colour deepens the soft cards on a light theme. */
const SOFT_SURFACE_SHADE = 0.05;

/**
 * The soft cards' fill: on a light theme the secondary surface deepened with
 * the brand colour, so a card reads on a white page as a darker shade of the
 * flow's own colour, never a grey (user, 2026-12-02); on a dark one the
 * secondary surface itself, which already stands off the background. A colour
 * that is not hex keeps the surface.
 */
export function softSurface(mode: ThemeMode, colors: Pick<UiColorScheme, 'backgroundSecondary' | 'primary'>): string {
  if (mode === 'dark') return colors.backgroundSecondary;
  if (!parseHex(colors.backgroundSecondary) || !parseHex(colors.primary)) return colors.backgroundSecondary;
  return alphaBlend(colors.primary, colors.backgroundSecondary, SOFT_SURFACE_SHADE);
}

/**
 * Surface for the KYC header chrome — mirrors Flutter's `verificationHeaderSurface`.
 * Both themes use the secondary surface, the colour the cards below it use.
 * Dark themes used a wash of the brand colour over the background, which read
 * as a pale purple band above grey cards. `mode` is kept so callers need not
 * change.
 */
export function headerSurface(colors: UiColorScheme, _mode: ThemeMode): string {
  return colors.backgroundSecondary;
}
