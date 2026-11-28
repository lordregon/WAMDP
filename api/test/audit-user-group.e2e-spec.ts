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
 * User, group and assignment changes are audited (#51, §4.5 non-repudiation).
 *
 * The issue's acceptance criteria are the spine: each action writes **exactly one** `identity_access` row,
 * and the row contains the actor and the target user or group. This suite drives the real endpoints for
 * users (invite, edit, suspend, reactivate) and groups (create, edit, members add/remove, delete), plus
 * the live concurrency rules the previous reviews asked for (a repeated or racing call records nothing).
 */
describe('User and group audit (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let tokens: TokenService;
  const stamp = Date.now();
  let platformAdminId: string;
  let schoolId: string;
  let schoolAdminId: string;

  const http = () => request(app.getHttpServer());
  const bearer = async (id: string) => `Bearer ${(await tokens.issueAccessToken(id)).accessToken}`;
  const check = <T extends { status: number; body: unknown }>(res: T, status: number): T => {
    expect({ status: res.status, body: res.body }).toMatchObject({ status });
    return res;
  };
  const call = async (method: 'post' | 'patch' | 'delete', path: string, body?: object, as = platformAdminId) => {
    const request_ = http()[method](path).set('Authorization', await bearer(as));
    return body === undefined ? request_ : request_.send(body);
  };

  /** The rows one action recorded for one entity, oldest first. */
  const rowsFor = (action: string, entityId: string) =>
    prisma.auditEvent.findMany({ where: { action, entityId }, orderBy: { seq: 'asc' } });
  const countFor = (action: string, entityId: string) =>
    prisma.auditEvent.count({ where: { action, entityId } });
  const latest = async (action: string, entityId: string) => (await rowsFor(action, entityId)).at(-1);

  const newUser = async (label: string) =>
    prisma.user.create({
      data: {
        email: `e2e-audit-${label}-${stamp}@school.edu`,
        fullName: `Audit ${label}`,
        status: 'ACTIVE',
      },
    });

  /** A user of the test school, so its admin may act on them (suspension needs a school in common). */
  const newSchoolUser = async (label: string) => {
    const user = await newUser(label);
    const student = await prisma.role.findUniqueOrThrow({ where: { name: 'STUDENT' } });
    await prisma.userAssignment.create({ data: { userId: user.id, schoolId, roleId: student.id } });
    return user;
  };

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

    schoolId = (await prisma.school.create({ data: { name: `Test E2E Audit Users ${stamp}` } })).id;
    const schoolAdmin = await newUser('school-admin');
    const schoolAdminRole = await prisma.role.findUniqueOrThrow({ where: { name: 'SCHOOL_ADMIN' } });
    await prisma.userAssignment.create({
      data: { userId: schoolAdmin.id, schoolId, roleId: schoolAdminRole.id },
    });
    schoolAdminId = schoolAdmin.id;
  });

  afterAll(async () => {
    await prisma.user.deleteMany({ where: { email: { contains: `-${stamp}@school.edu` } } });
    await prisma.group.deleteMany({ where: { schoolId } });
    await prisma.school.deleteMany({ where: { id: schoolId } });
    await app.close();
  });

  describe('users (#51)', () => {
    it('records the invitation once, with the actor and the invited user', async () => {
      const email = `e2e-audit-invited-${stamp}@school.edu`;
      const created = check(
        await call('post', '/identity/users', { email, fullName: 'Invited User', schoolId, role: 'STUDENT' }),
        201,
      ).body as { id: string };

      const rows = await rowsFor('user_invited', created.id);
      expect(rows).toHaveLength(1);
      expect(rows[0]).toMatchObject({
        category: 'identity_access',
        actorId: platformAdminId,
        entityType: 'user',
        entityId: created.id,
      });
      expect(rows[0].details).toMatchObject({ email, schoolId });
    });

    it('records one row per profile edit, with the before and after values', async () => {
      const user = await newUser('edited');

      check(await call('patch', `/users/${user.id}`, { fullName: 'Renamed User' }), 200);

      const rows = await rowsFor('user_updated', user.id);
      expect(rows).toHaveLength(1);
      expect(rows[0].details).toMatchObject({
        userId: user.id,
        email: user.email,
        schoolId: null,
        changes: { fullName: { before: 'Audit edited', after: 'Renamed User' } },
      });

      // A payload that changes nothing writes nothing.
      check(await call('patch', `/users/${user.id}`, { fullName: 'Renamed User' }), 200);
      expect(await countFor('user_updated', user.id)).toBe(1);
    });

    it('records a suspension once, even when two suspensions race', async () => {
      const user = await newSchoolUser('suspended');

      const responses = await Promise.all([
        call('patch', `/users/${user.id}/suspend`, undefined, schoolAdminId),
        call('patch', `/users/${user.id}/suspend`, undefined, schoolAdminId),
      ]);
      expect(responses.map((res) => res.status)).toEqual([200, 200]);

      const rows = await rowsFor('user_suspended', user.id);
      expect(rows).toHaveLength(1);
      expect(rows[0]).toMatchObject({ actorId: schoolAdminId });
      expect(rows[0].details).toMatchObject({
        userId: user.id,
        schoolId,
        changes: { status: { before: 'ACTIVE', after: 'SUSPENDED' } },
      });
    });

    it('records a reactivation once, with the status it goes back to', async () => {
      const user = await newSchoolUser('reactivated');
      // A password was set, so reactivation goes back to ACTIVE (a never-activated user returns to INVITED).
      await prisma.user.update({
        where: { id: user.id },
        data: { status: 'SUSPENDED', passwordHash: 'hash-set-later' },
      });

      check(await call('patch', `/users/${user.id}/reactivate`, undefined, schoolAdminId), 200);

      const rows = await rowsFor('user_reactivated', user.id);
      expect(rows).toHaveLength(1);
      expect(rows[0].details).toMatchObject({
        userId: user.id,
        schoolId,
        changes: { status: { before: 'SUSPENDED', after: 'ACTIVE' } },
      });

      // Already active: nothing more is recorded.
      check(await call('patch', `/users/${user.id}/reactivate`, undefined, schoolAdminId), 200);
      expect(await countFor('user_reactivated', user.id)).toBe(1);
    });
  });

  describe('groups (#51)', () => {
    it('records creation, edit, member add, member remove and deletion, one row each', async () => {
      const name = `E2E Audit Group ${stamp}`;
      const group = check(await call('post', '/groups', { schoolId, name, type: 'class' }), 201).body as {
        id: string;
      };

      const created = await rowsFor('group_created', group.id);
      expect(created).toHaveLength(1);
      expect(created[0]).toMatchObject({ actorId: platformAdminId, entityType: 'group', entityId: group.id });
      expect(created[0].details).toMatchObject({ groupId: group.id, group: name, schoolId, type: 'class' });

      // An edit writes one row with only the field that moved.
      check(await call('patch', `/groups/${group.id}`, { name: `${name} B` }), 200);
      const updated = await rowsFor('group_updated', group.id);
      expect(updated).toHaveLength(1);
      expect(updated[0].details).toMatchObject({
        groupId: group.id,
        schoolId,
        changes: { name: { before: name, after: `${name} B` } },
      });

      // A no-op edit records nothing.
      check(await call('patch', `/groups/${group.id}`, { name: `${name} B` }), 200);
      expect(await countFor('group_updated', group.id)).toBe(1);

      // Members: one row per request, listing the users actually added.
      const memberA = await newUser('member-a');
      const memberB = await newUser('member-b');
      await prisma.userAssignment.createMany({
        data: [
          { userId: memberA.id, schoolId, roleId: (await prisma.role.findUniqueOrThrow({ where: { name: 'STUDENT' } })).id },
          { userId: memberB.id, schoolId, roleId: (await prisma.role.findUniqueOrThrow({ where: { name: 'STUDENT' } })).id },
        ],
      });

      check(await call('post', `/groups/${group.id}/members`, { userIds: [memberA.id, memberB.id] }), 200);
      const added = await rowsFor('group_member_added', group.id);
      expect(added).toHaveLength(1);
      expect(added[0].details).toMatchObject({
        groupId: group.id,
        schoolId,
        addedCount: 2,
        userIds: [memberA.id, memberB.id].sort(),
      });

      // Adding the same users again adds nobody, so it records nothing.
      check(await call('post', `/groups/${group.id}/members`, { userIds: [memberA.id] }), 200);
      expect(await countFor('group_member_added', group.id)).toBe(1);

      check(await call('delete', `/groups/${group.id}/members/${memberA.id}`), 204);
      const removed = await rowsFor('group_member_removed', group.id);
      expect(removed).toHaveLength(1);
      expect(removed[0].details).toMatchObject({ groupId: group.id, schoolId, userId: memberA.id });

      check(await call('delete', `/groups/${group.id}`), 204);
      const deleted = await rowsFor('group_deleted', group.id);
      expect(deleted).toHaveLength(1);
      expect(deleted[0].details).toMatchObject({ groupId: group.id, schoolId, memberCount: 1 });

      // The soft-deleted group is gone from the listing; a second delete records nothing more.
      check(await call('delete', `/groups/${group.id}`), 404);
      expect(await countFor('group_deleted', group.id)).toBe(1);
    });
  });

  describe('scoping and already-covered assignment events', () => {
    it("stamps the target school, so that school's admin reads its own users' changes", async () => {
      const user = await newSchoolUser('scoped');

      check(await call('patch', `/users/${user.id}`, { fullName: 'Scoped Rename' }), 200);

      const row = (await latest('user_updated', user.id))!;
      expect(row.schoolId).toBe(schoolId);

      const visible = check(
        await call('get', '/audit/events?entityType=user&limit=100', undefined, schoolAdminId),
        200,
      ).body as Array<{ action: string; entityId: string }> | { data: Array<{ action: string; entityId: string }> };
      const events = Array.isArray(visible) ? visible : visible.data;
      expect(events.some((event) => event.action === 'user_updated' && event.entityId === user.id)).toBe(true);
    });

    it('keeps the assignment events one-per-action', async () => {
      const user = await newUser('assigned');
      const assignment = check(
        await call('post', '/assignments', { userId: user.id, schoolId, role: 'STUDENT' }),
        201,
      ).body as { id: string };

      expect(await countFor('role_assigned', user.id)).toBe(1);

      check(await call('patch', `/assignments/${assignment.id}`, { role: 'STAFF' }), 200);
      expect(await countFor('assignment_updated', user.id)).toBe(1);

      check(await call('delete', `/assignments/${assignment.id}`), 204);
      expect(await countFor('assignment_removed', user.id)).toBe(1);
    });

    it('multi-school admin acting on School B stamps School B (never leaks into School A audit feed)', async () => {
      const schoolB = (await prisma.school.create({ data: { name: `Test E2E Audit School B ${stamp}` } })).id;
      try {
        const schoolAdminRole = await prisma.role.findUniqueOrThrow({ where: { name: 'SCHOOL_ADMIN' } });
        const studentRole = await prisma.role.findUniqueOrThrow({ where: { name: 'STUDENT' } });

        const multiAdmin = await newUser('multi-admin');
        await prisma.userAssignment.createMany({
          data: [
            { userId: multiAdmin.id, schoolId, roleId: schoolAdminRole.id },
            { userId: multiAdmin.id, schoolId: schoolB, roleId: schoolAdminRole.id },
          ],
        });

        const adminB = await newUser('admin-b');
        await prisma.userAssignment.create({ data: { userId: adminB.id, schoolId: schoolB, roleId: schoolAdminRole.id } });

        const userInB = await newUser('target-b');
        await prisma.userAssignment.create({ data: { userId: userInB.id, schoolId: schoolB, roleId: studentRole.id } });

        const invitedB = check(
          await call('post', '/identity/users/invite', {
            email: `e2e-audit-inv-b-${stamp}@school.edu`,
            fullName: 'Invited B',
            schoolId: schoolB,
            role: 'STAFF',
          }, multiAdmin.id),
          201,
        ).body as { id: string };

        check(await call('patch', `/users/${userInB.id}`, { fullName: 'Edited In B' }, multiAdmin.id), 200);
        check(await call('patch', `/users/${userInB.id}/suspend`, undefined, multiAdmin.id), 200);
        check(
          await call(
            'patch',
            `/identity/users/${userInB.id}`,
            { status: 'ACTIVE', fullName: 'Reactivated And Renamed B' },
            multiAdmin.id,
          ),
          200,
        );
        check(
          await call(
            'patch',
            `/identity/users/${invitedB.id}/document-management`,
            { schoolId: schoolB, granted: true },
            multiAdmin.id,
          ),
          200,
        );
        check(
          await call(
            'delete',
            `/identity/users/${invitedB.id}/document-management?schoolId=${schoolB}`,
            undefined,
            multiAdmin.id,
          ),
          200,
        );
        const assigneeB = await newUser('asg-b');
        const asgB = check(
          await call('post', '/assignments', { userId: assigneeB.id, schoolId: schoolB, role: 'STAFF' }, multiAdmin.id),
          201,
        ).body as { id: string };
        check(await call('patch', `/assignments/${asgB.id}`, { role: 'CONTENT_MANAGER' }, multiAdmin.id), 200);
        check(await call('delete', `/assignments/${asgB.id}`, undefined, multiAdmin.id), 204);

        const bRows = (
          await call('get', '/audit/events?entityType=user&limit=100', undefined, adminB.id)
        ).body as { data: Array<{ action: string; entityId: string; schoolId: string | null }> };
        expect(bRows.data.some((e) => e.action === 'user_invited' && e.entityId === invitedB.id && e.schoolId === schoolB)).toBe(true);
        expect(bRows.data.some((e) => e.action === 'user_updated' && e.entityId === userInB.id && e.schoolId === schoolB)).toBe(true);
        expect(bRows.data.some((e) => e.action === 'user_suspended' && e.entityId === userInB.id && e.schoolId === schoolB)).toBe(true);
        expect(bRows.data.some((e) => e.action === 'user_reactivated' && e.entityId === userInB.id && e.schoolId === schoolB)).toBe(true);
        expect(bRows.data.some((e) => e.action === 'permission_granted' && e.entityId === invitedB.id && e.schoolId === schoolB)).toBe(true);
        expect(bRows.data.some((e) => e.action === 'permission_revoked' && e.entityId === invitedB.id && e.schoolId === schoolB)).toBe(true);
        expect(bRows.data.some((e) => e.action === 'role_assigned' && e.entityId === assigneeB.id && e.schoolId === schoolB)).toBe(true);
        expect(bRows.data.some((e) => e.action === 'assignment_updated' && e.entityId === assigneeB.id && e.schoolId === schoolB)).toBe(true);
        expect(bRows.data.some((e) => e.action === 'assignment_removed' && e.entityId === assigneeB.id && e.schoolId === schoolB)).toBe(true);

        // Reactivate + profile rename on the same request must keep BOTH audit events.
        const updatedRowsInB = await rowsFor('user_updated', userInB.id);
        expect(updatedRowsInB).toHaveLength(2);
        expect(updatedRowsInB[1].details).toMatchObject({
          changes: { fullName: { before: 'Edited In B', after: 'Reactivated And Renamed B' } },
        });

        const aRows = (
          await call('get', '/audit/events?entityType=user&limit=100', undefined, schoolAdminId)
        ).body as { data: Array<{ entityId: string }> };
        expect(aRows.data.some((e) => e.entityId === userInB.id || e.entityId === invitedB.id || e.entityId === assigneeB.id)).toBe(false);
      } finally {
        await prisma.group.deleteMany({ where: { schoolId: schoolB } });
        await prisma.school.deleteMany({ where: { id: schoolB } });
      }
    });

    it('rejects null fields with 400 and rolls back writes cleanly on concurrent collisions or audit failures', async () => {
      const user = await newSchoolUser('null-and-race');
      const other = await newSchoolUser('other-email');
      const group = check(
        await call('post', '/groups', { schoolId, name: `E2E NullCheck ${stamp}`, type: 'class' }),
        201,
      ).body as { id: string };

      check(await call('patch', `/users/${user.id}`, { fullName: null }), 400);
      check(await call('patch', `/identity/users/${user.id}`, { email: null }), 400);
      check(await call('patch', `/groups/${group.id}`, { name: null }), 400);

      // Simultaneous email edit colliding with an existing user email returns 409 instead of 500.
      const clash = await Promise.all([
        call('patch', `/users/${user.id}`, { email: `e2e-audit-collide-${stamp}@school.edu` }),
        call('patch', `/users/${other.id}`, { email: `e2e-audit-collide-${stamp}@school.edu` }),
      ]);
      expect(clash.map((r) => r.status).sort((a, b) => a - b)).toEqual([200, 409]);

      // Failed audit append inside the transaction rolls back the DB change completely.
      const spy = vi.spyOn(app.get(AuditService), 'record').mockRejectedValueOnce(new Error('Simulated audit failure'));
      try {
        check(await call('patch', `/users/${user.id}`, { fullName: 'Must Roll Back' }), 500);
        const reloaded = await prisma.user.findUniqueOrThrow({ where: { id: user.id } });
        expect(reloaded.fullName).not.toBe('Must Roll Back');
      } finally {
        spy.mockRestore();
      }

      const groupSpy = vi.spyOn(app.get(AuditService), 'record').mockRejectedValueOnce(new Error('Simulated audit failure'));
      try {
        check(await call('post', '/groups', { schoolId, name: `Rollback Group ${stamp}`, type: 'class' }), 500);
        expect(await prisma.group.findFirst({ where: { schoolId, name: `Rollback Group ${stamp}` } })).toBeNull();
      } finally {
        groupSpy.mockRestore();
      }
    });
  });
});
