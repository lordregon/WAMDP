export type AppLocale = "fr" | "en";

export type ThemePreference = "system" | "light" | "dark";

export type ToolAccessMode = "auto" | "on_demand" | "always";

export interface AppPreferences {
  locale: AppLocale;
  theme: ThemePreference;
  hapticFeedback: boolean;
  extendedThinking: boolean;
  selectedModel: string;
}
