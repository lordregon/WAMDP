import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { AuditEvents, type GroupChanges } from '../../audit/builders/audit-events.builder.js';
import { AuditService } from '../../audit/services/audit.service.js';
import { SYSTEM_AUDIT_CONTEXT, type AuditRequestContext } from '../../audit/utils/audit-request-context.util.js';
import type { AuthenticatedUser } from '../../auth/types/authenticated-user.js';
import { assertSchoolAccess, schoolIdFilter } from '../../auth/utils/school-scope.util.js';
import { PrismaService } from '../../database/prisma.service.js';
import type {
  AddGroupMembersDto,
  CreateGroupDto,
  ListGroupMembersQueryDto,
  ListGroupsQueryDto,
  UpdateGroupDto,
} from '../dto/index.js';
import {
  AddGroupMembersResultEntity,
  GroupCreatorEntity,
  GroupDetailEntity,
  GroupMemberEntity,
  PaginatedGroupMembersEntity,
  PaginatedGroupsEntity,
} from '../entities/index.js';

/** What every group read loads: the school name, the creator and the number of members. */
const detailInclude = {
  school: { select: { name: true, status: true } },
  creator: { select: { id: true, fullName: true, email: true } },
  _count: { select: { members: true } },
} satisfies Prisma.GroupInclude;

type GroupWithDetail = Prisma.GroupGetPayload<{ include: typeof detailInclude }>;

/** Column size of `groups.name` (VARCHAR(191)). */
const GROUP_NAME_MAX_LENGTH = 191;

