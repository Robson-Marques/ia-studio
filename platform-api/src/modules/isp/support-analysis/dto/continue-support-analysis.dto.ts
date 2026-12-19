import { IsIn, IsOptional, IsString, IsUUID, Matches } from 'class-validator';

export class ContinueSupportAnalysisDto {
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
}
