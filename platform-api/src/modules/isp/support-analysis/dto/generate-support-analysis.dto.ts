import { Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, IsString, IsUUID, Matches, Max, Min } from 'class-validator';
import { SUPPORTED_LOOKBACK_DAYS } from '../support-analysis.constants';

export class GenerateSupportAnalysisDto {
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(12)
  month!: number;

  @Type(() => Number)
  @IsOptional()
  @IsInt()
  @IsIn(SUPPORTED_LOOKBACK_DAYS, { message: 'Selecione uma janela de 30, 60 ou 90 dias.' })
  lookback_days?: number;

  @IsOptional()
  @IsUUID()
  ixc_connection_id?: string;

  @IsOptional()
  @IsString()
  @Matches(/^[a-zA-Z0-9._:-]{1,120}$/)
  ixc_subject_id?: string;

  @IsUUID()
  connection_id!: string;

  @IsString()
  @Matches(/^[a-zA-Z0-9._:/-]{1,120}$/)
  model!: string;

  @IsOptional()
  @IsIn(['low', 'medium', 'high', 'xhigh'])
  reasoning_effort?: 'low' | 'medium' | 'high' | 'xhigh';
}
