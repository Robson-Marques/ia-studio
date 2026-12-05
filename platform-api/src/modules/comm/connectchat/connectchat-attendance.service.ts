// Atendimento das conversas do ConnectChat — assumir/liberar/transferir/encerrar/
// reabrir, espelhando as regras do WhatsApp (ChatAssignmentService), porém sobre a
// tabela própria comm_connectchat_attendance (a conversa em si é externa). Regras:
// owner nunca é humano; humano é sempre current_handler; assumir da IA é normal (só
// bloqueia se OUTRO humano já pegou); operação em CLOSED (exceto reabrir) → 409.
// Atendimento ≠ envio: aqui NÃO se envia mensagem.
import { ConflictException, Injectable } from '@nestjs/common';
import { CommChatStatus, CommHandlerType, ConnectchatAttendance } from '@prisma/client';
import { ConnectchatAttendanceRepository } from './connectchat-attendance.repository';

export type ConnectchatTransferTarget =
  | { type: 'user'; id: string }
  | { type: 'queue'; id: string }
  | { type: 'team'; id: string };

/** Estado "de fábrica" de uma conversa sem linha de atendimento ainda: aberta,
 *  conduzida pela IA (sem atendente humano). */
export interface ConnectchatAttendanceState {
  attendance_status: CommChatStatus;
  team_id: string | null;
  queue_id: string | null;
  current_handler_type: CommHandlerType | null;
  current_handler_id: string | null;
}

const DEFAULT_STATE: ConnectchatAttendanceState = {
  attendance_status: CommChatStatus.OPEN,
  team_id: null,
  queue_id: null,
  current_handler_type: null,
  current_handler_id: null,
};

function toState(row: ConnectchatAttendance | null): ConnectchatAttendanceState {
  if (!row) return { ...DEFAULT_STATE };
  return {
    attendance_status: row.attendance_status,
    team_id: row.team_id,
    queue_id: row.queue_id,
    current_handler_type: row.current_handler_type,
    current_handler_id: row.current_handler_id,
  };
}

@Injectable()
export class ConnectchatAttendanceService {
  constructor(private readonly repository: ConnectchatAttendanceRepository) {}

  /** Estados de todas as conversas pedidas, para o inbox anexar na listagem. */
  async statesByConversationIds(ids: string[]): Promise<Map<string, ConnectchatAttendanceState>> {
    const rows = await this.repository.findManyByConversationIds(ids);
    const map = new Map<string, ConnectchatAttendanceState>();
    for (const row of rows) map.set(row.conversation_id, toState(row));
    return map;
  }

  async getState(conversationId: string): Promise<ConnectchatAttendanceState> {
    return toState(await this.repository.findByConversationId(conversationId));
  }

  async claim(conversationId: string, userId: string): Promise<ConnectchatAttendanceState> {
    const current = toState(await this.repository.findByConversationId(conversationId));
    if (current.attendance_status === CommChatStatus.CLOSED) {
      throw new ConflictException('Conversa encerrada. Reabra primeiro.');
    }
    // Só bloqueia se OUTRO humano já está no comando. Assumir da IA é normal.
    if (current.current_handler_type === CommHandlerType.USER && current.current_handler_id !== userId) {
      throw new ConflictException('Outro atendente já assumiu esta conversa.');
    }
    const now = new Date();
    const row = await this.repository.upsert(conversationId, {
      attendance_status: CommChatStatus.IN_PROGRESS,
      current_handler_type: CommHandlerType.USER,
      current_handler_id: userId,
      assigned_at: now,
      assigned_by_user_id: userId,
      last_assignment_at: now,
    });
    return toState(row);
  }

  async release(conversationId: string): Promise<ConnectchatAttendanceState> {
    const current = toState(await this.repository.findByConversationId(conversationId));
    if (current.attendance_status === CommChatStatus.CLOSED) {
      throw new ConflictException('Conversa encerrada. Reabra primeiro.');
    }
    // Devolve para o grupo: sai o atendente humano, preserva equipe/fila, volta a OPEN.
    const row = await this.repository.upsert(conversationId, {
      attendance_status: CommChatStatus.OPEN,
      team_id: current.team_id,
      queue_id: current.queue_id,
      current_handler_type: null,
      current_handler_id: null,
      assigned_at: null,
    });
    return toState(row);
  }

  async transfer(conversationId: string, target: ConnectchatTransferTarget, byUserId: string): Promise<ConnectchatAttendanceState> {
    const current = toState(await this.repository.findByConversationId(conversationId));
    if (current.attendance_status === CommChatStatus.CLOSED) {
      throw new ConflictException('Conversa encerrada. Reabra primeiro.');
    }
    const now = new Date();
    const base = {
      attendance_status: CommChatStatus.IN_PROGRESS,
      team_id: current.team_id,
      queue_id: current.queue_id,
      current_handler_type: current.current_handler_type,
      current_handler_id: current.current_handler_id,
      assigned_by_user_id: byUserId,
      last_assignment_at: now,
    };
    if (target.type === 'user') {
      base.current_handler_type = CommHandlerType.USER;
      base.current_handler_id = target.id;
    } else if (target.type === 'queue') {
      base.queue_id = target.id;
      base.current_handler_type = null;
      base.current_handler_id = null;
    } else {
      base.team_id = target.id;
      base.current_handler_type = null;
      base.current_handler_id = null;
    }
    return toState(await this.repository.upsert(conversationId, base));
  }

  async close(conversationId: string): Promise<ConnectchatAttendanceState> {
    const row = await this.repository.upsert(conversationId, {
      attendance_status: CommChatStatus.CLOSED,
      closed_at: new Date(),
    });
    return toState(row);
  }

  async reopen(conversationId: string): Promise<ConnectchatAttendanceState> {
    // Reabrir sempre volta a OPEN preservando o atendente/equipe/fila.
    const row = await this.repository.upsert(conversationId, {
      attendance_status: CommChatStatus.OPEN,
      closed_at: null,
    });
    return toState(row);
  }
}
