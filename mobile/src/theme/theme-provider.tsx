import { createContext, use, useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { Appearance, useColorScheme } from "react-native";

import { DARK, LIGHT, type ThemeColors, type ThemeMode } from "@/theme/tokens";

interface ThemeValue {
  mode: ThemeMode;
  setMode: (mode: ThemeMode) => void;
  /** `light` or `dark`, after resolving `system`. */
  resolved: "light" | "dark";
  colors: ThemeColors;
}

const ThemeContext = createContext<ThemeValue | null>(null);

/**
 * Light, dark and system themes (#131). The tokens live in `theme/tokens.ts` and are mirrored in
 * `global.css`, so both `className` and inline styles follow the same palette.
 */
export function ThemeProvider({ children }: { children: ReactNode }) {
  const systemScheme = useColorScheme();
  const [mode, setModeState] = useState<ThemeMode>("system");

  const setMode = useCallback((next: ThemeMode) => {
    setModeState(next);
    // Drives the `light`/`dark` variants of the Tailwind tokens.
    Appearance.setColorScheme(next === "system" ? "auto" : next);
  }, []);

  useEffect(() => {
    Appearance.setColorScheme(mode === "system" ? "auto" : mode);
  }, [mode]);

  const resolved = mode === "system" ? (systemScheme === "dark" ? "dark" : "light") : mode;

  const value = useMemo<ThemeValue>(
    () => ({ mode, setMode, resolved, colors: resolved === "dark" ? DARK : LIGHT }),
    [mode, resolved, setMode]
  );

  return <ThemeContext value={value}>{children}</ThemeContext>;
}

export function useTheme(): ThemeValue {
  const value = use(ThemeContext);
  if (!value) {
    throw new Error("useTheme must be used inside <ThemeProvider>");
  }
  return value;
}
