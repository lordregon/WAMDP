/**
 * Permissions of the mobile app (#131) — the same codes as the backend and the web portal, so a screen
 * asks for `documents:manage` rather than "is this person staff?".
 *
 * The app is used by members, guests and document managers; platform administrators stay on the web
 * portal. `DemoRole` stands in for the signed-in user while the screens are being built (no real login
 * yet): it maps to a set of permissions, and the tab bar and the screens read that set.
 */
export type DemoRole = "member" | "guest" | "contributor" | "manager";

export type MobilePermission =
  | "conversations:create"
  | "conversations:read"
  | "answers:save"
  | "documents:read"
  | "documents:offline"
  | "documents:manage"
  | "import:use";

/** What each demo role may do. Members and contributors differ only by the document-management rights. */
const ROLE_PERMISSIONS: Record<DemoRole, MobilePermission[]> = {
  member: ["conversations:create", "conversations:read", "answers:save", "documents:read", "documents:offline"],
  guest: ["conversations:read", "documents:read"],
  contributor: ["conversations:create", "conversations:read", "answers:save", "documents:read", "documents:offline"],
  // The document manager: also gets the Import screen (upload + processing).
  manager: [
    "conversations:create",
    "conversations:read",
    "answers:save",
    "documents:read",
    "documents:offline",
    "documents:manage",
    "import:use",
  ],
};

export const DEMO_ROLES: DemoRole[] = ["member", "guest", "contributor", "manager"];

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
