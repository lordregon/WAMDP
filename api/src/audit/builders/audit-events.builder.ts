import { AuditAction, AuditCategory } from '../constants/audit-events.constants.js';
import type { AuditActor, RecordAuditEventInput } from '../dto/record-audit-event.input.js';
import type { AuditRequestContext } from '../utils/audit-request-context.util.js';

/**
 * One builder per audited event, so every caller records the same shape.
 *
 *   await this.audit.record(
 *     AuditEvents.loginFailure({ email, reason: 'invalid_credentials', method: 'password' },
 *       auditContextFromRequest(req)),
 *   );
 *
 * Rule: record exactly one event per thing that happened. If a request already
 * recorded an event and then throws a 403, the access_denied filter skips it.
 */

export type LoginMethod = 'password' | 'google';

export type LoginFailureReason =
  | 'invalid_credentials'
  | 'account_suspended'
  | 'account_locked'
  | 'school_deactivated'
  | 'not_admin'
  | 'invalid_google_token'
  | 'domain_not_allowed'
  | 'unknown_user';

export type TokenRefreshFailureReason =
  | 'invalid_token'
  | 'expired'
  | 'revoked'
  | 'reused'
  | 'user_suspended'
  | 'school_deactivated'
  | 'session_not_found';

export type SessionRevocationReason = 'admin_action' | 'user_suspended' | 'token_reuse' | 'user_request';

/** The mutable fields of a school, as they were before a change or became after it (#50). */
export interface SchoolSnapshot {
  name: string;
  status: string;
  domains: string[];
  settings: unknown;
}

/** `{ before, after }` for one changed field. */
export type FieldChange = { before: unknown; after: unknown };

/** The fields a school or domain change actually touched, keyed by field name. */
export type SchoolChanges = Record<string, FieldChange>;

/** The fields a user or group edit actually touched, keyed by field name. */
export type UserChanges = Record<string, FieldChange>;
export type GroupChanges = Record<string, FieldChange>;

const anonymous: AuditActor = { userId: null, role: null, schoolId: null };

/**
 * Stamps `audit_events.school_id` with the target school rather than `actor.schoolId`, so
 * platform-admin and multi-school actions remain visible to that school's admins and do not leak.
 */
function targetSchoolActor(actor: AuditActor | null | undefined, schoolId: string): AuditActor {
  return {
    userId: actor?.userId ?? null,
    role: actor?.role ?? null,
    schoolId,
  };
}

/**
 * Same idea for an event whose subject may not have a single school (a user with several, a platform
 * role): stamp the known school when there is one, otherwise keep the actor's own school.
 */
function actorForSubject(actor: AuditActor | null | undefined, schoolId?: string | null): AuditActor {
  return schoolId ? targetSchoolActor(actor, schoolId) : (actor ?? anonymous);
}

