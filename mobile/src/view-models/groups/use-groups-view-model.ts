import { useMemo, useState } from "react";

import { demoGroups } from "@/demo/demo-groups";
import type { ScreenState } from "@/models";
import { useSession } from "@/services/auth/session-provider";

/**
 * View-model of "Mes groupes" (#131): the groups the signed-in person belongs to, from the demo data of
 * their role. No fetching yet — the API call comes with the groups issue.
 */
export function useGroupsViewModel() {
  const { role } = useSession();
  const [state, setState] = useState<ScreenState>("default");

  const groups = useMemo(() => (state === "empty" ? [] : demoGroups(role)), [role, state]);

  const totalMembers = useMemo(() => groups.reduce((sum, group) => sum + group.memberCount, 0), [groups]);

  return { groups, totalMembers, state, setState };
}
