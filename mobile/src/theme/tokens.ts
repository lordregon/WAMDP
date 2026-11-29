/**
 * Orvia theme tokens for the mobile app — the same palette as the web portal.
 *
 * The colours come from the portal (primary #096DD9, the deep #023B95 of the logo gradient, the
 * success/danger/warning of its badges); the surfaces are the portal's greys. `global.css` mirrors
 * these as Tailwind tokens so `className` and inline styles agree.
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
  card: string;
  cardMuted: string;
  border: string;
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
  cardMuted: "#F1F3F5",
  border: "#E3E6EA",
  text: "#121417",
  textMuted: "#6B7280",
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
  primary: "#4C9EF5",
  primaryDeep: "#0B2A5B",
  primarySoft: "#15263A",
  background: "#101214",
  card: "#181B1F",
  cardMuted: "#20242A",
  border: "#2A2F36",
  text: "#ECEEF1",
  textMuted: "#9BA3AE",
  success: "#4ADE80",
  successSoft: "#122A1B",
  danger: "#F87171",
  dangerSoft: "#2A1414",
  warning: "#FBBF24",
  warningSoft: "#2A2010",
  preview: "#20242A",
  overlay: "rgba(0,0,0,0.5)",
};

export const RADIUS = { sm: 8, md: 12, lg: 18, pill: 999 } as const;

export const SPACING = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const;
