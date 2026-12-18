import { Body, Controller, Delete, ForbiddenException, Get, Param, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { RequirePermissions } from '../../../shared/auth/permissions.decorator';
import { CurrentUser } from '../../../shared/auth/current-user.decorator';
import { AuthenticatedUser } from '../../../shared/auth/auth.types';
import { Auditable } from '../../../shared/audit/auditable.decorator';
import { PERMISSIONS } from '../../../shared/permissions.constants';
import { SupportAnalysisService } from './support-analysis.service';
import { GenerateSupportAnalysisDto } from './dto/generate-support-analysis.dto';
import { ReanalyzeSupportAnalysisDto } from './dto/reanalyze-support-analysis.dto';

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
  @ApiOperation({ summary: 'Exclui uma análise concluída ou com falha' })
  delete(@Param('id') id: string) { return this.service.delete(id); }

  @Post(':id/continue')
  @RequirePermissions(PERMISSIONS.ISP_SUPPORT_ANALYSIS_RUN)
  @Auditable({ action: 'isp.support-analysis.continue', entityType: 'IspSupportAnalysis' })
  @ApiOperation({ summary: 'Continua uma análise interrompida a partir do progresso salvo' })
  continueAnalysis(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser) { return this.service.continueAnalysis(id, this.canReadFinancial(user)); }

  @Post(':id/reanalyze')
  @RequirePermissions(PERMISSIONS.ISP_SUPPORT_ANALYSIS_RUN)
  @Auditable({ action: 'isp.support-analysis.reanalyze', entityType: 'IspSupportAnalysis' })
  @ApiOperation({ summary: 'Reanalisa a coleta salva usando uma nova configuração de IA' })
  reanalyze(@Param('id') id: string, @Body() body: ReanalyzeSupportAnalysisDto, @CurrentUser() user: AuthenticatedUser) {
    return this.service.reanalyze(id, body, this.canReadFinancial(user));
  }

  @Post()
  @RequirePermissions(PERMISSIONS.ISP_SUPPORT_ANALYSIS_RUN)
  @Auditable({ action: 'isp.support-analysis.generate', entityType: 'IspSupportAnalysis' })
  @ApiOperation({ summary: 'Enfileira a varredura mensal das O.S. finalizadas do IXC' })
  generate(@Body() body: GenerateSupportAnalysisDto, @CurrentUser() user: AuthenticatedUser) {
    const includeFinancialData = body.include_financial_data === true;
    if (includeFinancialData && !this.canReadFinancial(user)) {
      throw new ForbiddenException('A inclusão de dados financeiros exige a permissão financeira ISP.');
    }
    return this.service.generate(body.month, body.lookback_days ?? 90, user?.sub, {
      connection_id: body.connection_id,
      model: body.model,
      reasoning_effort: body.reasoning_effort,
      ixc_connection_id: body.ixc_connection_id,
      ixc_subject_id: body.ixc_subject_id,
      include_financial_data: includeFinancialData,
    });
  }
}
