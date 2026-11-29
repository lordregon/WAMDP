import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, ParseUUIDPipe, Patch, Post, Query, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiParam, ApiResponse, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import { auditContextFromRequest } from '../../audit/utils/audit-request-context.util.js';
import { CurrentUser, RequirePermission } from '../../auth/decorators/auth.decorators.js';
import type { AuthenticatedUser } from '../../auth/types/authenticated-user.js';
import {
  AddGroupMembersDto,
  CreateGroupDto,
  ListGroupMembersQueryDto,
  ListGroupsQueryDto,
  UpdateGroupDto,
} from '../dto/index.js';
import {
  AddGroupMembersResultEntity,
  GroupDetailEntity,
  PaginatedGroupMembersEntity,
  PaginatedGroupsEntity,
} from '../entities/index.js';
import { GroupsService } from '../services/groups.service.js';

/**
 * Groups of a school: platform admins act on every school, school admins on their own only.
 * Content managers can list and view the groups of their school, not change them.
 */
@ApiTags('Groups')
@ApiBearerAuth('bearer-jwt')
@ApiResponse({ status: 401, description: 'Missing, invalid or expired token' })
@ApiResponse({ status: 403, description: 'Missing permission or another school' })
@Controller('groups')
export class GroupsController {
  constructor(private readonly groupsService: GroupsService) {}

  @Post()
  @RequirePermission('groups:create')
  @ApiOperation({
    summary: 'Create a group in a school',
    description:
      'Creates a class, department or team. The name is unique within the school, ignoring case. ' +
      'School admins can only create groups in their own schools.',
  })
  @ApiResponse({ status: 201, description: 'The created group', type: GroupDetailEntity })
  @ApiResponse({ status: 400, description: 'Invalid body or deactivated school' })
  @ApiResponse({ status: 404, description: 'School not found' })
  @ApiResponse({ status: 409, description: 'A group with this name already exists in the school' })
  async createGroup(
    @Body() dto: CreateGroupDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
  ): Promise<GroupDetailEntity> {
    return this.groupsService.createGroup(dto, actor, auditContextFromRequest(req));
  }

