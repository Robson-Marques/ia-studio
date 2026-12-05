// Porta ÚNICA ao banco de comm_connectchat_attendance. As conversas do ConnectChat
// vêm ao vivo do sistema externo; aqui mora só o estado de ATENDIMENTO (status,
// equipe, fila, atendente), keyado pelo id externo da conversa, para o inbox
// unificado filtrar e agir igual ao WhatsApp.
import { Injectable } from '@nestjs/common';
import { ConnectchatAttendance, Prisma } from '@prisma/client';
import { PrismaService } from '../../../shared/prisma/prisma.service';

@Injectable()
export class ConnectchatAttendanceRepository {
  constructor(private readonly prisma: PrismaService) {}

  findByConversationId(conversationId: string): Promise<ConnectchatAttendance | null> {
    return this.prisma.connectchatAttendance.findUnique({ where: { conversation_id: conversationId } });
  }

  findManyByConversationIds(ids: string[]): Promise<ConnectchatAttendance[]> {
    if (ids.length === 0) return Promise.resolve([]);
    return this.prisma.connectchatAttendance.findMany({ where: { conversation_id: { in: ids } } });
  }

  upsert(
    conversationId: string,
    data: Omit<Prisma.ConnectchatAttendanceUncheckedCreateInput, 'conversation_id' | 'id' | 'created_at' | 'updated_at'>,
  ): Promise<ConnectchatAttendance> {
    return this.prisma.connectchatAttendance.upsert({
      where: { conversation_id: conversationId },
      create: { conversation_id: conversationId, ...data },
      update: data,
    });
  }

  // Trilha de atendimento (comm_connectchat_attendance_events). Best-effort: uma
  // falha de gravação de histórico nunca derruba a ação de atendimento.
  async recordEvent(data: Prisma.ConnectchatAttendanceEventUncheckedCreateInput): Promise<void> {
    try {
      await this.prisma.connectchatAttendanceEvent.create({ data });
    } catch {
      // trilha é best-effort
    }
  }

  timeline(conversationId: string, take = 100) {
    return this.prisma.connectchatAttendanceEvent.findMany({
      where: { conversation_id: conversationId },
      orderBy: { created_at: 'desc' },
      take,
    });
  }
}
