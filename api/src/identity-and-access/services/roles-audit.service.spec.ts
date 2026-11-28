import { describe, expect, it, vi } from 'vitest';
import type { AuthenticatedUser } from '../../auth/types/authenticated-user.js';
import { IdentityAndAccessService } from './identity-and-access.service.js';

/**
 * Role audit (#52, section 4.5 non-repudiation): creating, editing and deleting a role each record exactly
 * one `identity_access` row inside the same transaction as the write, and the permission sets before and
 * after are readable in `details` — including for a deletion, where the "after" side grants nothing.
 */
describe('IdentityAndAccessService - role audit (#52)', () => {
  const actorWith = (scope: 'platform' | 'school'): AuthenticatedUser =>
    ({
      id: 'actor',
      email: 'actor@platform.edu',
      fullName: 'Actor',
      status: 'ACTIVE',
      isPlatformAdmin: scope === 'platform',
      permissions: ['system:manage'],
      schoolIds: ['school-a'],
      assignments: [
        {
          role: 'PLATFORM_ADMIN',
          scope,
          schoolId: 'school-a',
          schoolStatus: 'active',
          groupId: null,
          permissions: ['system:manage'],
        },
      ],
      role: 'PLATFORM_ADMIN',
      schoolId: scope === 'platform' ? 'sys' : 'school-a',
      sessionId: null,
    }) as AuthenticatedUser;
  const platformAdmin = actorWith('platform');

  const catalogue = [
    { id: 'p-read', code: 'documents:read' },
    { id: 'p-rag', code: 'rag:query' },
    { id: 'p-create', code: 'conversations:create' },
  ];
  const roleRow = (overrides: Record<string, unknown> = {}) => ({
    id: 'role-1',
    name: 'TEACHING_ASSISTANT',
    scope: 'school',
    rolePermissions: [{ permission: { id: 'p-read', code: 'documents:read' } }],
    // 	oRoleEntity counts the distinct holders of the role (assignments, not a _count).
    assignments: [],
    createdAt: new Date('2026-11-01T10:00:00.000Z'),
    updatedAt: new Date('2026-11-01T10:00:00.000Z'),
    ...overrides,
  });

  function setup() {
    const prisma = {
      role: {
        create: vi.fn(async ({ data }: { data: { id: string; name: string; scope: string } }) => data),
        findFirst: vi.fn(),
        findUnique: vi.fn().mockResolvedValue(null),
        update: vi.fn().mockResolvedValue({}),
        deleteMany: vi.fn().mockResolvedValue({ count: 1 }),
      },
      rolePermission: {
        createMany: vi.fn().mockResolvedValue({ count: 1 }),
        deleteMany: vi.fn().mockResolvedValue({ count: 1 }),
      },
      permission: {
        findMany: vi.fn(async ({ where }: { where: { code?: { in: string[] }; id?: { in: string[] } } }) =>
          catalogue.filter((permission) =>
            where.code ? where.code.in.includes(permission.code) : (where.id?.in ?? []).includes(permission.id),
          ),
        ),
      },
      userAssignment: {
        findMany: vi.fn().mockResolvedValue([]),
        count: vi.fn().mockResolvedValue(0),
        updateMany: vi.fn().mockResolvedValue({ count: 0 }),
      },
      documentAccess: { count: vi.fn().mockResolvedValue(0) },
      // `updateRole` and `deleteRole` lock the role row first (the #45/#46 review rules).
      $queryRaw: vi.fn().mockResolvedValue([{ id: 'role-1' }]),
      $transaction: vi.fn(async (fn: (tx: unknown) => unknown) => fn(prisma)),
    };
    const audit = { record: vi.fn().mockResolvedValue(undefined) };
    const service = new IdentityAndAccessService(prisma as never, audit as never, {} as never, {} as never);
    return { service, prisma, audit };
  }

  it('records the creation once, with the permission list the role starts with', async () => {
    const { service, prisma, audit } = setup();
    prisma.role.findFirst.mockResolvedValueOnce(
      roleRow({ name: 'NEW_ROLE', rolePermissions: [{ permission: { id: 'p-rag', code: 'rag:query' } }] }),
    );

    await service.createRole({ name: 'new_role', scope: 'school', permissions: ['rag:query'] }, platformAdmin);

    expect(audit.record).toHaveBeenCalledTimes(1);
    const [event, tx] = audit.record.mock.calls[0];
    expect(event).toMatchObject({
      category: 'identity_access',
      action: 'role_created',
      actor: { userId: 'actor', role: 'PLATFORM_ADMIN', schoolId: 'sys' },
      entity: { type: 'role', id: expect.any(String) },
      details: { role: 'NEW_ROLE', scope: 'school', permissionsBefore: [], permissionsAfter: ['rag:query'] },
    });
    // Same transaction as the insert / permission rows.
    expect(tx).toBe(prisma);
  });

  it('records an edit with the whole sets before and after, plus the difference', async () => {
    const { service, prisma, audit } = setup();
    prisma.role.findFirst
      .mockResolvedValueOnce(roleRow())
      .mockResolvedValueOnce(
        roleRow({ rolePermissions: [{ permission: { id: 'p-create', code: 'conversations:create' } }] }),
      );

    await service.updateRole('role-1', { permissions: ['conversations:create'] }, platformAdmin);

    expect(audit.record).toHaveBeenCalledTimes(1);
    const [event, tx] = audit.record.mock.calls[0];
    expect(event).toMatchObject({
      action: 'role_updated',
      details: expect.objectContaining({
        role: 'TEACHING_ASSISTANT',
        previousScope: 'school',
        permissionsBefore: ['documents:read'],
        permissionsAfter: ['conversations:create'],
        addedPermissions: ['conversations:create'],
        removedPermissions: ['documents:read'],
      }),
    });
    expect(tx).toBe(prisma);
  });

  it('keeps the difference readable when every permission is removed', async () => {
    const { service, prisma, audit } = setup();
    prisma.role.findFirst.mockResolvedValueOnce(roleRow()).mockResolvedValueOnce(roleRow({ rolePermissions: [] }));

    await service.updateRole('role-1', { permissions: [] }, platformAdmin);

    expect(audit.record.mock.calls[0][0]).toMatchObject({
      action: 'role_updated',
      details: {
        permissionsBefore: ['documents:read'],
        permissionsAfter: [],
        addedPermissions: [],
        removedPermissions: ['documents:read'],
      },
    });
  });

  it('records nothing for an edit that changes nothing', async () => {
    const { service, prisma, audit } = setup();
    prisma.role.findFirst.mockResolvedValueOnce(roleRow()).mockResolvedValueOnce(roleRow());

    await service.updateRole('role-1', { name: 'teaching_assistant' }, platformAdmin);

    expect(prisma.role.update).not.toHaveBeenCalled();
    expect(audit.record).not.toHaveBeenCalled();
  });

  it('records a deletion once, with the permissions the role granted when it went away', async () => {
    const { service, prisma, audit } = setup();
    prisma.role.findFirst.mockResolvedValueOnce(
      roleRow({
        rolePermissions: [
          { permission: { code: 'documents:read' } },
          { permission: { code: 'rag:query' } },
        ],
      }),
    );

    await service.deleteRole('role-1', platformAdmin);

    expect(audit.record).toHaveBeenCalledTimes(1);
    const [event, tx] = audit.record.mock.calls[0];
    expect(event).toMatchObject({
      action: 'role_deleted',
      entity: { type: 'role', id: 'role-1' },
      // The set it granted is the "before" side: after a deletion, nothing is granted.
      details: expect.objectContaining({
        permissions: ['documents:read', 'rag:query'],
        documentAccessRulesRemoved: 0,
        assignmentRecordsRemoved: 0,
      }),
    });
    expect(tx).toBe(prisma);
  });

  it('records nothing when the delete is refused because the role is still assigned', async () => {
    const { service, prisma, audit } = setup();
    prisma.role.findFirst.mockResolvedValueOnce(roleRow());
    prisma.userAssignment.findMany.mockResolvedValueOnce([{ userId: 'u1' }]);

    await expect(service.deleteRole('role-1', platformAdmin)).rejects.toThrow('still assigned to 1 user(s)');

    expect(prisma.role.deleteMany).not.toHaveBeenCalled();
    expect(audit.record).not.toHaveBeenCalled();
  });
});
