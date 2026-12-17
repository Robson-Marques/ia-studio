import { BadRequestException, Injectable } from '@nestjs/common';
import { Connection } from '@prisma/client';
import { ConnectionsService } from '../../integration/connections/connections.service';
import { IspConnectionResolver } from '../isp-connection.resolver';
import { SupportAnalysisRepository } from './support-analysis.repository';
import { SafeIxcOrder, SupportSubjectCategory } from './support-analysis.types';

const SUBJECT_TABLE = 'su_oss_assunto';
const ORDER_TABLE = 'su_oss_chamado';
const PAGE_SIZE = 500;
const MAX_ROWS_PER_SUBJECT = 200_000;
const MAX_PAGES_PER_SUBJECT = Math.ceil(MAX_ROWS_PER_SUBJECT / PAGE_SIZE) + 1;

export interface IxcSubject { id: string; name: string; category: SupportSubjectCategory }
export interface IxcConnectionSubjects { connection: Connection; subjects: IxcSubject[] }
export interface SupportAnalysisSubjectFilter { ixc_connection_id?: string | null; ixc_subject_id?: string | null }

@Injectable()
export class SupportAnalysisReader {
  constructor(
    private readonly connections: ConnectionsService,
    private readonly resolver: IspConnectionResolver,
    private readonly repository: SupportAnalysisRepository,
  ) {}

  async listSubjects(analysisId?: string, filter: SupportAnalysisSubjectFilter = {}): Promise<IxcConnectionSubjects[]> {
    const allConnections = await this.resolver.resolveAll();
    const connections = filter.ixc_connection_id
      ? allConnections.filter((connection) => connection.id === filter.ixc_connection_id)
      : allConnections;
    if (filter.ixc_connection_id && connections.length === 0) {
      throw new BadRequestException('A conexão IXC escolhida não está ativa ou não foi encontrada.');
    }
    const result: IxcConnectionSubjects[] = [];
    for (const connection of connections) {
      const rows = await this.listAll(connection, SUBJECT_TABLE, { sortname: `${SUBJECT_TABLE}.id` });
      const discovered = rows.map((row) => {
        const id = scalar(row['id']);
        if (!id) throw new BadRequestException(`O IXC devolveu uma linha sem id na tabela ${SUBJECT_TABLE}; a varredura foi interrompida.`);
        const name = scalar(row['assunto']) ?? scalar(row['descricao']) ?? scalar(row['nome']) ?? `Assunto ${id}`;
        return { id, name, category: categorizeSubject(name) };
      });
      const subjects = filter.ixc_subject_id
        ? discovered.filter((subject) => subject.id === filter.ixc_subject_id)
        : discovered;
      result.push({ connection, subjects });
    }
    if (filter.ixc_subject_id && !result.some((item) => item.subjects.length > 0)) {
      throw new BadRequestException('O assunto escolhido não foi encontrado nessa conexão IXC. Atualize a lista de assuntos e tente novamente.');
    }
    const total = result.reduce((sum, item) => sum + item.subjects.length, 0);
    if (analysisId) {
      await this.repository.update(analysisId, {
        source_connection_count: connections.length,
        source_subject_count: total,
        progress_total: total,
        stage: 'SUBJECT_SCAN',
        progress_detail: `Assuntos encontrados: ${total} em ${connections.length} conexão(ões).`,
      });
    }
    return result;
  }

  async listFinalizedOrders(
    analysisId: string,
    connection: Connection,
    subject: IxcSubject,
    from: string,
    toExclusive: string,
  ): Promise<SafeIxcOrder[]> {
    const filters = [
      { TB: `${ORDER_TABLE}.id_assunto`, OP: '=', P: subject.id },
      { TB: `${ORDER_TABLE}.status`, OP: '=', P: 'F' },
      // O IXC representa intervalo de data num único filtro BE (P/P2). Dois
      // filtros independentes na mesma coluna podem ser aceitos sem erro e
      // voltar vazios; P2 é inclusivo, então fechamos no último segundo do dia.
      { TB: `${ORDER_TABLE}.data_fechamento`, OP: 'BE', P: toIxcDateTime(from), P2: toIxcDateTimeBefore(toExclusive) },
    ];
    const out: SafeIxcOrder[] = [];
    for (let page = 1; page <= MAX_PAGES_PER_SUBJECT; page += 1) {
      const rows = await this.readPage(connection, ORDER_TABLE, {
        page: String(page), rp: String(PAGE_SIZE), sortname: `${ORDER_TABLE}.id`, sortorder: 'asc',
        grid_param: filters,
      });
      const projected = rows.map(projectOrder);
      for (const order of projected) {
        const closedAt = normalizedDate(order.data_fechamento);
        if (order.status.toUpperCase() !== 'F' || order.id_assunto !== subject.id || !closedAt || closedAt < from || closedAt >= toExclusive) {
          throw new BadRequestException(
            `O IXC devolveu uma O.S. fora dos filtros esperados (assunto ${subject.id}, finalizada, ${from} a ${toExclusive}). A leitura foi interrompida para evitar um relatório incorreto.`,
          );
        }
      }
      out.push(...projected);
      if (out.length > MAX_ROWS_PER_SUBJECT) {
        throw new BadRequestException(`O assunto ${subject.id} na conexão ${connection.name} ultrapassou o limite seguro de ${MAX_ROWS_PER_SUBJECT} O.S.; o relatório não será concluído parcialmente.`);
      }
      await this.repository.update(analysisId, {
        stage: 'ORDER_SCAN',
        progress_detail: `${connection.name}: assunto ${subject.id} — página ${page}; ${out.length} O.S. lidas.`,
      });
      if (rows.length < PAGE_SIZE) return out;
    }
    throw new BadRequestException(
      `A leitura do assunto ${subject.id} na conexão ${connection.name} atingiu ${MAX_PAGES_PER_SUBJECT * PAGE_SIZE} O.S. O relatório foi interrompido para não salvar um resultado incompleto.`,
    );
  }

