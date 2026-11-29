import { useSession } from "@/services/auth/session-provider";
import { permissionsFor } from "@/services/permissions";

/** View-model of the Profile screen (#131): the demo session, the language/theme switches, the role. */
export function useProfileViewModel() {
  const { session, role, setRole, permissions } = useSession();

  /** What the person may do, as the profile lists it. */
  const capabilities = [
    { key: "canSave", granted: permissions.includes("answers:save") },
    { key: "canOffline", granted: permissions.includes("documents:offline") },
    { key: "canImport", granted: permissions.includes("import:use") },
  ] as const;

  return {
    user: session.user,
    devices: session.devices,
    sync: session.sync,
    role,
    setRole,
    permissions: permissionsFor(role),
    capabilities,
  };
}
