import { Injectable } from '@nestjs/common';
import { IspSupportAnalysisStatus, Prisma } from '@prisma/client';
import { PrismaService } from '../../../shared/prisma/prisma.service';

const SUMMARY_SELECT = {
  id: true, year: true, month: true, lookback_days: true, include_financial_data: true, status: true, stage: true,
  progress_current: true, progress_total: true, progress_detail: true,
  source_connection_count: true, source_subject_count: true, source_order_count: true,
  source_client_count: true, model: true, ai_connection_id: true, requested_model: true,
  reasoning_effort: true, ixc_connection_id: true, ixc_subject_id: true, ixc_subject_name: true,
  prompt_tokens: true, completion_tokens: true,
  cost_usd: true, error_message: true, started_at: true, completed_at: true, created_at: true, updated_at: true,
} satisfies Prisma.IspSupportAnalysisSelect;

@Injectable()
export class SupportAnalysisRepository {
  constructor(private readonly prisma: PrismaService) {}

  async list() {
    const items = await this.prisma.ispSupportAnalysis.findMany({
      orderBy: { created_at: 'desc' }, take: 500, select: SUMMARY_SELECT,
    });
    return items.map((item) => ({
      ...item,
      has_ai_report: item.status === 'COMPLETED'
        && Boolean(item.ai_connection_id)
        && String(item.progress_detail || '').startsWith('Análise concluída.'),
    }));
  }

  findById(id: string) {
    return this.prisma.ispSupportAnalysis.findUnique({ where: { id } });
  }

  findSummaryById(id: string) {
    return this.prisma.ispSupportAnalysis.findUnique({ where: { id }, select: SUMMARY_SELECT });
  }

  findActiveForPeriod(year: number, month: number, connectionId: string | null, subjectId: string | null, lookbackDays: number) {
    return this.prisma.ispSupportAnalysis.findFirst({
      where: {
        year, month,
        lookback_days: lookbackDays,
        ixc_connection_id: connectionId,
        ixc_subject_id: subjectId,
        status: { in: [IspSupportAnalysisStatus.QUEUED, IspSupportAnalysisStatus.RUNNING] },
      },
      orderBy: { created_at: 'desc' }, select: SUMMARY_SELECT,
    });
  }

  create(data: Prisma.IspSupportAnalysisUncheckedCreateInput) {
    return this.prisma.ispSupportAnalysis.create({ data });
  }

  update(id: string, data: Prisma.IspSupportAnalysisUncheckedUpdateInput) {
    return this.prisma.ispSupportAnalysis.update({ where: { id }, data });
  }

  transition(id: string, from: IspSupportAnalysisStatus, data: Prisma.IspSupportAnalysisUncheckedUpdateInput) {
    return this.prisma.ispSupportAnalysis.updateMany({ where: { id, status: from }, data });
  }

  transitionStaleActive(id: string, staleBefore: Date, data: Prisma.IspSupportAnalysisUncheckedUpdateInput) {
    return this.prisma.ispSupportAnalysis.updateMany({
      where: {
        id,
        status: { in: [IspSupportAnalysisStatus.QUEUED, IspSupportAnalysisStatus.RUNNING] },
        updated_at: { lt: staleBefore },
      },
      data,
    });
  }

  deleteById(id: string) {
    return this.prisma.ispSupportAnalysis.deleteMany({ where: { id } });
  }

  async findStatus(id: string): Promise<IspSupportAnalysisStatus | null> {
    const report = await this.prisma.ispSupportAnalysis.findUnique({ where: { id }, select: { status: true } });
    return report?.status ?? null;
  }
}
