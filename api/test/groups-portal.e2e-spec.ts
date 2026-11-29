import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { AppModule } from '../src/app.module.js';
import { TokenService } from '../src/auth/services/token.service.js';
import { PrismaService } from '../src/database/prisma.service.js';

/**
 * Groups in the portal (#56): who created a group, and the roster behind `GET /groups/:id/members`.
 *
 * The two things the portal needs and the API did not have: the creator of each group (so the list can
 * say "created by …") and a pageable, searchable list of members (so a group page can show its roster).
 */
describe('Groups portal: creator and roster (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let tokens: TokenService;
  const stamp = Date.now();
  const tag = `GP${stamp}`;
  const schools = { A: '', B: '' };
  const ids: Record<string, string> = {};
  let platformAdminId: string;

  const http = () => request(app.getHttpServer());
  const bearer = async (id: string) => `Bearer ${(await tokens.issueAccessToken(id)).accessToken}`;
  const check = <T extends { status: number; body: unknown }>(res: T, status: number): T => {
    expect({ status: res.status, body: res.body }).toMatchObject({ status });
    return res;
  };
  const get = async (as: string, path: string, query: Record<string, string | number> = {}) => {
    const params = Object.entries(query)
      .map(([key, value]) => `${key}=${encodeURIComponent(String(value))}`)
      .join('&');
    return http()
      .get(`${path}${params ? `?${params}` : ''}`)
      .set('Authorization', await bearer(as));
  };

  async function user(key: string, school: keyof typeof schools | null, roleName = 'STUDENT') {
    const created = await prisma.user.create({
      data: { email: `e2e-groupsportal-${key.toLowerCase()}-${stamp}@school.edu`, fullName: `${key} Member`, status: 'ACTIVE' },
    });
    if (school) {
      const role = await prisma.role.findUniqueOrThrow({ where: { name: roleName } });
      await prisma.userAssignment.create({ data: { userId: created.id, schoolId: schools[school], roleId: role.id } });
    }
    ids[key] = created.id;
  }

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleFixture.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true, forbidNonWhitelisted: true }));
    await app.init();
    prisma = app.get(PrismaService);
    tokens = app.get(TokenService);

    schools.A = (await prisma.school.create({ data: { name: `Test E2E GroupsPortal School A ${stamp}` } })).id;
    schools.B = (await prisma.school.create({ data: { name: `Test E2E GroupsPortal School B ${stamp}` } })).id;

    await user('AdminA', 'A', 'SCHOOL_ADMIN');
    await user('AdminB', 'B', 'SCHOOL_ADMIN');
    await user('Yasmine', 'A');
    await user('Sara', 'A');
    await user('Nora', 'A');

    platformAdminId = (
      await prisma.user.findUniqueOrThrow({
        where: { email: process.env.PLATFORM_ADMIN_EMAIL || 'admin@wamdp.platform' },
      })
    ).id;
  });

  afterAll(async () => {
    await prisma.group.deleteMany({ where: { name: { contains: tag } } });
    await prisma.user.deleteMany({ where: { email: { contains: `-${stamp}@school.edu` } } });
    await prisma.school.deleteMany({ where: { name: { contains: 'Test E2E GroupsPortal School' } } });
    await app.close();
  });

  /** Creates a group through the API, so the creator path is the real one. */
  const createGroup = async (as: string, name: string) => {
    const res = check(
      await http()
        .post('/groups')
        .set('Authorization', await bearer(as))
        .send({ schoolId: schools.A, name: `${tag} ${name}`, type: 'class' }),
      201,
    );
    return res.body;
  };

  describe('creator', () => {
    it('records who created the group, and shows it in the detail and the list', async () => {
      const created = await createGroup(platformAdminId, 'Creator');
      expect(created.createdBy).toMatchObject({ id: platformAdminId });
      expect(created.createdBy.fullName).toBeTruthy();

      const detail = check(await get(platformAdminId, `/groups/${created.id}`), 200);
      expect(detail.body.createdBy.id).toBe(platformAdminId);

      const list = check(await get(platformAdminId, '/groups', { search: `${tag} Creator` }), 200);
      expect(list.body.data).toHaveLength(1);
      expect(list.body.data[0].createdBy.id).toBe(platformAdminId);
    });

    it('reports no creator for a group made before the creator was recorded', async () => {
      const legacy = await prisma.group.create({ data: { schoolId: schools.A, name: `${tag} Legacy` } });
      const detail = check(await get(platformAdminId, `/groups/${legacy.id}`), 200);
      expect(detail.body.createdBy).toBeNull();
    });
  });

  describe('roster', () => {
    let groupId: string;

    beforeAll(async () => {
      const created = await createGroup(ids.AdminA, 'Roster');
      groupId = created.id;
      check(
        await http()
          .post(`/groups/${groupId}/members`)
          .set('Authorization', await bearer(ids.AdminA))
          .send({ userIds: [ids.Yasmine, ids.Sara, ids.Nora] }),
        200,
      );
    });

    it('lists the members with their name, email, status and when they joined', async () => {
      const res = check(await get(ids.AdminA, `/groups/${groupId}/members`), 200);

      expect(res.body.total).toBe(3);
      expect(res.body.data).toHaveLength(3);
      // Sorted by full name, so the roster reads alphabetically.
      expect(res.body.data.map((row: { fullName: string }) => row.fullName)).toEqual([
        'Nora Member',
        'Sara Member',
        'Yasmine Member',
      ]);
      expect(res.body.data[0]).toMatchObject({
        userId: ids.Nora,
        email: `e2e-groupsportal-nora-${stamp}@school.edu`,
        status: 'ACTIVE',
        addedAt: expect.any(String),
      });
      expect(res.body.addedLast30Days).toBe(3);
    });

    it('pages the roster and searches by name or email', async () => {
      const first = check(await get(ids.AdminA, `/groups/${groupId}/members`, { limit: 2, page: 1 }), 200);
      expect(first.body.data).toHaveLength(2);
      expect(first.body.totalPages).toBe(2);

      const second = check(await get(ids.AdminA, `/groups/${groupId}/members`, { limit: 2, page: 2 }), 200);
      expect(second.body.data).toHaveLength(1);

      const byName = check(await get(ids.AdminA, `/groups/${groupId}/members`, { search: 'sara' }), 200);
      expect(byName.body.data.map((row: { fullName: string }) => row.fullName)).toEqual(['Sara Member']);

      const byEmail = check(await get(ids.AdminA, `/groups/${groupId}/members`, { search: 'nora' }), 200);
      expect(byEmail.body.data[0].userId).toBe(ids.Nora);
    });

    it('is readable by a content manager (groups:read) but not by another school', async () => {
      const manager = await prisma.user.create({
        data: { email: `e2e-groupsportal-manager-${stamp}@school.edu`, fullName: 'Manager', status: 'ACTIVE' },
      });
      const role = await prisma.role.findUniqueOrThrow({ where: { name: 'CONTENT_MANAGER' } });
      await prisma.userAssignment.create({ data: { userId: manager.id, schoolId: schools.A, roleId: role.id } });

      check(await get(manager.id, `/groups/${groupId}/members`), 200);
      check(await get(ids.AdminB, `/groups/${groupId}/members`), 403);
    });

    it('answers 400 for a malformed id, 404 for an unknown group, and 401 without a token', async () => {
      check(await get(ids.AdminA, '/groups/not-a-uuid/members'), 400);
      check(await get(ids.AdminA, '/groups/00000000-0000-4000-8000-000000000000/members'), 404);
      await http().get(`/groups/${groupId}/members`).expect(401);
    });

    it('answers an empty page for a group with no members', async () => {
      const empty = await createGroup(ids.AdminA, 'Empty');
      const res = check(await get(ids.AdminA, `/groups/${empty.id}/members`), 200);
      expect(res.body).toMatchObject({ data: [], total: 0, totalPages: 1 });
    });

    it('drops a removed member from the roster', async () => {
      check(
        await http()
          .delete(`/groups/${groupId}/members/${ids.Nora}`)
          .set('Authorization', await bearer(ids.AdminA)),
        204,
      );
      const res = check(await get(ids.AdminA, `/groups/${groupId}/members`), 200);
      expect(res.body.total).toBe(2);
      expect(res.body.data.map((row: { userId: string }) => row.userId)).not.toContain(ids.Nora);
    });

    it('excludes existing members across pages via GET /users?excludeGroupId and clears creator if creator is deleted', async () => {
      // GET /users?excludeGroupId excludes Yasmine & Sara (still in roster), keeps Nora (removed).
      const candidates = check(
        await get(ids.AdminA, '/users', { schoolId: schools.A, excludeGroupId: groupId, limit: 50 }),
        200,
      );
      const candidateIds = candidates.body.data.map((u: { id: string }) => u.id);
      expect(candidateIds).toContain(ids.Nora);
      expect(candidateIds).not.toContain(ids.Yasmine);
      expect(candidateIds).not.toContain(ids.Sara);

      // Creator deletion preserves the group and nulls createdBy via ON DELETE SET NULL, while keeping the audit row.
      const tempCreator = await prisma.user.create({
        data: { email: `e2e-groupsportal-tempcreator-${stamp}@school.edu`, fullName: 'Temp Creator', status: 'ACTIVE' },
      });
      const saRole = await prisma.role.findUniqueOrThrow({ where: { name: 'SCHOOL_ADMIN' } });
      await prisma.userAssignment.create({ data: { userId: tempCreator.id, schoolId: schools.A, roleId: saRole.id } });

      const created = await createGroup(tempCreator.id, 'Surviving Group');
      expect(created.createdBy).toMatchObject({ id: tempCreator.id });

      const auditRows = await prisma.auditEvent.findMany({
        where: { action: 'group_created', entityId: created.id },
      });
      expect(auditRows).toHaveLength(1);

      await prisma.user.delete({ where: { id: tempCreator.id } });
      const reloaded = check(await get(platformAdminId, `/groups/${created.id}`), 200);
      expect(reloaded.body.createdBy).toBeNull();
    });
  });
});
