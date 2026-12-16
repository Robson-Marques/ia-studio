import { IsIn, IsOptional, IsString, IsUUID, Matches } from 'class-validator';

export class ReanalyzeSupportAnalysisDto {
  @IsUUID()
  connection_id!: string;

  @IsString()
  @Matches(/^[a-zA-Z0-9._:/-]{1,120}$/)
  model!: string;

  @IsOptional()
  @IsIn(['low', 'medium', 'high', 'xhigh'])
  reasoning_effort?: 'low' | 'medium' | 'high' | 'xhigh';
}
