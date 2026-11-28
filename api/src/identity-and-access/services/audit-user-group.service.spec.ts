import { ConflictException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { describe, expect, it, vi } from 'vitest';
import type { AuthenticatedUser } from '../../auth/types/authenticated-user.js';
import { IdentityAndAccessService } from './identity-and-access.service.js';
import { GroupsService } from './groups.service.js';

/**
 * User, group and assignment audit (#51): every write records exactly one `identity_access` row, inside the
 * same transaction as the change, naming the actor and the target (user, group or assignment), with the
 * before/after values in `details` — and a call that changes nothing records nothing.
 */
describe('User audit (#51)', () => {
  const actorWith = (scope: 'platform' | 'school'): AuthenticatedUser =>
    ({
      id: 'actor',
      email: 'actor@platform.edu',
      fullName: 'Actor',
      status: 'ACTIVE',
      isPlatformAdmin: scope === 'platform',
      permissions: ['users:read', 'users:update', 'users:suspend'],
      schoolIds: ['school-a'],
      assignments: [
        {
          role: scope === 'platform' ? 'PLATFORM_ADMIN' : 'SCHOOL_ADMIN',
          scope,
          schoolId: scope === 'platform' ? 'sys' : 'school-a',
          schoolStatus: 'active',
          groupId: null,
          permissions: ['users:read', 'users:update', 'users:suspend'],
        },
      ],
      role: scope === 'platform' ? 'PLATFORM_ADMIN' : 'SCHOOL_ADMIN',
      schoolId: scope === 'platform' ? 'sys' : 'school-a',
      sessionId: null,
    }) as AuthenticatedUser;
  const platformAdmin = actorWith('platform');
  const schoolAdmin = actorWith('school');

  const userRow = (overrides: Record<string, unknown> = {}) => ({
    id: 'user-1',
    email: 'user@school.edu',
    fullName: 'Target User',
    authProvider: 'local',
    passwordHash: 'hash-never-returned',
    googleSub: null,
    status: 'ACTIVE',
    createdAt: new Date('2026-01-01'),
    updatedAt: new Date('2026-01-01'),
    assignments: [{ schoolId: 'school-a', role: { scope: 'group' } }],
    ...overrides,
  });

  function setup() {
    const prisma = {
      user: {
        findUnique: vi.fn(),
        findUniqueOrThrow: vi.fn(),
        findFirst: vi.fn().mockResolvedValue(null),
        update: vi.fn(),
      },
      $queryRaw: vi.fn().mockResolvedValue([{ id: 'user-1', status: 'ACTIVE' }]),
      $transaction: vi.fn(async (fn: (tx: unknown) => unknown) => fn(prisma)),
    };
    const audit = { record: vi.fn().mockResolvedValue(undefined) };
    const sessions = { revokeAllForUser: vi.fn().mockResolvedValue(0) };
    const domainValidation = {
      validateDomainForUser: vi.fn().mockResolvedValue({ allowed: true, schoolId: 'school-a', domain: 'school.edu' }),
      extractDomain: vi.fn().mockReturnValue('school.edu'),
    };
    const service = new IdentityAndAccessService(
      prisma as never,
      audit as never,
      sessions as never,
      domainValidation as never,
    );
    return { service, prisma, audit, sessions };
  }

  it('records a suspension once, with the target user, the status change and the school', async () => {
    const { service, prisma, audit } = setup();
    prisma.user.findUnique.mockResolvedValueOnce(userRow());
    prisma.user.findUniqueOrThrow.mockResolvedValueOnce(userRow());
    prisma.user.update.mockResolvedValueOnce(userRow({ status: 'SUSPENDED' }));

    await service.suspendUser('user-1', schoolAdmin);

    expect(audit.record).toHaveBeenCalledTimes(1);
    const [event, tx] = audit.record.mock.calls[0];
    expect(event).toMatchObject({
      action: 'user_suspended',
      actor: { userId: 'actor', role: 'SCHOOL_ADMIN', schoolId: 'school-a' },
      entity: { type: 'user', id: 'user-1' },
      details: {
        userId: 'user-1',
        email: 'user@school.edu',
        schoolId: 'school-a',
        changes: { status: { before: 'ACTIVE', after: 'SUSPENDED' } },
      },
    });
    // Same transaction as the status change, and the lock came first.
    expect(tx).toBe(prisma);
    expect((prisma.$queryRaw.mock.calls[0][0] as string[]).join('?')).toContain('FOR UPDATE');
  });

  it('records nothing for a second suspension that changes nothing', async () => {
    const { service, prisma, audit } = setup();
    prisma.user.findUnique.mockResolvedValueOnce(userRow({ status: 'SUSPENDED' }));
    prisma.user.findUniqueOrThrow.mockResolvedValueOnce(userRow({ status: 'SUSPENDED' }));

    await service.suspendUser('user-1', schoolAdmin);

    expect(prisma.user.update).not.toHaveBeenCalled();
    expect(audit.record).not.toHaveBeenCalled();
  });

  it('records a reactivation once, with the status it went back to', async () => {
    const { service, prisma, audit } = setup();
    prisma.user.findUnique.mockResolvedValueOnce(userRow({ status: 'SUSPENDED' }));
    prisma.user.findUniqueOrThrow.mockResolvedValueOnce(userRow({ status: 'SUSPENDED' }));
    prisma.user.update.mockResolvedValueOnce(userRow({ status: 'ACTIVE' }));

    await service.reactivateUser('user-1', schoolAdmin);

    expect(audit.record).toHaveBeenCalledTimes(1);
    expect(audit.record.mock.calls[0][0]).toMatchObject({
      action: 'user_reactivated',
      details: { changes: { status: { before: 'SUSPENDED', after: 'ACTIVE' } } },
    });
  });

  it('records nothing when reactivating a user who is already active', async () => {
    const { service, prisma, audit } = setup();
    prisma.user.findUnique.mockResolvedValueOnce(userRow());
    prisma.user.findUniqueOrThrow.mockResolvedValueOnce(userRow());

    await service.reactivateUser('user-1', schoolAdmin);

    expect(prisma.user.update).not.toHaveBeenCalled();
    expect(audit.record).not.toHaveBeenCalled();
  });

  it('records a profile edit with only the fields that changed, in the same transaction', async () => {
    const { service, prisma, audit } = setup();
    prisma.user.findUnique.mockResolvedValueOnce(userRow());
    prisma.user.findUniqueOrThrow.mockResolvedValueOnce(userRow());
    prisma.user.update.mockResolvedValueOnce(userRow({ fullName: 'New Name', email: 'new@school.edu' }));

    await service.updateUser('user-1', { fullName: 'New Name', email: 'new@school.edu' }, schoolAdmin);

    expect(audit.record).toHaveBeenCalledTimes(1);
    const [event, tx] = audit.record.mock.calls[0];
    expect(event).toMatchObject({
      action: 'user_updated',
      entity: { type: 'user', id: 'user-1' },
      details: {
        userId: 'user-1',
        email: 'new@school.edu',
        schoolId: 'school-a',
        changes: {
          fullName: { before: 'Target User', after: 'New Name' },
          email: { before: 'user@school.edu', after: 'new@school.edu' },
        },
      },
    });
    expect(tx).toBe(prisma);
  });

  it('records nothing for a profile edit that changes nothing', async () => {
    const { service, prisma, audit } = setup();
    prisma.user.findUnique.mockResolvedValueOnce(userRow());
    prisma.user.findUniqueOrThrow.mockResolvedValueOnce(userRow());

    await service.updateUser('user-1', { fullName: 'Target User' }, schoolAdmin);

    expect(prisma.user.update).not.toHaveBeenCalled();
    expect(audit.record).not.toHaveBeenCalled();
  });

  it('records a reactivation sent through PATCH /users/:id as user_reactivated, not user_updated', async () => {
    const { service, prisma, audit } = setup();
    prisma.user.findUnique.mockResolvedValueOnce(userRow({ status: 'SUSPENDED' }));
    prisma.user.findUniqueOrThrow.mockResolvedValueOnce(userRow({ status: 'SUSPENDED' }));
    prisma.user.update.mockResolvedValueOnce(userRow({ status: 'ACTIVE' }));

    await service.updateUser('user-1', { status: 'ACTIVE' }, schoolAdmin);

    expect(audit.record).toHaveBeenCalledTimes(1);
    expect(audit.record.mock.calls[0][0]).toMatchObject({
      action: 'user_reactivated',
      details: { changes: { status: { before: 'SUSPENDED', after: 'ACTIVE' } } },
    });
  });

  it('stamps a platform admin action with the target user school, not the platform pseudo-school', async () => {
    const { service, prisma, audit } = setup();
    prisma.user.findUnique.mockResolvedValueOnce(userRow());
    prisma.user.findUniqueOrThrow.mockResolvedValueOnce(userRow());
    prisma.user.update.mockResolvedValueOnce(userRow({ fullName: 'Renamed' }));

    await service.updateUser('user-1', { fullName: 'Renamed' }, platformAdmin);

    expect(audit.record.mock.calls[0][0]).toMatchObject({
      actor: { userId: 'actor', role: 'PLATFORM_ADMIN', schoolId: 'school-a' },
      details: { schoolId: 'school-a' },
    });
  });

  it('stamps the target school (not actor.schoolId) when a multi-school admin edits, suspends, or reactivates a user in another assigned school', async () => {
    const multiAdmin: AuthenticatedUser = {
      id: 'multi-admin',
      email: 'multi@school.edu',
      fullName: 'Multi Admin',
      status: 'ACTIVE',
      isPlatformAdmin: false,
      permissions: ['users:read', 'users:update', 'users:suspend'],
      schoolIds: ['school-a', 'school-b'],
      assignments: [
        {
          role: 'SCHOOL_ADMIN',
          scope: 'school',
          schoolId: 'school-a',
          schoolStatus: 'active',
          groupId: null,
          permissions: ['users:read', 'users:update', 'users:suspend'],
        },
        {
          role: 'SCHOOL_ADMIN',
          scope: 'school',
          schoolId: 'school-b',
          schoolStatus: 'active',
          groupId: null,
          permissions: ['users:read', 'users:update', 'users:suspend'],
        },
      ],
      role: 'SCHOOL_ADMIN',
      schoolId: 'school-a',
      sessionId: null,
    };

    const targetInB = userRow({
      assignments: [{ schoolId: 'school-b', role: { scope: 'group' } }],
    });

    const editCase = setup();
    editCase.prisma.user.findUnique.mockResolvedValueOnce(targetInB);
    editCase.prisma.user.findUniqueOrThrow.mockResolvedValueOnce(targetInB);
    editCase.prisma.user.update.mockResolvedValueOnce({ ...targetInB, fullName: 'Edited In B' });
    await editCase.service.updateUser('user-1', { fullName: 'Edited In B' }, multiAdmin);
    expect(editCase.audit.record.mock.calls[0][0]).toMatchObject({
      action: 'user_updated',
      actor: { userId: 'multi-admin', schoolId: 'school-b' },
      details: { schoolId: 'school-b' },
    });

    const suspendCase = setup();
    suspendCase.prisma.user.findUnique.mockResolvedValueOnce(targetInB);
    suspendCase.prisma.user.findUniqueOrThrow.mockResolvedValueOnce(targetInB);
    suspendCase.prisma.user.update.mockResolvedValueOnce({ ...targetInB, status: 'SUSPENDED' });
    await suspendCase.service.suspendUser('user-1', multiAdmin);
    expect(suspendCase.audit.record.mock.calls[0][0]).toMatchObject({
      action: 'user_suspended',
      actor: { userId: 'multi-admin', schoolId: 'school-b' },
      details: { schoolId: 'school-b' },
    });

    const reactivateCase = setup();
    const suspendedInB = userRow({ status: 'SUSPENDED', assignments: [{ schoolId: 'school-b', role: { scope: 'group' } }] });
    reactivateCase.prisma.user.findUnique.mockResolvedValueOnce(suspendedInB);
    reactivateCase.prisma.user.findUniqueOrThrow.mockResolvedValueOnce(suspendedInB);
    reactivateCase.prisma.user.update.mockResolvedValueOnce({ ...suspendedInB, status: 'ACTIVE' });
    await reactivateCase.service.reactivateUser('user-1', multiAdmin);
    expect(reactivateCase.audit.record.mock.calls[0][0]).toMatchObject({
      action: 'user_reactivated',
      actor: { userId: 'multi-admin', schoolId: 'school-b' },
      details: { schoolId: 'school-b' },
    });
  });

  it('uses users:suspend permission when stamping target school for platform-scoped suspend/reactivate holders without users:update', async () => {
    const suspendOnlyPlatformActor: AuthenticatedUser = {
      id: 'suspend-only',
      email: 'suspender@platform.edu',
      fullName: 'Suspender',
      status: 'ACTIVE',
      isPlatformAdmin: false,
      permissions: ['users:suspend'],
      schoolIds: ['sys'],
      assignments: [
        {
          role: 'CUSTOM_SUSPENDER',
          scope: 'platform',
          schoolId: 'sys',
          schoolStatus: 'active',
          groupId: null,
          permissions: ['users:suspend'],
        },
      ],
      role: 'CUSTOM_SUSPENDER',
      schoolId: 'sys',
      sessionId: null,
    };

    const targetInB = userRow({ assignments: [{ schoolId: 'school-b', role: { scope: 'group' } }] });
    const { service, prisma, audit } = setup();
    prisma.user.findUnique.mockResolvedValueOnce(targetInB);
    prisma.user.findUniqueOrThrow.mockResolvedValueOnce(targetInB);
    prisma.user.update.mockResolvedValueOnce({ ...targetInB, status: 'SUSPENDED' });

    await service.suspendUser('user-1', suspendOnlyPlatformActor);

    expect(audit.record.mock.calls[0][0]).toMatchObject({
      action: 'user_suspended',
      actor: { userId: 'suspend-only', schoolId: 'school-b' },
      details: { schoolId: 'school-b' },
    });
  });

  it('records both user_reactivated and user_updated in the same transaction when reactivating with profile edits', async () => {
    const { service, prisma, audit } = setup();
    prisma.user.findUnique.mockResolvedValueOnce(userRow({ status: 'SUSPENDED' }));
    prisma.user.findUniqueOrThrow.mockResolvedValueOnce(userRow({ status: 'SUSPENDED' }));
    prisma.user.update.mockResolvedValueOnce(userRow({ status: 'ACTIVE', fullName: 'Updated Name' }));

    await service.updateUser('user-1', { status: 'ACTIVE', fullName: 'Updated Name' }, schoolAdmin);

    expect(audit.record).toHaveBeenCalledTimes(2);
    expect(audit.record.mock.calls[0][0]).toMatchObject({ action: 'user_reactivated' });
    expect(audit.record.mock.calls[1][0]).toMatchObject({
      action: 'user_updated',
      details: { changes: { fullName: { before: 'Target User', after: 'Updated Name' } } },
    });
    expect(audit.record.mock.calls[0][1]).toBe(prisma);
    expect(audit.record.mock.calls[1][1]).toBe(prisma);
  });

  it('records both user_suspended and user_updated atomically before revoking sessions when suspending with profile edits', async () => {
    const { service, prisma, audit, sessions } = setup();
    prisma.user.findUnique.mockResolvedValueOnce(userRow({ status: 'ACTIVE' }));
    prisma.user.findUniqueOrThrow.mockResolvedValueOnce(userRow({ status: 'ACTIVE' }));
    prisma.user.update.mockResolvedValueOnce(userRow({ status: 'SUSPENDED', fullName: 'Locked User' }));

    await service.updateUser('user-1', { status: 'SUSPENDED', fullName: 'Locked User' }, schoolAdmin);

    expect(audit.record).toHaveBeenCalledTimes(2);
    expect(audit.record.mock.calls[0][0]).toMatchObject({ action: 'user_suspended' });
    expect(audit.record.mock.calls[1][0]).toMatchObject({
      action: 'user_updated',
      details: { changes: { fullName: { before: 'Target User', after: 'Locked User' } } },
    });
    expect(sessions.revokeAllForUser).toHaveBeenCalledTimes(1);
    expect(prisma.user.update.mock.invocationCallOrder[0]).toBeLessThan(sessions.revokeAllForUser.mock.invocationCallOrder[0]);
  });

  it('turns P2002 email collision in updateUser into 409 without recording an audit row', async () => {
    const { service, prisma, audit } = setup();
    prisma.user.findUnique.mockResolvedValueOnce(userRow());
    prisma.user.findUniqueOrThrow.mockResolvedValueOnce(userRow());
    prisma.user.update.mockRejectedValueOnce(
      new Prisma.PrismaClientKnownRequestError('Unique constraint failed', { code: 'P2002', clientVersion: '5.22.0' }),
    );

    await expect(service.updateUser('user-1', { email: 'taken@school.edu' }, schoolAdmin)).rejects.toBeInstanceOf(
      ConflictException,
    );
    expect(audit.record).not.toHaveBeenCalled();
  });
});

describe('Group audit (#51)', () => {
  const actor: AuthenticatedUser = {
    id: 'actor',
    email: 'admin@school-a.edu',
    fullName: 'School Admin',
    status: 'ACTIVE',
    isPlatformAdmin: false,
    permissions: ['groups:create', 'groups:update', 'groups:delete', 'groups:manage_members'],
    schoolIds: ['school-a'],
    assignments: [
      {
        role: 'SCHOOL_ADMIN',
        scope: 'school',
        schoolId: 'school-a',
        schoolStatus: 'active',
        groupId: null,
        permissions: ['groups:create', 'groups:update', 'groups:delete', 'groups:manage_members'],
      },
    ],
    role: 'SCHOOL_ADMIN',
    schoolId: 'school-a',
    sessionId: null,
  };

  const groupRow = (overrides: Record<string, unknown> = {}) => ({
    id: 'group-1',
    schoolId: 'school-a',
    name: 'Class 4-A',
    type: 'class',
    createdAt: new Date('2026-01-01'),
    updatedAt: new Date('2026-01-01'),
    school: { name: 'School A', status: 'active' },
    _count: { members: 2 },
    ...overrides,
  });

  function setup() {
    const prisma = {
      school: { findUnique: vi.fn().mockResolvedValue({ status: 'active' }) },
      group: {
        create: vi.fn(),
        findFirst: vi.fn(),
        findUniqueOrThrow: vi.fn(),
        update: vi.fn(),
        updateMany: vi.fn(),
      },
      groupMember: {
        findMany: vi.fn().mockResolvedValue([]),
        createMany: vi.fn(),
        deleteMany: vi.fn(),
        count: vi.fn().mockResolvedValue(2),
      },
      user: { findMany: vi.fn() },
      documentAccess: { deleteMany: vi.fn() },
      userAssignment: { updateMany: vi.fn() },
      $queryRaw: vi.fn().mockResolvedValue([{ id: 'group-1' }]),
      $transaction: vi.fn(async (fn: (tx: unknown) => unknown) => fn(prisma)),
    };
    const audit = { record: vi.fn().mockResolvedValue(undefined) };
    const service = new GroupsService(prisma as never, audit as never);
    return { service, prisma, audit };
  }

  it('records the creation with the group, its school and its type', async () => {
    const { service, prisma, audit } = setup();
    prisma.group.create.mockResolvedValueOnce(groupRow());

    await service.createGroup({ schoolId: 'school-a', name: 'Class 4-A', type: 'class' }, actor);

    expect(audit.record).toHaveBeenCalledTimes(1);
    const [event, tx] = audit.record.mock.calls[0];
    expect(event).toMatchObject({
      action: 'group_created',
      entity: { type: 'group', id: 'group-1' },
      actor: { userId: 'actor', schoolId: 'school-a' },
      details: { groupId: 'group-1', group: 'Class 4-A', schoolId: 'school-a', type: 'class' },
    });
    expect(tx).toBe(prisma);
  });

  it('records an edit with only the fields that moved', async () => {
    const { service, prisma, audit } = setup();
    prisma.group.findFirst.mockResolvedValueOnce(groupRow());
    prisma.group.findUniqueOrThrow.mockResolvedValueOnce(groupRow());
    prisma.group.update.mockResolvedValueOnce(groupRow({ name: 'Class 4-B' }));

    await service.updateGroup('group-1', { name: 'Class 4-B' }, actor);

    expect(audit.record).toHaveBeenCalledTimes(1);
    expect(audit.record.mock.calls[0][0]).toMatchObject({
      action: 'group_updated',
      details: { groupId: 'group-1', group: 'Class 4-B', schoolId: 'school-a', changes: { name: { before: 'Class 4-A', after: 'Class 4-B' } } },
    });
  });

  it('records nothing for an edit that changes nothing', async () => {
    const { service, prisma, audit } = setup();
    prisma.group.findFirst.mockResolvedValueOnce(groupRow());
    prisma.group.findUniqueOrThrow.mockResolvedValueOnce(groupRow());

    await service.updateGroup('group-1', { name: 'Class 4-A', type: 'class' }, actor);

    expect(prisma.group.update).not.toHaveBeenCalled();
    expect(audit.record).not.toHaveBeenCalled();
  });

  it('records the deletion once, with the memberships it removed', async () => {
    const { service, prisma, audit } = setup();
    prisma.group.findFirst.mockResolvedValueOnce(groupRow());
    prisma.group.updateMany.mockResolvedValueOnce({ count: 1 });
    prisma.groupMember.count.mockResolvedValueOnce(3);

    await service.deleteGroup('group-1', actor);

    expect(audit.record).toHaveBeenCalledTimes(1);
    expect(audit.record.mock.calls[0][0]).toMatchObject({
      action: 'group_deleted',
      entity: { type: 'group', id: 'group-1' },
      details: { groupId: 'group-1', group: 'Class 4-A', schoolId: 'school-a', memberCount: 3 },
    });
  });

  it('records one row per add-member call, listing only the users actually added', async () => {
    const { service, prisma, audit } = setup();
    prisma.group.findFirst.mockResolvedValueOnce(groupRow());
    prisma.user.findMany.mockResolvedValueOnce([{ id: 'u1' }, { id: 'u2' }]);
    prisma.groupMember.findMany.mockResolvedValueOnce([{ userId: 'u2' }]);

    const result = await service.addMembers('group-1', { userIds: ['u1', 'u2'] }, actor);

    expect(result.added).toEqual(['u1']);
    expect(audit.record).toHaveBeenCalledTimes(1);
    expect(audit.record.mock.calls[0][0]).toMatchObject({
      action: 'group_member_added',
      details: { groupId: 'group-1', schoolId: 'school-a', userIds: ['u1'], addedCount: 1 },
    });
  });

  it('records nothing when every requested user is already a member', async () => {
    const { service, prisma, audit } = setup();
    prisma.group.findFirst.mockResolvedValueOnce(groupRow());
    prisma.user.findMany.mockResolvedValueOnce([{ id: 'u1' }]);
    prisma.groupMember.findMany.mockResolvedValueOnce([{ userId: 'u1' }]);

    await service.addMembers('group-1', { userIds: ['u1'] }, actor);

    expect(prisma.groupMember.createMany).not.toHaveBeenCalled();
    expect(audit.record).not.toHaveBeenCalled();
  });

  it('records a member removal in the transaction that applies it', async () => {
    const { service, prisma, audit } = setup();
    prisma.group.findFirst.mockResolvedValueOnce(groupRow());
    prisma.groupMember.deleteMany.mockResolvedValueOnce({ count: 1 });

    await service.removeMember('group-1', 'u1', actor);

    expect(audit.record).toHaveBeenCalledTimes(1);
    const [event, tx] = audit.record.mock.calls[0];
    expect(event).toMatchObject({
      action: 'group_member_removed',
      entity: { type: 'group', id: 'group-1' },
      details: { groupId: 'group-1', schoolId: 'school-a', userId: 'u1' },
    });
    expect(tx).toBe(prisma);
  });
});
