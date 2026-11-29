import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsEmail, IsNotEmpty, IsString, MaxLength, ValidateIf } from 'class-validator';

const trimmed = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);
const ifPresent = (_object: unknown, value: unknown) => value !== undefined;

export class UpdateUserDto {
  @ApiPropertyOptional({ example: 'john.new@school.edu', description: 'Updated email' })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim().toLowerCase() : value))
  @ValidateIf(ifPresent)
  @IsEmail()
  @MaxLength(191)
  email?: string;

  @ApiPropertyOptional({ example: 'John M. Doe', description: 'Updated full name' })
  @Transform(trimmed)
  @ValidateIf(ifPresent)
  @IsString()
  @IsNotEmpty()
  @MaxLength(191)
  fullName?: string;

  @ApiPropertyOptional({ example: 'active', description: 'User account status' })
  @ValidateIf(ifPresent)
  @IsString()
  @IsNotEmpty()
  status?: string;

  @ApiPropertyOptional({ example: '123e4567-e89b-12d3-a456-426614174001', description: 'School UUID' })
  @ValidateIf(ifPresent)
  @IsString()
  @IsNotEmpty()
  schoolId?: string;
}