/** Groups (classes, departments, teams) of a school (Sections 4.5 and 4.7). Every change is audited (#51). */
@Injectable()
export class GroupsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  /** POST /groups (#33, #56): 403 outside the admin's schools, 409 if the school already has this name. */
  async createGroup(
    dto: CreateGroupDto,
    actor: AuthenticatedUser,
    auditContext: AuditRequestContext = SYSTEM_AUDIT_CONTEXT,
  ): Promise<GroupDetailEntity> {
    assertSchoolAccess(actor, 'groups:create', dto.schoolId);

    const school = await this.prisma.school.findUnique({ where: { id: dto.schoolId }, select: { status: true } });
    if (!school) {
      throw new NotFoundException(`School with ID ${dto.schoolId} not found`);
    }
    if (school.status === 'deactivated') {
      throw new BadRequestException('Cannot create a group in a deactivated school');
    }

    try {
      return await this.prisma.$transaction(async (tx) => {
        const group = await tx.group.create({
          data: {
            schoolId: dto.schoolId,
            name: dto.name,
            type: dto.type ?? 'class',
            // #56: Who created it, so the list and detail pages can say "created by …".
            createdById: actor.id,
          },
        });

        // #51: the group and its audit row commit together.
        await this.audit.record(
          AuditEvents.groupCreated(
            {
              groupId: group.id,
              group: group.name,
              schoolId: group.schoolId,
              type: group.type,
              createdBy: { userId: actor.id, role: actor.role, schoolId: actor.schoolId },
            },
            auditContext,
          ),
          tx,
        );

        const detailed = await tx.group.findFirst({
          where: { id: group.id, deletedAt: null },
          include: detailInclude,
        });
        return this.toDetail((detailed ?? group) as GroupWithDetail);
      });
    } catch (error) {
      // The unique index decides, so two simultaneous requests cannot both succeed.
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new ConflictException(`A group named '${dto.name}' already exists in this school`);
      }
      throw error;
    }
  }

  /** GET /groups (#34): scoped to the admin's schools; filtering on another school is 403. */
  async listGroups(actor: AuthenticatedUser, query: ListGroupsQueryDto = {}): Promise<PaginatedGroupsEntity> {
    const page = query.page ?? 1;
    const limit = query.limit ?? 10;
    const sortBy = query.sortBy ?? 'createdAt';
    const sortOrder = query.sortOrder ?? (sortBy === 'createdAt' ? 'desc' : 'asc');
    if (query.schoolId) {
      assertSchoolAccess(actor, 'groups:read', query.schoolId);
    }

    const scope = schoolIdFilter(actor, 'groups:read');
    const where: Prisma.GroupWhereInput = {
      deletedAt: null,
      ...(query.schoolId ? { schoolId: query.schoolId } : scope ? { schoolId: scope } : {}),
      ...(query.type && { type: query.type }),
      // MySQL's default collation (utf8mb4_unicode_ci) makes `contains` case-insensitive.
      ...(query.search && { name: { contains: query.search } }),
    };

    const [total, groups] = await Promise.all([
      this.prisma.group.count({ where }),
      this.prisma.group.findMany({
        where,
        // Secondary sort on id keeps pagination stable when values are equal.
        orderBy: [{ [sortBy]: sortOrder }, { id: 'asc' }],
        skip: (page - 1) * limit,
        take: limit,
        include: detailInclude,
      }),
    ]);

    return new PaginatedGroupsEntity({
      data: groups.map((g) => this.toDetail(g)),
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit) || 1,
    });
  }

  /** GET /groups/:id (#34): 404 if unknown, 403 outside the admin's schools. */
  async getGroup(id: string, actor: AuthenticatedUser): Promise<GroupDetailEntity> {
    const group = await this.findGroup(id);
    assertSchoolAccess(actor, 'groups:read', group.schoolId);
    return this.toDetail(group);
  }

  /**
   * GET /groups/:id/members (#56): the roster, page by page, searchable by name or email.
   *
   * Read-only and school-scoped like the group itself: a school admin sees the members of their own
   * groups, a content manager may read the roster (`groups:read`), and asking for another school's group
   * is a 403 rather than an empty page.
   */
  async listMembers(
    id: string,
    query: ListGroupMembersQueryDto,
    actor: AuthenticatedUser,
  ): Promise<PaginatedGroupMembersEntity> {
    const group = await this.findGroup(id);
    assertSchoolAccess(actor, 'groups:read', group.schoolId);

    const page = query.page ?? 1;
    const limit = query.limit ?? 10;
    const search = query.search?.trim();

    const where: Prisma.GroupMemberWhereInput = {
      groupId: id,
      ...(search
        ? {
            user: {
              // MySQL's default collation makes `contains` case-insensitive, as in the other lists.
              OR: [{ fullName: { contains: search } }, { email: { contains: search } }],
            },
          }
        : {}),
    };

    const [total, rows, addedLast30Days] = await Promise.all([
      this.prisma.groupMember.count({ where }),
      this.prisma.groupMember.findMany({
        where,
        // Secondary sort on id keeps pagination stable when two members share a name.
        orderBy: [{ user: { fullName: 'asc' } }, { id: 'asc' }],
        skip: (page - 1) * limit,
        take: limit,
        include: { user: { select: { id: true, fullName: true, email: true, status: true } } },
      }),
      this.prisma.groupMember.count({
        where: { groupId: id, createdAt: { gte: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000) } },
      }),
    ]);

    return new PaginatedGroupMembersEntity({
      data: rows.map(
        (row) =>
          new GroupMemberEntity({
            userId: row.user.id,
            fullName: row.user.fullName,
            email: row.user.email,
            status: row.user.status,
            addedAt: row.createdAt,
          }),
      ),
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit) || 1,
      addedLast30Days,
    });
  }

  /** PATCH /groups/:id (#34): name and type only; nothing is written or audited when nothing changes. */
  async updateGroup(
    id: string,
    dto: UpdateGroupDto,
    actor: AuthenticatedUser,
    auditContext: AuditRequestContext = SYSTEM_AUDIT_CONTEXT,
  ): Promise<GroupDetailEntity> {
    if (dto.name === undefined && dto.type === undefined) {
      throw new BadRequestException('Nothing to update: provide name or type');
    }
    const group = await this.findGroup(id);
    assertSchoolAccess(actor, 'groups:update', group.schoolId);
    if (group.school.status === 'deactivated') {
      throw new BadRequestException('Cannot update a group of a deactivated school');
    }
    if ((dto.name ?? group.name) === group.name && (dto.type ?? group.type) === group.type) {
      return this.toDetail(group);
    }

    try {
      return await this.prisma.$transaction(async (tx) => {
        // Read the before-values under the lock, so two concurrent edits cannot each attribute the
        // other's change to their own audit row (the lesson from PATCH /schools/:id, #51 rule).
        await this.lockGroup(tx, id);
        const fresh = await tx.group.findUniqueOrThrow({ where: { id }, include: detailInclude });

        const changes: GroupChanges = {};
        if (dto.name !== undefined && dto.name !== fresh.name) {
          changes.name = { before: fresh.name, after: dto.name };
        }
        if (dto.type !== undefined && dto.type !== fresh.type) {
          changes.type = { before: fresh.type, after: dto.type };
        }
        // A retried request that changes nothing writes nothing and audits nothing.
        if (Object.keys(changes).length === 0) {
          return this.toDetail(fresh);
        }

        const updated = await tx.group.update({
          where: { id },
          data: {
            ...(dto.name !== undefined && { name: dto.name }),
            ...(dto.type !== undefined && { type: dto.type }),
          },
          include: detailInclude,
        });

        await this.audit.record(
          AuditEvents.groupUpdated(
            {
              groupId: updated.id,
              group: updated.name,
              schoolId: updated.schoolId,
              type: updated.type,
              changes,
              updatedBy: { userId: actor.id, role: actor.role, schoolId: actor.schoolId },
            },
            auditContext,
          ),
          tx,
        );

        return this.toDetail(updated);
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new ConflictException(`A group named '${dto.name}' already exists in this school`);
      }
      throw error;
    }
  }

  /**
   * DELETE /groups/:id (#35): soft delete. In one transaction the group gets `deleted_at` and a renamed
   * `name` (so the name can be reused in the school), loses its memberships and the document access it
   * granted, and assignments pointing to it keep their school role without the group.
   *
   * #51: the deletion is audited once, with the number of memberships it removed.
   */
  async deleteGroup(
    id: string,
    actor: AuthenticatedUser,
    auditContext: AuditRequestContext = SYSTEM_AUDIT_CONTEXT,
  ): Promise<void> {
    const group = await this.findGroup(id);
    assertSchoolAccess(actor, 'groups:delete', group.schoolId);
    if (group.school.status === 'deactivated') {
      throw new BadRequestException('Cannot delete a group of a deactivated school');
    }

    await this.prisma.$transaction(async (tx) => {
      await this.lockGroup(tx, id);
      // Re-read under the lock so a concurrent PATCH rename cannot leave a stale name in the suffix or audit row.
      const fresh =
        (await tx.group.findFirst({
          where: { id, deletedAt: null },
          select: { name: true, schoolId: true, type: true },
        })) ?? group;
      const deletedAt = new Date();
      const suffix = ` [deleted ${deletedAt.toISOString()}]`;
      // Cut by character, not UTF-16 unit, so an emoji is never split (MySQL also counts characters).
      const name = Array.from(fresh.name).slice(0, GROUP_NAME_MAX_LENGTH - suffix.length).join('') + suffix;

      // Conditional on deleted_at: of two simultaneous deletes, only one goes through (and logs).
      const { count } = await tx.group.updateMany({ where: { id, deletedAt: null }, data: { deletedAt, name, updatedAt: deletedAt } });
      if (count === 0) {
        throw new NotFoundException(`Group with ID ${id} not found`);
      }
      const memberCount = await tx.groupMember.count({ where: { groupId: id } });
      await tx.groupMember.deleteMany({ where: { groupId: id } });
      await tx.documentAccess.deleteMany({ where: { groupId: id } });
      await tx.userAssignment.updateMany({ where: { groupId: id }, data: { groupId: null } });

      await this.audit.record(
        AuditEvents.groupDeleted(
          {
            groupId: id,
            group: fresh.name,
            schoolId: fresh.schoolId,
            type: fresh.type,
            memberCount,
            deletedBy: { userId: actor.id, role: actor.role, schoolId: actor.schoolId },
          },
          auditContext,
        ),
        tx,
      );
    });
  }

  /**
   * POST /groups/:id/members (#36): all or nothing. Every user must have an assignment in the group's school
   * (an unknown id gets the same 400, so ids of other schools are not revealed); users already in the group
   * are skipped. The group's `updated_at` moves when someone is added, for the mobile sync.
   *
   * #51: one `group_member_added` row per request, listing the users actually added (nothing is recorded
   * when every requested user was already a member).
   */
  async addMembers(
    id: string,
    dto: AddGroupMembersDto,
    actor: AuthenticatedUser,
    auditContext: AuditRequestContext = SYSTEM_AUDIT_CONTEXT,
  ): Promise<AddGroupMembersResultEntity> {
    const group = await this.findGroup(id);
    assertSchoolAccess(actor, 'groups:manage_members', group.schoolId);
    if (group.school.status === 'deactivated') {
      throw new BadRequestException('Cannot change the members of a group of a deactivated school');
    }

    const userIds = [...new Set(dto.userIds)];
    const eligible = await this.prisma.user.findMany({
      where: { id: { in: userIds }, assignments: { some: { schoolId: group.schoolId } } },
      select: { id: true },
    });
    const eligibleIds = new Set(eligible.map((u) => u.id));
    const rejected = userIds.filter((userId) => !eligibleIds.has(userId));
    if (rejected.length > 0) {
      throw new BadRequestException(`These users do not belong to the school of the group: ${rejected.join(', ')}`);
    }

    return this.prisma.$transaction(async (tx) => {
      await this.lockGroup(tx, id);
      const freshGroup =
        (await tx.group.findFirst({ where: { id, deletedAt: null }, select: { name: true } })) ?? group;
      const existing = await tx.groupMember.findMany({ where: { groupId: id, userId: { in: userIds } }, select: { userId: true } });
      const existingIds = new Set(existing.map((m) => m.userId));
      const added = userIds.filter((userId) => !existingIds.has(userId));
      let memberCount = await tx.groupMember.count({ where: { groupId: id } });
      if (added.length > 0) {
        // skipDuplicates relies on the (group_id, user_id) unique index, so a simultaneous request cannot duplicate.
        await tx.groupMember.createMany({ data: added.map((userId) => ({ groupId: id, userId })), skipDuplicates: true });
        const touchedAt = new Date();
        await tx.group.update({ where: { id }, data: { updatedAt: touchedAt } });
        memberCount = await tx.groupMember.count({ where: { groupId: id } });

        await this.audit.record(
          AuditEvents.groupMemberAdded(
            {
              groupId: id,
              group: freshGroup.name,
              schoolId: group.schoolId,
              userIds: added,
              memberCount,
              addedBy: { userId: actor.id, role: actor.role, schoolId: actor.schoolId },
            },
            auditContext,
          ),
          tx,
        );
      }
      return new AddGroupMembersResultEntity({
        added,
        alreadyMembers: userIds.filter((userId) => existingIds.has(userId)),
        memberCount,
      });
    });
  }

  /**
   * DELETE /groups/:id/members/:userId (#37): 404 if the user is not a member. In one transaction the
   * membership is deleted, the user's assignments pointing to the group lose it (the school role stays),
   * and the group's `updated_at` moves so the next mobile sync sees the change.
   *
   * #51: one `group_member_removed` row per removal, in that same transaction.
   */
  async removeMember(
    id: string,
    userId: string,
    actor: AuthenticatedUser,
    auditContext: AuditRequestContext = SYSTEM_AUDIT_CONTEXT,
  ): Promise<void> {
    const group = await this.findGroup(id);
    assertSchoolAccess(actor, 'groups:manage_members', group.schoolId);
    if (group.school.status === 'deactivated') {
      throw new BadRequestException('Cannot change the members of a group of a deactivated school');
    }

    await this.prisma.$transaction(async (tx) => {
      await this.lockGroup(tx, id);
      const freshGroup =
        (await tx.group.findFirst({ where: { id, deletedAt: null }, select: { name: true } })) ?? group;
      // The count decides: of two simultaneous removals, the second finds nothing and answers 404.
      const { count } = await tx.groupMember.deleteMany({ where: { groupId: id, userId } });
      if (count === 0) {
        throw new NotFoundException(`User ${userId} is not a member of this group`);
      }
      await tx.userAssignment.updateMany({ where: { groupId: id, userId }, data: { groupId: null } });
      await tx.group.update({ where: { id }, data: { updatedAt: new Date() } });

      await this.audit.record(
        AuditEvents.groupMemberRemoved(
          {
            groupId: id,
            group: freshGroup.name,
            schoolId: group.schoolId,
            userId,
            memberCount: await tx.groupMember.count({ where: { groupId: id } }),
            removedBy: { userId: actor.id, role: actor.role, schoolId: actor.schoolId },
          },
          auditContext,
        ),
        tx,
      );
    });
  }

  /**
   * Locks the group row until the transaction ends, so membership changes of one group run one at a time:
   * without it, two simultaneous requests can deadlock (inserting members, then updating the group).
   * 404 if the group was deleted since it was loaded, so members are never changed on a deleted group.
   */
  private async lockGroup(tx: Prisma.TransactionClient, id: string): Promise<void> {
    const rows = await tx.$queryRaw<{ id: string }[]>`SELECT id FROM \`groups\` WHERE id = ${id} AND deleted_at IS NULL FOR UPDATE`;
    if (rows.length === 0) {
      throw new NotFoundException(`Group with ID ${id} not found`);
    }
  }

  /** Loads a group that is not deleted, or throws 404. */
  private async findGroup(id: string): Promise<GroupWithDetail> {
    const group = await this.prisma.group.findFirst({ where: { id, deletedAt: null }, include: detailInclude });
    if (!group) {
      throw new NotFoundException(`Group with ID ${id} not found`);
    }
    return group;
  }

  private toDetail(group: GroupWithDetail): GroupDetailEntity {
    return new GroupDetailEntity({
      id: group.id,
      schoolId: group.schoolId,
      schoolName: group.school?.name ?? '',
      name: group.name,
      type: group.type,
      memberCount: group._count?.members ?? 0,
      // Null for groups made before the creator was recorded, and after the creator is deleted.
      createdBy: group.creator ? new GroupCreatorEntity(group.creator) : null,
      createdAt: group.createdAt,
      updatedAt: group.updatedAt,
    });
  }
}
