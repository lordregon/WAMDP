/**
 * Permissions of the mobile app (#131) — the same codes as the backend and the web portal, so a screen
 * asks for `documents:manage` rather than "is this person staff?".
 *
 * The app is used by students, staff and guests; platform and school administrators stay on the web
 * portal. `DemoRole` stands in for the signed-in user while the screens are being built (no real login
 * yet): it maps to a set of permissions, and the tab bar and the screens read that set.
 */
export type DemoRole = "student" | "guest" | "staff" | "staffManager";

export type MobilePermission =
  | "conversations:create"
  | "conversations:read"
  | "answers:save"
  | "documents:read"
  | "documents:offline"
  | "documents:manage"
  | "import:use";

/** What each demo role may do. Students and staff differ only by the document-management rights. */
const ROLE_PERMISSIONS: Record<DemoRole, MobilePermission[]> = {
  student: ["conversations:create", "conversations:read", "answers:save", "documents:read", "documents:offline"],
  guest: ["conversations:read", "documents:read"],
  staff: ["conversations:create", "conversations:read", "answers:save", "documents:read", "documents:offline"],
  // Staff with the document-management permission: also gets the Import screen (upload + processing).
  staffManager: [
    "conversations:create",
    "conversations:read",
    "answers:save",
    "documents:read",
    "documents:offline",
    "documents:manage",
    "import:use",
  ],
};

export const DEMO_ROLES: DemoRole[] = ["student", "guest", "staff", "staffManager"];

export function permissionsFor(role: DemoRole): MobilePermission[] {
  return ROLE_PERMISSIONS[role];
}

export function roleCan(role: DemoRole, permission: MobilePermission): boolean {
  return ROLE_PERMISSIONS[role].includes(permission);
}

/** A tab is visible when the role holds its permission; `profile` is always visible. */
export interface TabDefinition {
  name: "chat" | "library" | "import" | "saved" | "profile";
  requires?: MobilePermission;
}

export const TABS: TabDefinition[] = [
  { name: "chat" },
  { name: "library" },
  { name: "import", requires: "import:use" },
  { name: "saved", requires: "answers:save" },
  { name: "profile" },
];

export function visibleTabs(role: DemoRole): TabDefinition[] {
  return TABS.filter((tab) => !tab.requires || roleCan(role, tab.requires));
}
