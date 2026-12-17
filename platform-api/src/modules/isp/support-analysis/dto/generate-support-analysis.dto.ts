import { Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, IsString, IsUUID, Matches, Max, Min } from 'class-validator';

export class GenerateSupportAnalysisDto {
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(12)
  month!: number;

  @Type(() => Number)
  @IsOptional()
  @IsInt()
  @Min(30)
  @Max(180)
  lookback_days?: number;

  @IsOptional()
  @IsUUID()
  connection_id?: string;

  @IsOptional()
  @IsString()
  @Matches(/^[a-zA-Z0-9._:/-]{1,120}$/)
  model?: string;

  @IsOptional()
  @IsIn(['low', 'medium', 'high', 'xhigh'])
  reasoning_effort?: 'low' | 'medium' | 'high' | 'xhigh';

  @IsOptional()
  @IsUUID()
  ixc_connection_id?: string;

  @IsOptional()
  @IsString()
  @Matches(/^[a-zA-Z0-9._:-]{1,120}$/)
  ixc_subject_id?: string;
}
