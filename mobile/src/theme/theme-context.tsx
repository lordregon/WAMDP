import type { ThemePreference } from "@/models/preferences";
import { loadSavedTheme, saveTheme } from "@/services";
import {
  DarkTheme,
  DefaultTheme,
  ThemeProvider as RNThemeProvider,
} from "expo-router/react-navigation";
import React, { createContext, use, useCallback, useEffect, useMemo, useState } from "react";
import { Platform, useColorScheme } from "react-native";
import { SafeAreaListener } from "react-native-safe-area-context";
import { Uniwind } from "uniwind";

interface AppThemeContextValue {
  themePreference: ThemePreference;
  resolvedScheme: "light" | "dark";
  setThemePreference: (next: ThemePreference) => Promise<void>;
  cycleThemePreference: () => Promise<void>;
}

const THEME_CYCLE: ThemePreference[] = ["system", "light", "dark"];

function applyPlatformTheme(next: ThemePreference): void {
  Uniwind.setTheme(next);
  if (Platform.OS === "web" && typeof document !== "undefined") {
    const { classList } = document.documentElement;
    classList.remove("light", "dark");
    if (next === "light" || next === "dark") {
      classList.add(next);
    }
  }
}

const AppThemeContext = createContext<AppThemeContextValue | null>(null);

export function AppThemeProvider({ children }: { children: React.ReactNode }) {
  const systemScheme = useColorScheme();
  const [themePreference, setThemePreferenceState] = useState<ThemePreference>("system");

  useEffect(() => {
    let active = true;
    loadSavedTheme()
      .then((saved) => {
        if (active && saved) {
          setThemePreferenceState(saved);
          applyPlatformTheme(saved);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const setThemePreference = useCallback(async (next: ThemePreference) => {
    setThemePreferenceState(next);
    applyPlatformTheme(next);
    await saveTheme(next);
  }, []);

  const cycleThemePreference = useCallback(async () => {
    const idx = THEME_CYCLE.indexOf(themePreference);
    const next = THEME_CYCLE[(idx + 1) % THEME_CYCLE.length];
    await setThemePreference(next);
  }, [themePreference, setThemePreference]);

  const resolvedScheme: "light" | "dark" =
    themePreference === "system"
      ? systemScheme === "dark"
        ? "dark"
        : "light"
      : themePreference;

  const value = useMemo<AppThemeContextValue>(
    () => ({
      themePreference,
      resolvedScheme,
      setThemePreference,
      cycleThemePreference,
    }),
    [themePreference, resolvedScheme, setThemePreference, cycleThemePreference],
  );

  return (
    <AppThemeContext value={value}>
      <RNThemeProvider value={resolvedScheme === "dark" ? DarkTheme : DefaultTheme}>
        <SafeAreaListener onChange={({ insets }) => Uniwind.updateInsets(insets)}>
          {children}
        </SafeAreaListener>
      </RNThemeProvider>
    </AppThemeContext>
  );
}

export function useAppTheme(): AppThemeContextValue {
  const ctx = use(AppThemeContext);
  if (!ctx) {
    throw new Error("useAppTheme must be used within an AppThemeProvider");
  }
  return ctx;
}
