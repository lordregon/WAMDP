import type { ReactNode } from "react";

import { I18nProvider } from "@/i18n";
import { SessionProvider } from "@/services/auth/session-provider";
import { ThemeProvider } from "@/theme/theme-provider";

/** The providers every screen can rely on: theme (light/dark), language (fr/en) and the demo session. */
export function AppProviders({ children }: { children: ReactNode }) {
  return (
    <ThemeProvider>
      <I18nProvider>
        <SessionProvider>{children}</SessionProvider>
      </I18nProvider>
    </ThemeProvider>
  );
}
