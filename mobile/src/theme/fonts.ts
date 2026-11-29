/**
 * Fonts of the app: Glacial Indifference, the family of the web portal.
 *
 * The files are bundled from `assets/fonts` and registered in the root layout with `expo-font`;
 * `FONTS.brand` is used for titles, buttons and the brand, the system font for body text and chat.
 */
export const FONTS = {
  /** Glacial Bold — screen titles, brand, buttons. */
  brand: "Glacial-Bold",
  /** Glacial Regular — subtitles and short labels. */
  brandRegular: "Glacial-Regular",
} as const;

/** Weights used with the system font for body copy and chat messages. */
export const SYSTEM_FONT = undefined;
