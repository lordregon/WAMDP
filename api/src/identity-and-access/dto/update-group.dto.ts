import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsIn, IsNotEmpty, IsString, MaxLength, ValidateIf } from 'class-validator';
import { GROUP_TYPES } from './create-group.dto.js';

const trimmed = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);
const ifPresent = (_object: unknown, value: unknown) => value !== undefined;

/** Body of PATCH /groups/:id (#34). At least one field is required; the school cannot change. */
export class UpdateGroupDto {
  @ApiPropertyOptional({ example: 'Class 4-ISI-B', description: 'New name, unique within the school', maxLength: 191 })
  @Transform(trimmed)
  @ValidateIf(ifPresent)
  @IsString()
  @IsNotEmpty()
  @MaxLength(191)
  name?: string;

  @ApiPropertyOptional({ enum: GROUP_TYPES, description: 'New type' })
  @ValidateIf(ifPresent)
  @IsIn(GROUP_TYPES)
  type?: (typeof GROUP_TYPES)[number];
}
