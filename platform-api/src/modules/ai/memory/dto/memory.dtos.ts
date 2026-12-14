// DTOs de memoria (class-validator — sem any).
import {
  IsBoolean,
  IsInt,
  IsOptional,
  IsString,
  MaxLength,
  Min,
} from 'class-validator';
import { AiMemoryScope } from '@prisma/client';
import { IsEnum } from 'class-validator';

export class CreateMemoryProfileDto {
  @IsString()
  @MaxLength(120)
  name!: string;

  @IsEnum(AiMemoryScope)
  scope!: AiMemoryScope;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  description?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  max_items?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  default_ttl_seconds?: number;
}

export class UpdateMemoryProfileDto {
  @IsOptional()
  @IsString()
  @MaxLength(120)
  name?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  description?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  max_items?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  default_ttl_seconds?: number;

  @IsOptional()
  @IsBoolean()
  is_active?: boolean;
}