  @Get()
  @RequirePermission('groups:read')
  @ApiOperation({
    summary: 'List groups with filters and pagination',
    description:
      'Filter by school, type and part of the name. Platform admins see every school; school admins and content ' +
      'managers only their own (filtering on another school returns 403). Each group carries its member count.',
  })
  @ApiResponse({ status: 200, description: 'One page of groups', type: PaginatedGroupsEntity })
  @ApiResponse({ status: 400, description: 'Invalid query parameter' })
  async listGroups(
    @Query() query: ListGroupsQueryDto,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<PaginatedGroupsEntity> {
    return this.groupsService.listGroups(actor, query);
  }

  @Get(':id')
  @RequirePermission('groups:read')
  @ApiOperation({ summary: 'View a group with its member count' })
  @ApiParam({ name: 'id', description: 'Group UUID' })
  @ApiResponse({ status: 200, description: 'The group', type: GroupDetailEntity })
  @ApiResponse({ status: 400, description: 'id is not a valid UUID' })
  @ApiResponse({ status: 404, description: 'Group not found' })
  async getGroup(
    @Param('id', new ParseUUIDPipe()) id: string,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<GroupDetailEntity> {
    return this.groupsService.getGroup(id, actor);
  }

  @Patch(':id')
  @RequirePermission('groups:update')
  @ApiOperation({
    summary: "Update a group's name or type",
    description:
      'The name stays unique within the school. The school cannot be changed. Content managers cannot update groups.',
  })
  @ApiParam({ name: 'id', description: 'Group UUID' })
  @ApiResponse({ status: 200, description: 'The updated group', type: GroupDetailEntity })
  @ApiResponse({ status: 400, description: 'Invalid id or body, nothing to update, or deactivated school' })
  @ApiResponse({ status: 404, description: 'Group not found' })
  @ApiResponse({ status: 409, description: 'A group with this name already exists in the school' })
  async updateGroup(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: UpdateGroupDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
  ): Promise<GroupDetailEntity> {
    return this.groupsService.updateGroup(id, dto, actor, auditContextFromRequest(req));
  }

  @Get(':id/members')
  @RequirePermission('groups:read')
  @ApiOperation({
    summary: "A group's roster, page by page",
    description:
      'Members of a group with the name, email and account status of each user, and when they joined. ' +
      'Searchable by name or email. School-scoped like the group itself: another school’s group is a 403.',
  })
  @ApiParam({ name: 'id', description: 'Group UUID' })
  @ApiResponse({ status: 200, description: 'One page of the roster', type: PaginatedGroupMembersEntity })
  @ApiResponse({ status: 400, description: 'Invalid id or query parameter' })
  @ApiResponse({ status: 403, description: "The group belongs to another school" })
  @ApiResponse({ status: 404, description: 'Group not found or deleted' })
  async listMembers(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Query() query: ListGroupMembersQueryDto,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<PaginatedGroupMembersEntity> {
    return this.groupsService.listMembers(id, query, actor);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @RequirePermission('groups:delete')
  @ApiOperation({
    summary: 'Delete a group (soft delete)',
    description:
      'The group is kept with deleted_at and renamed, so the name can be reused. Its memberships and the document ' +
      'access it granted are removed; members keep their school role. Deleted groups no longer appear anywhere.',
  })
  @ApiParam({ name: 'id', description: 'Group UUID' })
  @ApiResponse({ status: 204, description: 'Group deleted' })
  @ApiResponse({ status: 400, description: 'Invalid id or deactivated school' })
  @ApiResponse({ status: 404, description: 'Group not found or already deleted' })
  async deleteGroup(
    @Param('id', new ParseUUIDPipe()) id: string,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
  ): Promise<void> {
    await this.groupsService.deleteGroup(id, actor, auditContextFromRequest(req));
  }

  @Post(':id/members')
  @HttpCode(HttpStatus.OK)
  @RequirePermission('groups:manage_members')
  @ApiOperation({
    summary: 'Add members to a group',
    description:
      "All or nothing: every user must belong to the group's school, otherwise nobody is added (400 listing them). " +
      'Users already in the group are skipped and reported in alreadyMembers.',
  })
  @ApiParam({ name: 'id', description: 'Group UUID' })
  @ApiResponse({ status: 200, description: 'Members added', type: AddGroupMembersResultEntity })
  @ApiResponse({ status: 400, description: "Invalid id or body, a user outside the group's school, or deactivated school" })
  @ApiResponse({ status: 404, description: 'Group not found or deleted' })
  async addMembers(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: AddGroupMembersDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
  ): Promise<AddGroupMembersResultEntity> {
    return this.groupsService.addMembers(id, dto, actor, auditContextFromRequest(req));
  }

  @Delete(':id/members/:userId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @RequirePermission('groups:manage_members')
  @ApiOperation({
    summary: 'Remove a member from a group',
    description:
      'The user loses the access that came from the group (membership, and the group on their assignments) but keeps ' +
      "their school role. The group's updated_at changes so the next mobile sync sees it.",
  })
  @ApiParam({ name: 'id', description: 'Group UUID' })
  @ApiParam({ name: 'userId', description: 'User UUID' })
  @ApiResponse({ status: 204, description: 'Member removed' })
  @ApiResponse({ status: 400, description: 'Invalid id or deactivated school' })
  @ApiResponse({ status: 404, description: 'Group not found or deleted, or the user is not a member of the group' })
  async removeMember(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Param('userId', new ParseUUIDPipe()) userId: string,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
  ): Promise<void> {
    await this.groupsService.removeMember(id, userId, actor, auditContextFromRequest(req));
  }
}
