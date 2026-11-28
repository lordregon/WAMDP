import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { AppModule } from '../src/app.module.js';
import { TokenService } from '../src/auth/services/token.service.js';
import { PrismaService } from '../src/database/prisma.service.js';

/**
 * Platform-only system status: "are the servers and the database live?".
 *
 * The point of the endpoint is the split, so the tests focus on it: a platform administrator gets a
 * real report (server + database + statistics), while a school administrator, a content manager and a
 * student are refused with 403 even though they can sign in to the portal.
 */
describe('System status (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let tokens: TokenService;
  const stamp = Date.now();
  let testSchoolId: string;
  const created: { userIds: string[] } = { userIds: [] };

  const http = () => request(app.getHttpServer());
  const bearer = async (userId: string) => `Bearer ${(await tokens.issueAccessToken(userId)).accessToken}`;

  /** A user with one assignment in the test school, so the login and the guards behave like production. */
  const newUser = async (email: string, roleName: string): Promise<string> => {
    const role = await prisma.role.findUniqueOrThrow({ where: { name: roleName } });
    const user = await prisma.user.create({
      data: {
        email,
        fullName: `E2E ${roleName}`,
        status: 'ACTIVE',
        passwordHash: 'hash-set-later',
        assignments: { create: { schoolId: testSchoolId, roleId: role.id } },
      },
    });
    created.userIds.push(user.id);
    return user.id;
  };

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleFixture.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true, forbidNonWhitelisted: true }));
    await app.init();
    prisma = app.get(PrismaService);
    tokens = app.get(TokenService);
    testSchoolId = (await prisma.school.create({ data: { name: `Test E2E System School ${stamp}` } })).id;
  });

  afterAll(async () => {
    await prisma.userAssignment.deleteMany({ where: { userId: { in: created.userIds } } });
    await prisma.user.deleteMany({ where: { id: { in: created.userIds } } });
    if (testSchoolId) {
      await prisma.school.deleteMany({ where: { id: testSchoolId } });
    }
    await app.close();
  });

  const platformAdmin = () =>
    prisma.user.findUniqueOrThrow({ where: { email: process.env.PLATFORM_ADMIN_EMAIL || 'admin@wamdp.platform' } });

  it('answers the platform administrator with server, database and statistics', async () => {
    const admin = await platformAdmin();
    const res = await http()
      .get('/system/status')
      .set('Authorization', await bearer(admin.id))
      .expect(200);

    // Server: the API process is alive and reports its own numbers.
    expect(res.body.server).toMatchObject({ status: 'ok', nodeVersion: process.version, pid: expect.any(Number) });
    expect(res.body.server.uptimeSeconds).toBeGreaterThanOrEqual(0);
    expect(res.body.server.memory.rssMb).toBeGreaterThan(0);
    expect(res.body.server.cpu.cores).toBeGreaterThan(0);
    expect(res.body.server.environment).toBeTruthy();

    // Database: a live MySQL 8 with its version, schema and latency.
    expect(res.body.database.status).toBe('ok');
    expect(res.body.database.version).toMatch(/^\d+\.\d+/);
    expect(res.body.database.name).toBeTruthy();
    expect(res.body.database.latencyMs).toBeGreaterThanOrEqual(0);
    expect(res.body.database.tables).toBeGreaterThan(0);

    // Statistics: the seeded data means users and the platform school exist; audit_events may be empty.
    expect(res.body.statistics.usersTotal).toBeGreaterThan(0);
    expect(res.body.statistics.schoolsTotal).toBeGreaterThan(0);
    expect(res.body.statistics.roles).toBeGreaterThanOrEqual(6);
    expect(Number.isInteger(res.body.statistics.auditEvents)).toBe(true);
    expect(res.body.generatedAt).toBeTruthy();

    // Nothing secret leaks: no password hashes, tokens or connection strings.
    const body = JSON.stringify(res.body);
    expect(body).not.toContain('passwordHash');
    expect(body).not.toContain('mysql://');
  });

  it.each(['SCHOOL_ADMIN', 'CONTENT_MANAGER', 'STUDENT'])(
    'refuses a %s with 403',
    async (roleName) => {
      const userId = await newUser(`test-e2e-system-${roleName.toLowerCase()}-${stamp}@demo-a.edu`, roleName);
      await http()
        .get('/system/status')
        .set('Authorization', await bearer(userId))
        .expect(403);
    },
  );

  it('answers 401 without a token', async () => {
    await http().get('/system/status').expect(401);
  });

  it('keeps the report stable across two calls (no accumulating state)', async () => {
    const admin = await platformAdmin();
    const authorization = await bearer(admin.id);

    const first = await http().get('/system/status').set('Authorization', authorization).expect(200);
    const second = await http().get('/system/status').set('Authorization', authorization).expect(200);

    expect(second.body.database.version).toBe(first.body.database.version);
    expect(second.body.statistics.usersTotal).toBeGreaterThanOrEqual(first.body.statistics.usersTotal);
    // Memory and latency move, but never into a negative or non-numeric value.
    expect(second.body.database.latencyMs).toBeGreaterThanOrEqual(0);
    expect(second.body.server.memory.heapUsedMb).toBeGreaterThan(0);
  });
});
