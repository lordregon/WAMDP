import { createContext, use, useCallback, useMemo, useState, type ReactNode } from "react";

import { demoSession, type Session } from "@/services/auth/session";
import { permissionsFor, roleCan, visibleTabs, type DemoRole, type MobilePermission } from "@/services/permissions";

interface SessionValue {
  role: DemoRole;
  setRole: (role: DemoRole) => void;
  session: Session;
  permissions: MobilePermission[];
  can: (permission: MobilePermission) => boolean;
  /** The tabs this role may see; the tab layout reads it, the screens never do. */
  tabs: ReturnType<typeof visibleTabs>;
}

const SessionContext = createContext<SessionValue | null>(null);

/**
 * Who is using the app (#131).
 *
 * There is no sign-in yet: the role is a demo switch on the Profile screen, and everything visible
 * (tabs, import screen, saved answers) is derived from its permissions rather than from the role name.
 */
export function SessionProvider({ children }: { children: ReactNode }) {
  const [role, setRole] = useState<DemoRole>("student");

  const can = useCallback((permission: MobilePermission) => roleCan(role, permission), [role]);

  const value = useMemo<SessionValue>(
    () => ({
      role,
      setRole,
      session: demoSession(role),
      permissions: permissionsFor(role),
      can,
      tabs: visibleTabs(role),
    }),
    [role, can]
  );

  return <SessionContext value={value}>{children}</SessionContext>;
}

export function useSession(): SessionValue {
  const value = use(SessionContext);
  if (!value) {
    throw new Error("useSession must be used inside <SessionProvider>");
  }
  return value;
}