  private async listAll(connection: Connection, table: string, base: Record<string, unknown>) {
    const out: Record<string, unknown>[] = [];
    for (let page = 1; page <= MAX_PAGES_PER_SUBJECT; page += 1) {
      const rows = await this.readPage(connection, table, {
        ...base, page: String(page), rp: String(PAGE_SIZE), sortname: `${table}.id`, sortorder: 'asc',
      });
      out.push(...rows);
      if (rows.length < PAGE_SIZE) return out;
    }
    throw new BadRequestException(`A tabela ${table} excedeu o limite de paginação. O relatório não foi iniciado para evitar omissão de dados.`);
  }

  private async readPage(connection: Connection, table: string, params: Record<string, unknown>): Promise<Record<string, unknown>[]> {
    const result = await this.connections.execute(connection.id, 'ixc.listar', { tabela: table, ...params });
    if (Array.isArray(result)) return result as Record<string, unknown>[];
    if (!result || typeof result !== 'object') {
      throw new BadRequestException(`O IXC não retornou uma resposta de listagem válida para ${table}.`);
    }
    const data = (result as Record<string, unknown>)['data'];
    if (Array.isArray(data)) return data as Record<string, unknown>[];
    if (data && typeof data === 'object') return Object.values(data as Record<string, Record<string, unknown>>);
    throw new BadRequestException(`O IXC não retornou os registros de ${table}; a leitura não será tratada como lista vazia.`);
  }
}

function scalar(value: unknown): string | null {
  if (typeof value === 'string' || typeof value === 'number') {
    const text = String(value).trim();
    return text || null;
  }
  return null;
}

function projectOrder(row: Record<string, unknown>): SafeIxcOrder {
  const id = scalar(row['id']);
  const customerId = scalar(row['id_cliente']);
  const subjectId = scalar(row['id_assunto']);
  if (!id || !customerId || !subjectId) {
    throw new BadRequestException(`O IXC devolveu uma O.S. sem id, id_cliente ou id_assunto na tabela ${ORDER_TABLE}.`);
  }
  return {
    id,
    id_cliente: customerId,
    id_assunto: subjectId,
    status: scalar(row['status']) ?? '',
    data_abertura: scalar(row['data_abertura']),
    data_fechamento: scalar(row['data_fechamento']),
    data_final: scalar(row['data_final']),
    id_tecnico: scalar(row['id_tecnico']),
    setor: scalar(row['setor']),
    id_ticket: scalar(row['id_ticket']),
    mensagem: scalar(row['mensagem']) ?? '',
    mensagem_resposta: scalar(row['mensagem_resposta']) ?? '',
  };
}

function normalizedDate(value: string | null): string | null {
  if (!value) return null;
  const iso = value.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`;
  const br = value.match(/^(\d{2})\/(\d{2})\/(\d{4})/);
  return br ? `${br[3]}-${br[2]}-${br[1]}` : null;
}

function toIxcDateTime(isoDate: string): string {
  return `${isoDate} 00:00:00`;
}

function toIxcDateTimeBefore(isoDate: string): string {
  const [year, month, day] = isoDate.split('-').map(Number);
  const previousDay = new Date(Date.UTC(year, month - 1, day) - 86_400_000).toISOString().slice(0, 10);
  return `${previousDay} 23:59:59`;
}

export function categorizeSubject(name: string): SupportSubjectCategory {
  const normalized = name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  if (/(cancel|encerramento|desativ)/.test(normalized)) return 'CANCELAMENTO';
  if (/(retirada|recolha|material|equipamento|comodato)/.test(normalized)) return 'RETIRADA_MATERIAL';
  if (/(sincron|sync)/.test(normalized)) return 'SINCRONIZACAO';
  if (/(suporte|tecnico|tecnica|atendimento)/.test(normalized)) return 'SUPORTE';
  return 'OUTROS';
}
