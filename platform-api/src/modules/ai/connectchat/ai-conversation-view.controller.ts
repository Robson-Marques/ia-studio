// Visão de IA/atendimento por conversa — read-only. Mostra ao operador o que a
// Nete juntou e decidiu em UMA conversa: caso técnico ativo (ou o último), com
// hipóteses, ações tomadas e evidência coletada. Não expõe tool-ids nem segredos —
// o que entra aqui é o que o atendente precisa ver.
import { Controller, Get, Param, ParseUUIDPipe } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { RequirePermissions } from '../../../shared/auth/permissions.decorator';
import { PERMISSIONS } from '../../../shared/permissions.constants';
import { TechnicalCaseRepository } from './technical-case.repository';

function presentCase(row: Awaited<ReturnType<TechnicalCaseRepository['findLatestCaseWithDetails']>>) {
  if (!row) return null;
  return {
    id: row.id,
    status: row.status,
    reported_problem: row.reported_problem,
    problem_category: row.problem_category,
    pending_question: row.pending_question,
    next_recommended_action: row.next_recommended_action,
    resolution_summary: row.resolution_summary,
    authenticated_scope: row.authenticated_scope,
    opened_at: row.opened_at,
    last_activity_at: row.last_activity_at,
    resolved_at: row.resolved_at,
    hypotheses: row.hypotheses.map((h) => ({
      id: h.id, code: h.code, label: h.label, state: h.state,
      rationale: h.rationale, last_evaluated_at: h.last_evaluated_at,
    })),
    actions: row.actions.map((a) => ({
      id: a.id, action_type: a.action_type, status: a.status,
      rationale: a.rationale, requested_at: a.requested_at, completed_at: a.completed_at,
      error: a.error, created_at: a.created_at,
    })),
    evidence: row.evidence.map((e) => ({
      id: e.id, kind: e.kind, source: e.source, status: e.status,
      confidence: e.confidence, observed_at: e.observed_at, error: e.error,
    })),
  };
}

@ApiTags('AI — Visão de conversa')
@ApiBearerAuth()
@Controller('ai/conversations')
export class AiConversationViewController {
  constructor(private readonly cases: TechnicalCaseRepository) {}

  // ConnectChat: id EXTERNO da conversa. Mesma permissão de leitura do inbox.
  @Get('connectchat/:conversationId')
  @RequirePermissions(PERMISSIONS.COMM_CONNECTCHAT_READ)
  @ApiOperation({ summary: 'O que a Nete fez nesta conversa do ConnectChat' })
  async forConnectchat(@Param('conversationId') conversationId: string) {
    return presentCase(await this.cases.findLatestCaseWithDetails(conversationId));
  }

  // WhatsApp: uuid da conversa. Quem lê a conversa (qualquer view) pode ver.
  @Get('whatsapp/:chatId')
  @RequirePermissions(
    PERMISSIONS.COMM_WHATSAPP_VIEW_ASSIGNED,
    PERMISSIONS.COMM_WHATSAPP_VIEW_UNASSIGNED,
    PERMISSIONS.COMM_WHATSAPP_VIEW_TEAM,
    PERMISSIONS.COMM_WHATSAPP_VIEW_ALL,
  )
  @ApiOperation({ summary: 'O que a Nete fez nesta conversa do WhatsApp' })
  async forWhatsapp(@Param('chatId', new ParseUUIDPipe()) chatId: string) {
    return presentCase(await this.cases.findLatestCaseWithDetails(chatId));
  }
}
