import { Body, Controller, Delete, ForbiddenException, Get, Param, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { RequirePermissions } from '../../../shared/auth/permissions.decorator';
import { CurrentUser } from '../../../shared/auth/current-user.decorator';
import { AuthenticatedUser } from '../../../shared/auth/auth.types';
import { Auditable } from '../../../shared/audit/auditable.decorator';
import { PERMISSIONS } from '../../../shared/permissions.constants';
import { SupportAnalysisService } from './support-analysis.service';
import { GenerateSupportAnalysisDto } from './dto/generate-support-analysis.dto';
import { ContinueSupportAnalysisDto } from './dto/continue-support-analysis.dto';
import { DEFAULT_LOOKBACK_DAYS } from './support-analysis.constants';

@ApiTags('ISP — Análise mensal de suporte')
@ApiBearerAuth()
@Controller('isp/support-analysis')
export class SupportAnalysisController {
  constructor(private readonly service: SupportAnalysisService) {}

  @Get()
  @RequirePermissions(PERMISSIONS.ISP_SUPPORT_ANALYSIS_READ)
  list() { return this.service.list(); }

  private canReadFinancial(user: AuthenticatedUser): boolean {
    return user?.permissions?.includes(PERMISSIONS.ISP_SUPPORT_ANALYSIS_FINANCE) ?? false;
  }

  @Get('subjects')
  @RequirePermissions(PERMISSIONS.ISP_SUPPORT_ANALYSIS_RUN)
  @ApiOperation({ summary: 'Lista assuntos do IXC para uma análise mensal por assunto' })
  subjects() { return this.service.listSubjects(); }

  @Get(':id')
  @RequirePermissions(PERMISSIONS.ISP_SUPPORT_ANALYSIS_READ)
  findOne(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser) { return this.service.findOne(id, this.canReadFinancial(user)); }

  @Delete(':id')
  @RequirePermissions(PERMISSIONS.ISP_SUPPORT_ANALYSIS_MANAGE)
  @Auditable({ action: 'isp.support-analysis.delete', entityType: 'IspSupportAnalysis', extractEntityId: (args) => args[0] as string })
  @ApiOperation({ summary: 'Exclui a análise e interrompe a execução ativa no próximo checkpoint' })
  delete(@Param('id') id: string) { return this.service.delete(id); }

  @Post(':id/continue')
  @RequirePermissions(PERMISSIONS.ISP_SUPPORT_ANALYSIS_RUN)
  @Auditable({ action: 'isp.support-analysis.continue', entityType: 'IspSupportAnalysis' })
  @ApiOperation({ summary: 'Continua análise falha ou sem atualização a partir da coleta e dos checkpoints salvos' })
  continueAnalysis(@Param('id') id: string, @Body() body: ContinueSupportAnalysisDto, @CurrentUser() user: AuthenticatedUser) {
    return this.service.continueAnalysis(id, this.canReadFinancial(user), body);
  }

  @Post()
  @RequirePermissions(PERMISSIONS.ISP_SUPPORT_ANALYSIS_RUN)
  @Auditable({ action: 'isp.support-analysis.generate', entityType: 'IspSupportAnalysis' })
  @ApiOperation({ summary: 'Enfileira a coleta mensal do IXC e a análise IA com as opções selecionadas' })
  generate(@Body() body: GenerateSupportAnalysisDto, @CurrentUser() user: AuthenticatedUser) {
    return this.service.generate(body.year, body.month, body.lookback_days ?? DEFAULT_LOOKBACK_DAYS, user?.sub, {
      ixc_connection_id: body.ixc_connection_id,
      ixc_subject_id: body.ixc_subject_id,
      connection_id: body.connection_id,
      model: body.model,
      reasoning_effort: body.reasoning_effort,
    }, this.canReadFinancial(user));
  }
}
