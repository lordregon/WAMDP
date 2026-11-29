import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { vi } from 'vitest';
import { AppModule } from '../src/app.module.js';
import { AuditService } from '../src/audit/services/audit.service.js';
import { TokenService } from '../src/auth/services/token.service.js';
import { PrismaService } from '../src/database/prisma.service.js';

/**
 * Role and permission audit trail (#52, section 4.5 non-repudiation).
 *
 * The issue's acceptance criteria are the spine: creating, editing and deleting a role each write
 * **exactly one** `identity_access` row, and "the permission difference is readable in `details`" — the
 * sets before and after plus the added/removed codes, on the create, the edit and the delete.
 */
describe('Role audit (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let tokens: TokenService;
  const stamp = Date.now();
  const roleName = (suffix: string) => `E2E_ROLE_AUDIT_${suffix}_${stamp}`;
  let platformAdminId: string;

  const http = () => request(app.getHttpServer());
  const bearer = async (id: string) => `Bearer ${(await tokens.issueAccessToken(id)).accessToken}`;
  const check = <T extends { status: number; body: unknown }>(res: T, status: number): T => {
    expect({ status: res.status, body: res.body }).toMatchObject({ status });
    return res;
  };
  const post = async (path: string, body: object) =>
    http().post(path).set('Authorization', await bearer(platformAdminId)).send(body);
  const patch = async (path: string, body: object) =>
    http().patch(path).set('Authorization', await bearer(platformAdminId)).send(body);
  const del = async (path: string) => http().delete(path).set('Authorization', await bearer(platformAdminId));

  const createRole = async (suffix: string, permissions: string[], scope = 'school') =>
    check(await post('/roles', { name: roleName(suffix), scope, permissions }), 201).body as { id: string };

  /** Every audit row this action recorded for the role, oldest first. */
  const rowsFor = (action: string, roleId: string) =>
    prisma.auditEvent.findMany({ where: { action, entityId: roleId }, orderBy: { seq: 'asc' } });
  const countFor = (action: string, roleId: string) =>
    prisma.auditEvent.count({ where: { action, entityId: roleId } });

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleFixture.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true, forbidNonWhitelisted: true }));
    await app.init();
    prisma = app.get(PrismaService);
    tokens = app.get(TokenService);

    platformAdminId = (
      await prisma.user.findUniqueOrThrow({
        where: { email: process.env.PLATFORM_ADMIN_EMAIL || 'admin@wamdp.platform' },
      })
    ).id;
  });

  afterAll(async () => {
    await prisma.role.deleteMany({ where: { name: { contains: String(stamp) } } });
    await app.close();
  });

  it('records the creation once, with the permission list the role starts with', async () => {
    const role = await createRole('CREATE', ['documents:read', 'rag:query']);

    const rows = await rowsFor('role_created', role.id);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      category: 'identity_access',
      entityType: 'role',
      entityId: role.id,
      actorId: platformAdminId,
      actorRole: 'PLATFORM_ADMIN',
    });
    expect(rows[0].details).toMatchObject({
      role: roleName('CREATE'),
      scope: 'school',
      permissionsBefore: [],
      permissionsAfter: ['documents:read', 'rag:query'],
    });
  });

  it('records an edit once with the permission sets before and after, plus the difference', async () => {
    const role = await createRole('EDIT', ['documents:read']);

    check(await patch(`/roles/${role.id}`, { permissions: ['rag:query', 'spaces:read'] }), 200);

    const rows = await rowsFor('role_updated', role.id);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ actorId: platformAdminId, entityType: 'role', entityId: role.id });
    expect(rows[0].details).toMatchObject({
      role: roleName('EDIT'),
      previousName: roleName('EDIT'),
      permissionsBefore: ['documents:read'],
      permissionsAfter: ['rag:query', 'spaces:read'],
      addedPermissions: ['rag:query', 'spaces:read'],
      removedPermissions: ['documents:read'],
    });
  });

  it('keeps the difference readable when every permission is removed', async () => {
    const role = await createRole('CLEARED', ['documents:read', 'rag:query']);

    check(await patch(`/roles/${role.id}`, { permissions: [] }), 200);

    const [row] = await rowsFor('role_updated', role.id);
    expect(row.details).toMatchObject({
      permissionsBefore: ['documents:read', 'rag:query'],
      permissionsAfter: [],
      addedPermissions: [],
      removedPermissions: ['documents:read', 'rag:query'],
    });
  });

  it('writes nothing for an edit that changes nothing', async () => {
    const role = await createRole('NOOP', ['documents:read']);

    check(await patch(`/roles/${role.id}`, { name: roleName('NOOP').toLowerCase() }), 200);

    expect(await countFor('role_updated', role.id)).toBe(0);
  });

  it('records the deletion once, with the permissions the role granted when it went away', async () => {
    const role = await createRole('DELETE', ['documents:read', 'rag:query']);

    check(await del(`/roles/${role.id}`), 200);

    const rows = await rowsFor('role_deleted', role.id);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ actorId: platformAdminId, entityType: 'role', entityId: role.id });
    // `permissions` is the "before" side: after a deletion the role grants nothing.
    expect(rows[0].details).toMatchObject({
      role: roleName('DELETE'),
      scope: 'school',
      permissions: ['documents:read', 'rag:query'],
      documentAccessRulesRemoved: 0,
    });
  });

  it('writes exactly one row per change, none from refused writes', async () => {
    const role = await createRole('ONCE', ['documents:read']);

    // A refused edit (unknown code, base-role name) must not add a second row.
    check(await patch(`/roles/${role.id}`, { permissions: ['documents:teleport'] }), 400);
    check(await patch(`/roles/${role.id}`, { name: 'PLATFORM_ADMIN' }), 400);
    check(await patch(`/roles/${role.id}`, { permissions: ['rag:query'] }), 200);
    check(await patch(`/roles/${role.id}`, { permissions: ['rag:query'] }), 200);

    expect(await countFor('role_created', role.id)).toBe(1);
    expect(await countFor('role_updated', role.id)).toBe(1);
    expect(await countFor('role_deleted', role.id)).toBe(0);
    expect(await prisma.auditEvent.count({ where: { entityId: role.id, category: 'identity_access' } })).toBe(2);
  });

  it('records concurrent edits one row each, with each request its own diff', async () => {
    const role = await createRole('RACE', ['documents:read']);
    const auth = await bearer(platformAdminId);

    const [first, second] = await Promise.all([
      http().patch(`/roles/${role.id}`).set('Authorization', auth).send({ permissions: ['rag:query'] }),
      http().patch(`/roles/${role.id}`).set('Authorization', auth).send({ permissions: ['spaces:read'] }),
    ]);
    expect([first.status, second.status]).toEqual([200, 200]);

    const rows = await rowsFor('role_updated', role.id);
    expect(rows).toHaveLength(2);
    // Each row's `after` set is a set the role really had at that point, and the chain never lies:
    // the second edit starts from the state the first one left (serialized by the row lock).
    const after = rows.map(
      (row) => (row.details as { permissionsAfter: string[] }).permissionsAfter,
    );
    const before = rows.map(
      (row) => (row.details as { permissionsBefore: string[] }).permissionsBefore,
    );
    expect(after[0]).toEqual(before[1]);
    // Each edit replaces the set, so every row holds exactly one permission, whichever request won.
    after.forEach((codes) => expect(codes).toHaveLength(1));
    expect(after.flat().sort()).toEqual(['rag:query', 'spaces:read']);
    expect(before[0]).toEqual(['documents:read']);
  });

  it('rejects trimmed-duplicate permissions on create (400), records 1 row on racing creates/deletes, and rolls back on audit failure', async () => {
    // Trimmed duplicate permissions rejected with 400 and no role or audit row written.
    check(
      await post('/roles', { name: roleName('PAD_DUP'), scope: 'school', permissions: ['documents:read', ' documents:read '] }),
      400,
    );
    expect(await prisma.role.findUnique({ where: { name: roleName('PAD_DUP') } })).toBeNull();

    // Concurrent creates of the same name yield [201, 409] and exactly one role_created audit row.
    const [c1, c2] = await Promise.all([
      post('/roles', { name: roleName('RACE_CREATE'), scope: 'school', permissions: ['rag:query', 'documents:read'] }),
      post('/roles', { name: roleName('RACE_CREATE'), scope: 'school', permissions: ['rag:query', 'documents:read'] }),
    ]);
    expect([c1.status, c2.status].sort((a, b) => a - b)).toEqual([201, 409]);
    const winner = c1.status === 201 ? (c1.body as { id: string }) : (c2.body as { id: string });
    const createdRows = await rowsFor('role_created', winner.id);
    expect(createdRows).toHaveLength(1);
    expect((createdRows[0].details as { permissionsAfter: string[] }).permissionsAfter).toEqual([
      'documents:read',
      'rag:query',
    ]);

    // Concurrent deletes yield [200, 404] and exactly one role_deleted audit row.
    const [d1, d2] = await Promise.all([del(`/roles/${winner.id}`), del(`/roles/${winner.id}`)]);
    expect([d1.status, d2.status].sort((a, b) => a - b)).toEqual([200, 404]);
    expect(await countFor('role_deleted', winner.id)).toBe(1);

    // Failed audit append inside tx rolls back POST /roles, PATCH /roles/:id, and DELETE /roles/:id.
    const audit = app.get(AuditService);
    const createFailSpy = vi.spyOn(audit, 'record').mockRejectedValueOnce(new Error('Simulated create audit failure'));
    try {
      check(
        await post('/roles', { name: roleName('ROLLBACK_C'), scope: 'school', permissions: ['documents:read'] }),
        500,
      );
      expect(await prisma.role.findUnique({ where: { name: roleName('ROLLBACK_C') } })).toBeNull();
    } finally {
      createFailSpy.mockRestore();
    }

    const rollbackRole = await createRole('ROLLBACK_UD', ['documents:read']);
    const updateFailSpy = vi.spyOn(audit, 'record').mockRejectedValueOnce(new Error('Simulated update audit failure'));
    try {
      check(await patch(`/roles/${rollbackRole.id}`, { name: roleName('SHOULD_NOT_SAVE'), permissions: ['rag:query'] }), 500);
      const reloaded = await prisma.role.findUniqueOrThrow({ where: { id: rollbackRole.id } });
      expect(reloaded.name).toBe(roleName('ROLLBACK_UD'));
    } finally {
      updateFailSpy.mockRestore();
    }

    const deleteFailSpy = vi.spyOn(audit, 'record').mockRejectedValueOnce(new Error('Simulated delete audit failure'));
    try {
      check(await del(`/roles/${rollbackRole.id}`), 500);
      expect(await prisma.role.findUnique({ where: { id: rollbackRole.id } })).not.toBeNull();
    } finally {
      deleteFailSpy.mockRestore();
    }
  });
});
