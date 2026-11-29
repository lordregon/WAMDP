import { DEMO_DEVICES, demoUser, demoSync } from "@/demo/demo-data";
import type { DeviceSummary, SyncSummary, UserSummary } from "@/models";
import type { DemoRole } from "@/services/permissions";

/**
 * Session of the app (#131) — a demo session for now.
 *
 * The real session (Google sign-in, token pair in secure storage, refresh on 401) comes with the
 * authentication issue; here the "signed-in" user only depends on the demo role, so a reviewer can see
 * every variant of the screens.
 */
export interface Session {
  user: UserSummary;
  devices: DeviceSummary[];
  sync: SyncSummary;
  /** True while there is no backend session. */
  demo: boolean;
}

export function demoSession(role: DemoRole): Session {
  return { user: demoUser(role), devices: DEMO_DEVICES, sync: demoSync(role), demo: true };
}
