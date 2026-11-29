import type { AppLocale, ThemePreference } from "@/models/preferences";
import { localStorage } from "./database";

const PREF_KEYS = {
  LOCALE: "locale",
  THEME: "theme",
  HAPTIC_FEEDBACK: "haptic_feedback",
  SELECTED_MODEL: "selected_model",
  EXTENDED_THINKING: "extended_thinking",
} as const;

export async function loadSavedLocale(): Promise<AppLocale | null> {
  const raw = await localStorage.getPreference(PREF_KEYS.LOCALE);
  return raw === "fr" || raw === "en" ? raw : null;
}

export async function saveLocale(locale: AppLocale): Promise<void> {
  await localStorage.setPreference(PREF_KEYS.LOCALE, locale);
}

export async function loadSavedTheme(): Promise<ThemePreference | null> {
  const raw = await localStorage.getPreference(PREF_KEYS.THEME);
  return raw === "system" || raw === "light" || raw === "dark" ? raw : null;
}

export async function saveTheme(theme: ThemePreference): Promise<void> {
  await localStorage.setPreference(PREF_KEYS.THEME, theme);
}

export async function loadHapticFeedback(): Promise<boolean | null> {
  const raw = await localStorage.getPreference(PREF_KEYS.HAPTIC_FEEDBACK);
  if (raw === "true") return true;
  if (raw === "false") return false;
  return null;
}

export async function saveHapticFeedback(enabled: boolean): Promise<void> {
  await localStorage.setPreference(PREF_KEYS.HAPTIC_FEEDBACK, String(enabled));
}

export async function loadExtendedThinking(): Promise<boolean | null> {
  const raw = await localStorage.getPreference(PREF_KEYS.EXTENDED_THINKING);
  if (raw === "true") return true;
  if (raw === "false") return false;
  return null;
}

export async function saveExtendedThinking(enabled: boolean): Promise<void> {
  await localStorage.setPreference(PREF_KEYS.EXTENDED_THINKING, String(enabled));
}
