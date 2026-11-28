/** The user who created a group ("created by" in the list and on the group page). */
export interface GroupCreator {
  id: string;
  fullName: string;
  email: string;
}

/** A group as `GET /groups` and `GET /groups/{id}` return it (GroupDetailEntity in the API). */
export interface GroupEntity {
  id: string;
  schoolId: string;
  /** Name of the school, so the list can show it without a second lookup. */
  schoolName: string;
  name: string;
  /** `class`, `department` or `team`. */
  type: string;
  /** Number of members (`group_members`). */
  memberCount: number;
  /** Null for groups created before the creator was recorded, and after the creator is deleted. */
  createdBy: GroupCreator | null;
  createdAt: string;
  updatedAt: string;
}

export interface PaginatedGroups {
  data: GroupEntity[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

/** A row of `GET /groups/{id}/members`. */
export interface GroupMember {
  userId: string;
  fullName: string;
  email: string;
  status: string;
  /** When the user joined the group. */
  addedAt: string;
}

export interface PaginatedGroupMembers {
  data: GroupMember[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  /** Members added in the last 30 days, shown above the roster. */
  addedLast30Days?: number;
}

export interface GroupListFilter {
  page?: number;
  limit?: number;
  /** Part of the group name. */
  search?: string;
  /** `class`, `department`, `team`; omitted (or `ALL`) means every type. */
  type?: string;
  /** Only for a platform admin; a school admin is scoped by the API. */
  schoolId?: string;
}

export interface GroupMemberListFilter {
  page?: number;
  limit?: number;
  /** Part of the member name or email. */
  search?: string;
}

export interface CreateGroupPayload {
  schoolId: string;
  name: string;
  type?: string;
}

export interface UpdateGroupPayload {
  name?: string;
  type?: string;
}

/** The group types the API accepts (`GROUP_TYPES` in the DTO), with the label the portal shows. */
export const GROUP_TYPE_OPTIONS = [
  { key: 'class', label: 'Class', icon: 'ti ti-school' },
  { key: 'department', label: 'Department', icon: 'ti ti-building' },
  { key: 'team', label: 'Team', icon: 'ti ti-users-group' }
] as const;

export const GROUP_TYPE_ALL = 'ALL';
