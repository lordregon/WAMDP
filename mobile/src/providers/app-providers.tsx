import { I18nProvider } from "@/i18n";
import { AppThemeProvider } from "@/theme";
import { AppSessionProvider } from "@/view-models/app-session-context";
import { DrawerProvider } from "@/view-models/drawer-context";
import { ModelProvider } from "@/view-models/model-context";
import type { ReactNode } from "react";

export function AppProviders({ children }: { children: ReactNode }) {
  return (
    <AppThemeProvider>
      <I18nProvider>
        <AppSessionProvider>
          <ModelProvider>
            <DrawerProvider>{children}</DrawerProvider>
          </ModelProvider>
        </AppSessionProvider>
      </I18nProvider>
    </AppThemeProvider>
  );
}
