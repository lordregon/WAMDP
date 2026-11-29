import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

/** The user who created a group; the list and the detail page show it as "created by". */
export class GroupCreatorEntity {
  @ApiProperty({ example: '123e4567-e89b-12d3-a456-426614174000', description: 'Creator user id' })
  id: string;

  @ApiProperty({ example: 'Sara Benali', description: 'Creator full name' })
  fullName: string;

  @ApiProperty({ example: 'sara@school.edu', description: 'Creator email' })
  email: string;

  constructor(partial: Partial<GroupCreatorEntity>) {
    Object.assign(this, partial);
  }
}

/**
 * A user in a group's roster (GET /groups/:id/members).
 *
 * `addedAt` is `group_members.created_at`: when the user joined the group, which is what a roster is
 * usually read for ("who was added last?").
 */
export class GroupMemberEntity {
  @ApiProperty({ example: '123e4567-e89b-12d3-a456-426614174002', description: 'User id' })
  userId: string;

  @ApiProperty({ example: 'Yasmine Haddad', description: 'Full name' })
  fullName: string;

  @ApiProperty({ example: 'yasmine@school.edu', description: 'Email' })
  email: string;

  @ApiProperty({ example: 'ACTIVE', enum: ['INVITED', 'ACTIVE', 'SUSPENDED'], description: 'Account status' })
  status: string;

  @ApiProperty({ example: '2026-10-20T10:00:00.000Z', description: 'When the user joined the group' })
  addedAt: Date;

  constructor(partial: Partial<GroupMemberEntity>) {
    Object.assign(this, partial);
  }
}

/** One page of a group's roster. */
export class PaginatedGroupMembersEntity {
  @ApiProperty({ type: [GroupMemberEntity], description: 'Members of the current page' })
  data: GroupMemberEntity[];

  @ApiProperty({ example: 32, description: 'Total number of members in the group' })
  total: number;

  @ApiProperty({ example: 1 })
  page: number;

  @ApiProperty({ example: 10 })
  limit: number;

  @ApiProperty({ example: 4 })
  totalPages: number;

  @ApiPropertyOptional({ example: 24, description: 'Members added in the last 30 days (roster summary)' })
  addedLast30Days?: number;

  constructor(partial: Partial<PaginatedGroupMembersEntity>) {
    Object.assign(this, partial);
  }
}
