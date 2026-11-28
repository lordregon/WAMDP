import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsEmail, IsNotEmpty, IsString, MaxLength, ValidateIf } from 'class-validator';

const trimmed = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);
const email = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim().toLowerCase() : value);
const ifPresent = (_object: unknown, value: unknown) => value !== undefined;

/** Body of PATCH /users/:id (#40). At least one field is required; the status is changed by suspend/reactivate. */
export class UpdateUserProfileDto {
  @ApiPropertyOptional({ example: 'Jane M. Doe', description: 'New full name', maxLength: 191 })
  @Transform(trimmed)
  @ValidateIf(ifPresent)
  @IsString()
  @IsNotEmpty()
  @MaxLength(191)
  fullName?: string;

  @ApiPropertyOptional({
    example: 'jane.doe@school.edu',
    description: "New email; must match the allowed domains of the user's schools and not be used by someone else",
    maxLength: 191,
  })
  @Transform(email)
  @ValidateIf(ifPresent)
  @IsEmail()
  @MaxLength(191)
  email?: string;
}
