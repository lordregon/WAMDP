/**
 * Orvia theme tokens for the mobile app — the same palette as the web portal.
 *
 * The colours come from the portal (primary #096DD9, the deep #023B95 of the logo gradient, the
 * success/danger/warning of its badges); the surfaces are the portal's greys. `global.css` mirrors
 * these as Tailwind tokens so `className` and inline styles agree.
 *
 * The dark palette is not a dimmed copy of the light one: the surfaces are deeper and the borders a
 * touch brighter, so cards still read as cards on an OLED screen, and the brand blue is lightened
 * (#5AA8FF) to keep AA contrast on dark surfaces.
 */
export type ThemeMode = "light" | "dark" | "system";

export interface ThemeColors {
  /** Brand blue, the primary action colour of the portal. */
  primary: string;
  /** The deep blue of the logo gradient, used for brand surfaces (login, splash). */
  primaryDeep: string;
  /** Pale blue tint, for selected chips and the user bubble. */
  primarySoft: string;
  background: string;
  /** Card surface, one step above the background. */
  card: string;
  /** A raised card (sheet, composer, floating menu). */
  cardElevated: string;
  cardMuted: string;
  border: string;
  /** A brighter border for the top edge of a raised card, so it separates on dark. */
  borderStrong: string;
  text: string;
  textMuted: string;
  success: string;
  successSoft: string;
  danger: string;
  dangerSoft: string;
  warning: string;
  warningSoft: string;
  /** Behind images and document previews. */
  preview: string;
  overlay: string;
}

export const LIGHT: ThemeColors = {
  primary: "#096DD9",
  primaryDeep: "#023B95",
  primarySoft: "#E8F1FC",
  background: "#F7F8FA",
  card: "#FFFFFF",
  cardElevated: "#FFFFFF",
  cardMuted: "#F1F3F5",
  border: "#E3E6EA",
  borderStrong: "#D3D8DE",
  text: "#121417",
  textMuted: "#68707B",
  success: "#15803D",
  successSoft: "#E7F6EC",
  danger: "#B91C1C",
  dangerSoft: "#FDECEC",
  warning: "#B45309",
  warningSoft: "#FDF3E3",
  preview: "#EDEFF2",
  overlay: "rgba(0,0,0,0.35)",
};

export const DARK: ThemeColors = {
  // Lighter blue than the portal's #096DD9: on a dark surface the original reads too heavy.
  primary: "#5AA8FF",
  primaryDeep: "#0A1F3D",
  primarySoft: "#16283F",
  // Deeper than before, so the cards (two steps above) stand out.
  background: "#0B0E12",
  card: "#151A20",
  cardElevated: "#1A2027",
  cardMuted: "#1E252D",
  // Borders are visible enough to draw the cards, without looking like a wireframe.
  border: "#2B343E",
  borderStrong: "#3A4550",
  text: "#F1F4F8",
  textMuted: "#A6B0BD",
  success: "#5CD68A",
  successSoft: "#12291B",
  danger: "#FF7B72",
  dangerSoft: "#2A1416",
  warning: "#FFC759",
  warningSoft: "#2A2110",
  preview: "#1E252D",
  overlay: "rgba(0,0,0,0.6)",
};

export const RADIUS = { sm: 8, md: 12, lg: 18, pill: 999 } as const;

export const SPACING = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const;