export const AuditEvents = {
  loginSuccess(
    p: { userId: string; role?: string | null; schoolId?: string | null; method: LoginMethod; sessionId?: string },
    context: AuditRequestContext,
  ): RecordAuditEventInput {
    return {
      category: AuditCategory.AUTHENTICATION,
      action: AuditAction.LOGIN_SUCCESS,
      actor: { userId: p.userId, role: p.role, schoolId: p.schoolId },
      entity: { type: 'user', id: p.userId },
      details: { method: p.method, sessionId: p.sessionId },
      context,
    };
  },

  /** Records the attempted email and IP. Never pass the password. */
  loginFailure(
    p: { email: string; reason: LoginFailureReason; method: LoginMethod; userId?: string | null },
    context: AuditRequestContext,
  ): RecordAuditEventInput {
    return {
      category: AuditCategory.AUTHENTICATION,
      action: AuditAction.LOGIN_FAILURE,
      actor: anonymous,
      entity: { type: 'user', id: p.userId ?? null },
      details: { email: p.email.trim().toLowerCase(), reason: p.reason, method: p.method },
      context,
    };
  },

  logout(
    p: { userId: string; role?: string | null; schoolId?: string | null; sessionId: string },
    context: AuditRequestContext,
  ): RecordAuditEventInput {
    return {
      category: AuditCategory.AUTHENTICATION,
      action: AuditAction.LOGOUT,
      actor: { userId: p.userId, role: p.role, schoolId: p.schoolId },
      entity: { type: 'session', id: p.sessionId },
      context,
    };
  },

  /** Never pass the refresh token itself; the session id is enough to investigate. */
  tokenRefreshFailure(
    p: { reason: TokenRefreshFailureReason; userId?: string | null; sessionId?: string | null },
    context: AuditRequestContext,
  ): RecordAuditEventInput {
    return {
      category: AuditCategory.AUTHENTICATION,
      action: AuditAction.TOKEN_REFRESH_FAILURE,
      actor: { userId: p.userId ?? null },
      entity: { type: 'session', id: p.sessionId ?? null },
      details: { reason: p.reason },
      context,
    };
  },

  /** `revokedBy` is the admin who revoked it; omit when the system revoked it. */
  sessionRevoked(
    p: {
      sessionId: string;
      ownerUserId: string;
      reason: SessionRevocationReason;
      revokedBy?: AuditActor | null;
    },
    context: AuditRequestContext,
  ): RecordAuditEventInput {
    return {
      category: AuditCategory.AUTHENTICATION,
      action: AuditAction.SESSION_REVOKED,
      actor: p.revokedBy ?? anonymous,
      entity: { type: 'session', id: p.sessionId },
      details: { ownerUserId: p.ownerUserId, reason: p.reason },
      context,
    };
  },

  userInvited(
    p: {
      invitedUserId: string;
      email: string;
      schoolId?: string | null;
      /** Group the invited user joined, when the invitation named one (#58). */
      groupId?: string | null;
      invitedBy?: AuditActor | null;
    },
    context: AuditRequestContext,
  ): RecordAuditEventInput {
    return {
      category: AuditCategory.IDENTITY_ACCESS,
      action: AuditAction.USER_INVITED,
      actor: actorForSubject(p.invitedBy, p.schoolId),
      entity: { type: 'user', id: p.invitedUserId },
      details: { email: p.email.trim().toLowerCase(), schoolId: p.schoolId ?? null, groupId: p.groupId ?? null },
      context,
    };
  },

  /**
   * A user's profile or status was edited (`PATCH /users/:id`, #51, §4.5).
   *
   * `changes` holds only the fields that moved, each as `{ before, after }` (`fullName`, `email`,
   * `status`); the caller records nothing at all when the payload changes nothing. Status transitions have
   * their own events (`user_suspended` / `user_reactivated`), so this one never carries `status` alone.
   *
   * `schoolId` is passed to `targetSchoolActor`, so a school admin sees the row (and a platform admin's
   * action on that school's user does not land on the platform pseudo-school).
   */
  userUpdated(
    p: {
      userId: string;
      email: string;
      schoolId?: string | null;
      changes: UserChanges;
      updatedBy?: AuditActor | null;
    },
    context: AuditRequestContext,
  ): RecordAuditEventInput {
    return {
      category: AuditCategory.IDENTITY_ACCESS,
      action: AuditAction.USER_UPDATED,
      actor: actorForSubject(p.updatedBy, p.schoolId),
      entity: { type: 'user', id: p.userId },
      details: {
        userId: p.userId,
        email: p.email.trim().toLowerCase(),
        schoolId: p.schoolId ?? null,
        changes: p.changes,
      },
      context,
    };
  },

  /**
   * A user was suspended (`PATCH /users/:id/suspend`, #51, §4.5): the account is blocked and its sessions
   * are revoked (each revocation is its own `session_revoked` row).
   */
  userSuspended(
    p: {
      userId: string;
      email: string;
      previousStatus: string;
      schoolId?: string | null;
      suspendedBy?: AuditActor | null;
    },
    context: AuditRequestContext,
  ): RecordAuditEventInput {
    return {
      category: AuditCategory.IDENTITY_ACCESS,
      action: AuditAction.USER_SUSPENDED,
      actor: actorForSubject(p.suspendedBy, p.schoolId),
      entity: { type: 'user', id: p.userId },
      details: {
        userId: p.userId,
        email: p.email.trim().toLowerCase(),
        schoolId: p.schoolId ?? null,
        changes: { status: { before: p.previousStatus, after: 'SUSPENDED' } },
      },
      context,
    };
  },

  /**
   * A suspended user was reactivated (`PATCH /users/:id/reactivate`, #51, §4.5). `nextStatus` is `ACTIVE`,
   * or `INVITED` when the suspension hit a user who never finished the invitation.
   */
  userReactivated(
    p: {
      userId: string;
      email: string;
      previousStatus: string;
      nextStatus: string;
      schoolId?: string | null;
      reactivatedBy?: AuditActor | null;
    },
    context: AuditRequestContext,
  ): RecordAuditEventInput {
    return {
      category: AuditCategory.IDENTITY_ACCESS,
      action: AuditAction.USER_REACTIVATED,
      actor: actorForSubject(p.reactivatedBy, p.schoolId),
      entity: { type: 'user', id: p.userId },
      details: {
        userId: p.userId,
        email: p.email.trim().toLowerCase(),
        schoolId: p.schoolId ?? null,
        changes: { status: { before: p.previousStatus, after: p.nextStatus } },
      },
      context,
    };
  },

  passwordSetup(
    p: { userId: string; email: string; role?: string | null; schoolId?: string | null },
    context: AuditRequestContext,
  ): RecordAuditEventInput {
    return {
      category: AuditCategory.IDENTITY_ACCESS,
      action: AuditAction.PASSWORD_SETUP,
      actor: { userId: p.userId, role: p.role ?? null, schoolId: p.schoolId ?? null },
      entity: { type: 'user', id: p.userId },
      details: { email: p.email.trim().toLowerCase(), method: 'setup_token' },
      context,
    };
  },

  /**
   * A user's role in one school was created or changed. `previousRole` is null when the
   * assignment did not exist before.
   */
  roleAssigned(
    p: {
      userId: string;
      email: string;
      schoolId: string;
      role: string;
      previousRole?: string | null;
      /** Group of the assignment (POST /assignments); left out of the details when not given. */
      groupId?: string | null;
      assignedBy?: AuditActor | null;
    },
    context: AuditRequestContext,
  ): RecordAuditEventInput {
    return {
      category: AuditCategory.IDENTITY_ACCESS,
      action: AuditAction.ROLE_ASSIGNED,
      actor: targetSchoolActor(p.assignedBy, p.schoolId),
      entity: { type: 'user', id: p.userId },
      details: {
        email: p.email.trim().toLowerCase(),
        schoolId: p.schoolId,
        ...(p.groupId !== undefined ? { groupId: p.groupId } : {}),
        role: p.role,
        previousRole: p.previousRole ?? null,
      },
      context,
    };
  },

  /**
   * A custom role was created through `POST /roles` (#52, section 4.5): its name, scope and permission set.
   *
   * `permissionsBefore` is empty by definition (the role did not exist); the full `permissionsAfter` list
   * is stored rather than a count, so the trail shows exactly which capabilities the new role handed out.
   */
  roleCreated(
    p: {
      roleId: string;
      role: string;
      scope: string;
      permissionsAfter: string[];
      createdBy?: AuditActor | null;
    },
    context: AuditRequestContext,
  ): RecordAuditEventInput {
    return {
      category: AuditCategory.IDENTITY_ACCESS,
      action: AuditAction.ROLE_CREATED,
      actor: p.createdBy ?? anonymous,
      entity: { type: 'role', id: p.roleId },
      details: {
        role: p.role,
        scope: p.scope,
        permissionsBefore: [],
        permissionsAfter: [...p.permissionsAfter].sort(),
      },
      context,
    };
  },

  /**
   * A custom role was edited through `PATCH /roles/:id` (#45, #52): its name, scope and/or permission set.
   *
   * `previousName` / `previousScope` keep the before-values of the fields that can move, so a scope-only
   * edit is still readable in the trail. `permissionsBefore` / `permissionsAfter` are the whole sets
   * either side of the change and `addedPermissions` / `removedPermissions` are their difference, so the
   * permission change is readable in `details` without diffing two role snapshots (#52).
   */
  roleUpdated(
    p: {
      roleId: string;
      role: string;
      previousName: string;
      previousScope: string;
      scope: string;
      permissionsBefore: string[];
      permissionsAfter: string[];
      addedPermissions: string[];
      removedPermissions: string[];
      updatedBy?: AuditActor | null;
    },
    context: AuditRequestContext,
  ): RecordAuditEventInput {
    return {
      category: AuditCategory.IDENTITY_ACCESS,
      action: AuditAction.ROLE_UPDATED,
      actor: p.updatedBy ?? anonymous,
      entity: { type: 'role', id: p.roleId },
      details: {
        role: p.role,
        previousName: p.previousName,
        previousScope: p.previousScope,
        scope: p.scope,
        permissionsBefore: [...p.permissionsBefore].sort(),
        permissionsAfter: [...p.permissionsAfter].sort(),
        addedPermissions: [...p.addedPermissions].sort(),
        removedPermissions: [...p.removedPermissions].sort(),
      },
      context,
    };
  },

  /**
   * An unused custom role was deleted (`DELETE /roles/:id`, #46, #52).
   *
   * `permissions` is the set the role granted when it went away (the "before" side of a deletion: after
   * it, nothing is granted). `documentAccessRulesRemoved` counts the `document_access` rules that
   * cascaded away with the role, so the trail says what the publish state of those documents lost.
   *
   * `assignmentRecordsRemoved` counts the `user_assignments` rows the cascade removed: normally only
   * soft-deleted tombstones (a role with an active assignment is refused), kept for the mobile delta sync
   * (#49), so the trail does not lose them silently.
   */
  roleDeleted(
    p: {
      roleId: string;
      role: string;
      scope: string;
      permissions: string[];
      documentAccessRulesRemoved: number;
      assignmentRecordsRemoved: number;
      deletedBy?: AuditActor | null;
    },
    context: AuditRequestContext,
  ): RecordAuditEventInput {
    return {
      category: AuditCategory.IDENTITY_ACCESS,
      action: AuditAction.ROLE_DELETED,
      actor: p.deletedBy ?? anonymous,
      entity: { type: 'role', id: p.roleId },
      details: {
        role: p.role,
        scope: p.scope,
        permissions: [...p.permissions].sort(),
        documentAccessRulesRemoved: p.documentAccessRulesRemoved,
        assignmentRecordsRemoved: p.assignmentRecordsRemoved,
      },
      context,
    };
  },

  /**
   * A school was registered (`POST /schools`, #50, §4.5). `before` is null: there was no school.
   *
   * The `after` snapshot carries the mutable fields the platform cares about; `settings` goes through
   * `redactSecrets()` like every other detail, so a provider key stored there is stored as "[REDACTED]".
   */
  schoolCreated(
    p: { schoolId: string; snapshot: SchoolSnapshot; createdBy?: AuditActor | null },
    context: AuditRequestContext,
  ): RecordAuditEventInput {
    return {
      category: AuditCategory.IDENTITY_ACCESS,
      action: AuditAction.SCHOOL_CREATED,
      actor: targetSchoolActor(p.createdBy, p.schoolId),
      entity: { type: 'school', id: p.schoolId },
      details: { schoolId: p.schoolId, school: p.snapshot.name, before: null, after: p.snapshot },
      context,
    };
  },

  /**
   * A school's name, settings or allowed domains were edited (`PATCH /schools/:id`, #50).
   *
   * `changes` only holds the fields that really moved, each as `{ before, after }`; the caller records
   * nothing at all when the payload changes nothing.
   */
  schoolUpdated(
    p: { schoolId: string; school: string; changes: SchoolChanges; updatedBy?: AuditActor | null },
    context: AuditRequestContext,
  ): RecordAuditEventInput {
    return {
      category: AuditCategory.IDENTITY_ACCESS,
      action: AuditAction.SCHOOL_UPDATED,
      actor: targetSchoolActor(p.updatedBy, p.schoolId),
      entity: { type: 'school', id: p.schoolId },
      details: { schoolId: p.schoolId, school: p.school, changes: p.changes },
      context,
    };
  },

  /** A school was deactivated (`PATCH /schools/:id/deactivate`, #50, §4.5). */
  schoolDeactivated(
    p: { schoolId: string; school: string; previousStatus: string; deactivatedBy?: AuditActor | null },
    context: AuditRequestContext,
  ): RecordAuditEventInput {
    return {
      category: AuditCategory.IDENTITY_ACCESS,
      action: AuditAction.SCHOOL_DEACTIVATED,
      actor: targetSchoolActor(p.deactivatedBy, p.schoolId),
      entity: { type: 'school', id: p.schoolId },
      details: {
        schoolId: p.schoolId,
        school: p.school,
        changes: { status: { before: p.previousStatus, after: 'deactivated' } },
      },
      context,
    };
  },

  /** A school was reactivated (`PATCH /schools/:id/reactivate`, #50, §4.5). */
  schoolReactivated(
    p: { schoolId: string; school: string; previousStatus: string; reactivatedBy?: AuditActor | null },
    context: AuditRequestContext,
  ): RecordAuditEventInput {
    return {
      category: AuditCategory.IDENTITY_ACCESS,
      action: AuditAction.SCHOOL_REACTIVATED,
      actor: targetSchoolActor(p.reactivatedBy, p.schoolId),
      entity: { type: 'school', id: p.schoolId },
      details: {
        schoolId: p.schoolId,
        school: p.school,
        changes: { status: { before: p.previousStatus, after: 'active' } },
      },
      context,
    };
  },

  /**
   * An email domain was allowed for a school (`POST /schools/:id/domains`, #50, §4.6).
   *
   * `changes.domains` holds the whole allowed-domain set before and after, so a reader sees the effect
   * on the school's login and invitation rules rather than just the row that was inserted.
   */
  schoolDomainAdded(
    p: {
      schoolId: string;
      school: string;
      domain: string;
      domainsBefore: string[];
      domainsAfter: string[];
      addedBy?: AuditActor | null;
    },
    context: AuditRequestContext,
  ): RecordAuditEventInput {
    return {
      category: AuditCategory.IDENTITY_ACCESS,
      action: AuditAction.SCHOOL_DOMAIN_ADDED,
      actor: targetSchoolActor(p.addedBy, p.schoolId),
      entity: { type: 'school', id: p.schoolId },
      details: {
        schoolId: p.schoolId,
        school: p.school,
        domain: p.domain,
        changes: { domains: { before: p.domainsBefore, after: p.domainsAfter } },
      },
      context,
    };
  },

  /** An email domain was removed from a school (`DELETE /schools/:id/domains/:domainId`, #50, §4.6). */
  schoolDomainRemoved(
    p: {
      schoolId: string;
      school: string;
      domain: string;
      domainsBefore: string[];
      domainsAfter: string[];
      removedBy?: AuditActor | null;
    },
    context: AuditRequestContext,
  ): RecordAuditEventInput {
    return {
      category: AuditCategory.IDENTITY_ACCESS,
      action: AuditAction.SCHOOL_DOMAIN_REMOVED,
      actor: targetSchoolActor(p.removedBy, p.schoolId),
      entity: { type: 'school', id: p.schoolId },
      details: {
        schoolId: p.schoolId,
        school: p.school,
        domain: p.domain,
        changes: { domains: { before: p.domainsBefore, after: p.domainsAfter } },
      },
      context,
    };
  },

  /**
   * Document-management or other fine-grained permission granted to a staff member in a school (§4.5, #88).
   */
  permissionGranted(
    p: {
      userId: string;
      email?: string | null;
      schoolId: string;
      permission: string;
      grantedBy?: AuditActor | null;
    },
    context: AuditRequestContext,
  ): RecordAuditEventInput {
    return {
      category: AuditCategory.IDENTITY_ACCESS,
      action: AuditAction.PERMISSION_GRANTED,
      actor: targetSchoolActor(p.grantedBy, p.schoolId),
      entity: { type: 'user', id: p.userId },
      details: {
        permission: p.permission,
        schoolId: p.schoolId,
        ...(p.email ? { email: p.email.trim().toLowerCase() } : {}),
      },
      context,
    };
  },

  /**
   * Document-management or other fine-grained permission revoked from a staff member in a school (§4.5, #88).
   */
  permissionRevoked(
    p: {
      userId: string;
      email?: string | null;
      schoolId: string;
      permission: string;
      revokedBy?: AuditActor | null;
    },
    context: AuditRequestContext,
  ): RecordAuditEventInput {
    return {
      category: AuditCategory.IDENTITY_ACCESS,
      action: AuditAction.PERMISSION_REVOKED,
      actor: targetSchoolActor(p.revokedBy, p.schoolId),
      entity: { type: 'user', id: p.userId },
      details: {
        permission: p.permission,
        schoolId: p.schoolId,
        ...(p.email ? { email: p.email.trim().toLowerCase() } : {}),
      },
      context,
    };
  },

  /**
   * The role and/or group of an existing assignment changed (PATCH /assignments/:id, #48).
   * The school of an assignment never changes, so only the role and the group have a previous value.
   */
  assignmentUpdated(
    p: {
      assignmentId: string;
      userId: string;
      email: string;
      schoolId: string;
      role: string;
      previousRole: string;
      groupId: string | null;
      previousGroupId: string | null;
      updatedBy: AuditActor;
    },
    context: AuditRequestContext,
  ): RecordAuditEventInput {
    return {
      category: AuditCategory.IDENTITY_ACCESS,
      action: AuditAction.ASSIGNMENT_UPDATED,
      actor: targetSchoolActor(p.updatedBy, p.schoolId),
      entity: { type: 'user', id: p.userId },
      details: {
        assignmentId: p.assignmentId,
        email: p.email.trim().toLowerCase(),
        schoolId: p.schoolId,
        role: p.role,
        previousRole: p.previousRole,
        groupId: p.groupId,
        previousGroupId: p.previousGroupId,
      },
      context,
    };
  },

  /** An assignment was removed (DELETE /assignments/:id, #49, soft delete): the user loses that role in the school. */
  assignmentRemoved(
    p: {
      assignmentId: string;
      userId: string;
      email: string;
      schoolId: string;
      role: string;
      groupId: string | null;
      removedBy: AuditActor;
    },
    context: AuditRequestContext,
  ): RecordAuditEventInput {
    return {
      category: AuditCategory.IDENTITY_ACCESS,
      action: AuditAction.ASSIGNMENT_REMOVED,
      actor: targetSchoolActor(p.removedBy, p.schoolId),
      entity: { type: 'user', id: p.userId },
      details: {
        assignmentId: p.assignmentId,
        email: p.email.trim().toLowerCase(),
        schoolId: p.schoolId,
        role: p.role,
        groupId: p.groupId,
      },
      context,
    };
  },

  /**
   * A group (class, department, team) was created (`POST /groups`, #51, §4.5). The school is stamped on
   * the row, so that school's admins can read it.
   */
  groupCreated(
    p: {
      groupId: string;
      group: string;
      schoolId: string;
      type: string;
      createdBy?: AuditActor | null;
    },
    context: AuditRequestContext,
  ): RecordAuditEventInput {
    return {
      category: AuditCategory.IDENTITY_ACCESS,
      action: AuditAction.GROUP_CREATED,
      actor: targetSchoolActor(p.createdBy, p.schoolId),
      entity: { type: 'group', id: p.groupId },
      details: { groupId: p.groupId, group: p.group, schoolId: p.schoolId, type: p.type },
      context,
    };
  },

  /** A group's name or type was edited (`PATCH /groups/:id`, #51); nothing is recorded for a no-op edit. */
  groupUpdated(
    p: {
      groupId: string;
      group: string;
      schoolId: string;
      type: string;
      changes: GroupChanges;
      updatedBy?: AuditActor | null;
    },
    context: AuditRequestContext,
  ): RecordAuditEventInput {
    return {
      category: AuditCategory.IDENTITY_ACCESS,
      action: AuditAction.GROUP_UPDATED,
      actor: targetSchoolActor(p.updatedBy, p.schoolId),
      entity: { type: 'group', id: p.groupId },
      details: {
        groupId: p.groupId,
        group: p.group,
        schoolId: p.schoolId,
        type: p.type,
        changes: p.changes,
      },
      context,
    };
  },

  /**
   * A group was deleted (`DELETE /groups/:id`, #51, soft delete). `memberCount` is the number of members
   * whose membership rows the delete removed, so the trail says who lost the group.
   */
  groupDeleted(
    p: {
      groupId: string;
      group: string;
      schoolId: string;
      type: string;
      memberCount: number;
      deletedBy?: AuditActor | null;
    },
    context: AuditRequestContext,
  ): RecordAuditEventInput {
    return {
      category: AuditCategory.IDENTITY_ACCESS,
      action: AuditAction.GROUP_DELETED,
      actor: targetSchoolActor(p.deletedBy, p.schoolId),
      entity: { type: 'group', id: p.groupId },
      details: {
        groupId: p.groupId,
        group: p.group,
        schoolId: p.schoolId,
        type: p.type,
        memberCount: p.memberCount,
      },
      context,
    };
  },

  /**
   * Members were added to a group (`POST /groups/:id/members`, #51): **one** row per request, listing the
   * users that were actually added (users already in the group are skipped and not listed). `memberCount`
   * is the size after the change.
   */
  groupMemberAdded(
    p: {
      groupId: string;
      group: string;
      schoolId: string;
      userIds: string[];
      memberCount: number;
      addedBy?: AuditActor | null;
    },
    context: AuditRequestContext,
  ): RecordAuditEventInput {
    return {
      category: AuditCategory.IDENTITY_ACCESS,
      action: AuditAction.GROUP_MEMBER_ADDED,
      actor: targetSchoolActor(p.addedBy, p.schoolId),
      entity: { type: 'group', id: p.groupId },
      details: {
        groupId: p.groupId,
        group: p.group,
        schoolId: p.schoolId,
        userIds: [...p.userIds].sort(),
        addedCount: p.userIds.length,
        memberCount: p.memberCount,
      },
      context,
    };
  },

  /** A member was removed from a group (`DELETE /groups/:id/members/:userId`, #51). */
  groupMemberRemoved(
    p: {
      groupId: string;
      group: string;
      schoolId: string;
      userId: string;
      memberCount: number;
      removedBy?: AuditActor | null;
    },
    context: AuditRequestContext,
  ): RecordAuditEventInput {
    return {
      category: AuditCategory.IDENTITY_ACCESS,
      action: AuditAction.GROUP_MEMBER_REMOVED,
      actor: targetSchoolActor(p.removedBy, p.schoolId),
      entity: { type: 'group', id: p.groupId },
      details: {
        groupId: p.groupId,
        group: p.group,
        schoolId: p.schoolId,
        userId: p.userId,
        memberCount: p.memberCount,
      },
      context,
    };
  },

  accessDenied(
    p: { actor?: AuditActor | null; method: string; path: string; requiredPermission?: string; reason?: string },
    context: AuditRequestContext,
  ): RecordAuditEventInput {
    return {
      category: AuditCategory.SECURITY,
      action: AuditAction.ACCESS_DENIED,
      actor: p.actor ?? anonymous,
      entity: { type: 'route', id: `${p.method} ${p.path}`.slice(0, 191) },
      details: { requiredPermission: p.requiredPermission, reason: p.reason },
      context,
    };
  },

  accountLocked(
    p: { email: string; userId?: string | null; reason: string; failedAttempts?: number; lockedUntil?: Date | null },
    context: AuditRequestContext,
  ): RecordAuditEventInput {
    return {
      category: AuditCategory.SECURITY,
      action: AuditAction.ACCOUNT_LOCKED,
      actor: anonymous,
      entity: { type: 'user', id: p.userId ?? null },
      details: {
        email: p.email.trim().toLowerCase(),
        reason: p.reason,
        failedAttempts: p.failedAttempts,
        lockedUntil: p.lockedUntil ?? null,
      },
      context,
    };
  },

  documentUploaded(
    p: {
      documentId: string;
      spaceId: string;
      schoolId: string;
      versionNo: number;
      versionId: string;
      checksum: string;
      mimeType: string;
      actor: { userId: string; role?: string | null; schoolId?: string | null };
    },
    context: AuditRequestContext,
  ): RecordAuditEventInput {
    return {
      category: AuditCategory.DOCUMENTS,
      action: AuditAction.DOCUMENT_UPLOADED,
      actor: {
        userId: p.actor.userId,
        role: p.actor.role ?? null,
        schoolId: p.actor.schoolId ?? null,
      },
      entity: { type: 'document', id: p.documentId },
      details: {
        spaceId: p.spaceId,
        schoolId: p.schoolId,
        versionNo: p.versionNo,
        versionId: p.versionId,
        checksum: p.checksum,
        mimeType: p.mimeType,
      },
      context,
    };
  },

  documentUpdated(
    p: {
      documentId: string;
      spaceId: string;
      schoolId: string;
      actor: { userId: string; role?: string | null; schoolId?: string | null };
      changes: Record<string, { from: unknown; to: unknown }>;
    },
    context: AuditRequestContext,
  ): RecordAuditEventInput {
    return {
      category: AuditCategory.DOCUMENTS,
      action: AuditAction.DOCUMENT_UPDATED,
      actor: {
        userId: p.actor.userId,
        role: p.actor.role ?? null,
        schoolId: p.actor.schoolId ?? null,
      },
      entity: { type: 'document', id: p.documentId },
      details: {
        spaceId: p.spaceId,
        schoolId: p.schoolId,
        changes: p.changes,
      },
      context,
    };
  },

  documentReplaced(
    p: {
      documentId: string;
      spaceId: string;
      schoolId: string;
      versionNo: number;
      versionId: string;
      checksum: string;
      mimeType: string;
      actor: { userId: string; role?: string | null; schoolId?: string | null };
    },
    context: AuditRequestContext,
  ): RecordAuditEventInput {
    return {
      category: AuditCategory.DOCUMENTS,
      action: AuditAction.DOCUMENT_REPLACED,
      actor: {
        userId: p.actor.userId,
        role: p.actor.role ?? null,
        schoolId: p.actor.schoolId ?? null,
      },
      entity: { type: 'document', id: p.documentId },
      details: {
        spaceId: p.spaceId,
        schoolId: p.schoolId,
        versionNo: p.versionNo,
        versionId: p.versionId,
        checksum: p.checksum,
        mimeType: p.mimeType,
      },
      context,
    };
  },

  documentDeleted(
    p: {
      documentId: string;
      spaceId: string;
      schoolId: string;
      title: string;
      versionsCount: number;
      actor: { userId: string; role?: string | null; schoolId?: string | null };
    },
    context: AuditRequestContext,
  ): RecordAuditEventInput {
    return {
      category: AuditCategory.DOCUMENTS,
      action: AuditAction.DOCUMENT_DELETED,
      actor: {
        userId: p.actor.userId,
        role: p.actor.role ?? null,
        schoolId: p.actor.schoolId ?? null,
      },
      entity: { type: 'document', id: p.documentId },
      details: {
        spaceId: p.spaceId,
        schoolId: p.schoolId,
        title: p.title,
        versionsCount: p.versionsCount,
      },
      context,
    };
  },
  /** A document was published to new targets (#109). `rules` lists only the targets this request added. */
  documentPublished(
    p: {
      documentId: string;
      spaceId: string;
      schoolId: string;
      rules: { type: string; targetId: string }[];
      actor: { userId: string; role?: string | null; schoolId?: string | null };
    },
    context: AuditRequestContext,
  ): RecordAuditEventInput {
    return {
      category: AuditCategory.DOCUMENTS,
      action: AuditAction.DOCUMENT_PUBLISHED,
      actor: {
        userId: p.actor.userId,
        role: p.actor.role ?? null,
        schoolId: p.actor.schoolId ?? null,
      },
      entity: { type: 'document', id: p.documentId },
      details: {
        spaceId: p.spaceId,
        schoolId: p.schoolId,
        rules: p.rules,
      },
      context,
    };
  },
  /** The rules of a document were replaced or one was removed (#110): the targets added and removed. */
  documentAccessChanged(
    p: {
      documentId: string;
      spaceId: string;
      schoolId: string;
      added: { type: string; targetId: string }[];
      removed: { type: string; targetId: string }[];
      actor: { userId: string; role?: string | null; schoolId?: string | null };
    },
    context: AuditRequestContext,
  ): RecordAuditEventInput {
    return {
      category: AuditCategory.DOCUMENTS,
      action: AuditAction.DOCUMENT_ACCESS_CHANGED,
      actor: {
        userId: p.actor.userId,
        role: p.actor.role ?? null,
        schoolId: p.actor.schoolId ?? null,
      },
      entity: { type: 'document', id: p.documentId },
      details: {
        spaceId: p.spaceId,
        schoolId: p.schoolId,
        added: p.added,
        removed: p.removed,
      },
      context,
    };
  },

  /** A document space was created in a school (POST /documents/spaces, #97). */
  spaceCreated(
    p: {
      spaceId: string;
      schoolId: string;
      name: string;
      language: string;
      privacy: string;
      actor: { userId: string; role?: string | null; schoolId?: string | null };
    },
    context: AuditRequestContext,
  ): RecordAuditEventInput {
    return {
      category: AuditCategory.DOCUMENTS,
      action: AuditAction.SPACE_CREATED,
      actor: {
        userId: p.actor.userId,
        role: p.actor.role ?? null,
        // Stamp the target space's school rather than actor.schoolId so platform/multi-school edits
        // stay visible to that school's admins and never leak to another school's audit trail.
        schoolId: p.schoolId,
      },
      entity: { type: 'space', id: p.spaceId },
      details: {
        schoolId: p.schoolId,
        name: p.name,
        language: p.language,
        privacy: p.privacy,
      },
      context,
    };
  },

  /**
   * Name, description, language and/or privacy of a space changed (PATCH /documents/spaces/:id, #97).
   * `changes` only holds the fields whose value really changed. The school of a space never changes.
   */
  spaceUpdated(
    p: {
      spaceId: string;
      schoolId: string;
      actor: { userId: string; role?: string | null; schoolId?: string | null };
      changes: Record<string, { from: unknown; to: unknown }>;
    },
    context: AuditRequestContext,
  ): RecordAuditEventInput {
    return {
      category: AuditCategory.DOCUMENTS,
      action: AuditAction.SPACE_UPDATED,
      actor: {
        userId: p.actor.userId,
        role: p.actor.role ?? null,
        schoolId: p.schoolId,
      },
      entity: { type: 'space', id: p.spaceId },
      details: {
        schoolId: p.schoolId,
        changes: p.changes,
      },
      context,
    };
  },

  /**
   * A space was soft-deleted (DELETE /documents/spaces/:id, #98). `name` is the name before the row was
   * renamed; `documentsCount` is the number of documents that became hidden with the space.
   */
  spaceDeleted(
    p: {
      spaceId: string;
      schoolId: string;
      name: string;
      documentsCount: number;
      actor: { userId: string; role?: string | null; schoolId?: string | null };
    },
    context: AuditRequestContext,
  ): RecordAuditEventInput {
    return {
      category: AuditCategory.DOCUMENTS,
      action: AuditAction.SPACE_DELETED,
      actor: {
        userId: p.actor.userId,
        role: p.actor.role ?? null,
        schoolId: p.schoolId,
      },
      entity: { type: 'space', id: p.spaceId },
      details: {
        schoolId: p.schoolId,
        name: p.name,
        documentsCount: p.documentsCount,
      },
      context,
    };
  },
};
