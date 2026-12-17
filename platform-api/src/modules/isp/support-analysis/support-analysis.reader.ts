import { BadRequestException, Injectable } from '@nestjs/common';
import { Connection } from '@prisma/client';
import { ConnectionsService } from '../../integration/connections/connections.service';
import { IspConnectionResolver } from '../isp-connection.resolver';
import { SupportAnalysisRepository } from './support-analysis.repository';
import { SafeIxcContract, SafeIxcOrder, SupportSubjectCategory } from './support-analysis.types';

const SUBJECT_TABLE = 'su_oss_assunto';
const ORDER_TABLE = 'su_oss_chamado';
const PAGE_SIZE = 500;
const MAX_ROWS_PER_SUBJECT = 200_000;
const MAX_PAGES_PER_SUBJECT = Math.ceil(MAX_ROWS_PER_SUBJECT / PAGE_SIZE) + 1;
const CONTRACT_CLIENT_CHUNK = 50;

export interface IxcSubject { id: string; name: string; category: SupportSubjectCategory; source_type: string | null }
export interface IxcConnectionSubjects { connection: Connection; subjects: IxcSubject[] }
export interface SupportAnalysisSubjectFilter { ixc_connection_id?: string | null; ixc_subject_id?: string | null }
export interface IxcOrderScan {
  orders: SafeIxcOrder[];
  queried_rows: number;
  deduplicated_rows: number;
  rows_by_filter: Record<string, number>;
}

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
        return { id, name, category: categorizeSubject(name), source_type: scalar(row['tipo']) };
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

  async listRelevantOrders(
    analysisId: string,
    connection: Connection,
    subject: IxcSubject,
    from: string,
    toExclusive: string,
  ): Promise<IxcOrderScan> {
    // O.S. tem mais de três marcos de data na própria linha. Consultamos cada
    // coluna temporal disponível para não perder registros cujo `ultima_atualizacao`
    // venha vazio ou não tenha acompanhado uma análise/agenda/execução.
    const dateFields = [
      'data_abertura', 'data_fechamento', 'ultima_atualizacao',
      'data_hora_encaminhado', 'data_hora_assumido', 'data_hora_analise',
      'data_inicio', 'data_hora_execucao', 'data_final', 'data_reagendar',
      'data_agenda', 'data_agenda_final', 'data_reservada', 'data_prev_final',
      'data_prazo_limite',
    ];
    const collected = new Map<string, SafeIxcOrder>();
    const rowsByFilter: Record<string, number> = {};
    let queriedRows = 0;

    for (const field of dateFields) {
      const filters = [
        { TB: `${ORDER_TABLE}.id_assunto`, OP: '=', P: subject.id },
        // O IXC representa intervalo de data num único filtro BE (P/P2).
        { TB: `${ORDER_TABLE}.${field}`, OP: 'BE', P: toIxcDateTime(from), P2: toIxcDateTimeBefore(toExclusive) },
      ];
      const rows = await this.listFilteredOrders(analysisId, connection, subject, field, field, filters, from, toExclusive);
      queriedRows += rows.length;
      rowsByFilter[field] = rows.length;
      this.mergeOrders(collected, rows, field);
    }

    // Captura as O.S. ainda não finalizadas, inclusive as abertas antes da
    // janela temporal. A API IXC documenta o operador NI (não contido).
    const nonFinalRows = await this.listFilteredOrders(
      analysisId, connection, subject, 'status_non_final', null, [
        { TB: `${ORDER_TABLE}.id_assunto`, OP: '=', P: subject.id },
        { TB: `${ORDER_TABLE}.status`, OP: 'NI', P: 'F' },
      ], null, null,
    );
    queriedRows += nonFinalRows.length;
    rowsByFilter['status_non_final'] = nonFinalRows.length;
    this.mergeOrders(collected, nonFinalRows, 'status_non_final');

    const orders = [...collected.values()];
    if (orders.length > MAX_ROWS_PER_SUBJECT) {
      throw new BadRequestException(`O assunto ${subject.id} na conexão ${connection.name} ultrapassou o limite seguro de ${MAX_ROWS_PER_SUBJECT} O.S.; o relatório não será concluído parcialmente.`);
    }
    return { orders, queried_rows: queriedRows, deduplicated_rows: queriedRows - orders.length, rows_by_filter: rowsByFilter };
  }

  /** Snapshot contratual dos clientes presentes no recorte de O.S. */
  async listCustomerContracts(
    analysisId: string,
    connection: Connection,
    customerIds: string[],
  ): Promise<{ contracts: SafeIxcContract[]; queried_rows: number }> {
    const invalidIds = customerIds.filter((id) => !/^[1-9]\d*$/.test(id));
    if (invalidIds.length) {
      throw new BadRequestException('A coleta de contratos foi interrompida porque uma O.S. não tem um id_cliente IXC válido.');
    }
    const ids = [...new Set(customerIds)];
    const contracts = new Map<string, SafeIxcContract>();
    let queriedRows = 0;
    for (let offset = 0; offset < ids.length; offset += CONTRACT_CLIENT_CHUNK) {
      const clientChunk = ids.slice(offset, offset + CONTRACT_CLIENT_CHUNK);
      const allowed = new Set(clientChunk);
      for (let page = 1; page <= MAX_PAGES_PER_SUBJECT; page += 1) {
        const rows = await this.readPage(connection, 'cliente_contrato', {
          page: String(page), rp: String(PAGE_SIZE), sortname: 'cliente_contrato.id', sortorder: 'asc',
          grid_param: [{ TB: 'cliente_contrato.id_cliente', OP: 'IN', P: clientChunk.join(',') }],
        });
        queriedRows += rows.length;
        for (const row of rows) {
          const id = scalar(row['id']);
          const clientId = scalar(row['id_cliente']);
          if (!id || !clientId || !allowed.has(clientId)) {
            throw new BadRequestException(`O IXC ignorou ou devolveu dados fora do filtro de cliente em cliente_contrato (${connection.name}).`);
          }
          contracts.set(id, {
            id,
            id_cliente: clientId,
            plan_name: scalar(row['contrato']),
            contract_status: scalar(row['status']),
            internet_status: scalar(row['status_internet']),
            activation_date: dateValue(row['data_ativacao']),
          });
        }
        await this.repository.update(analysisId, {
          stage: 'CONTRACT_SCAN',
          progress_detail: `${connection.name}: contratos dos clientes em O.S. de cancelamento · página ${page} · ${contracts.size} registros.`,
        });
        if (rows.length < PAGE_SIZE) break;
        if (page === MAX_PAGES_PER_SUBJECT) {
          throw new BadRequestException(`A consulta de cliente_contrato atingiu o limite de paginação em ${connection.name}.`);
        }
      }
    }
    return { contracts: [...contracts.values()], queried_rows: queriedRows };
  }

  private mergeOrders(target: Map<string, SafeIxcOrder>, rows: SafeIxcOrder[], source: string) {
    for (const row of rows) {
      const existing = target.get(row.id);
      target.set(row.id, existing
        ? { ...existing, collected_by: [...new Set([...existing.collected_by, source])] }
        : { ...row, collected_by: [source] });
    }
  }

  private async listFilteredOrders(
    analysisId: string,
    connection: Connection,
    subject: IxcSubject,
    label: string,
    dateField: string | null,
    filters: Array<{ TB: string; OP: string; P: string; P2?: string }>,
    from: string | null,
    toExclusive: string | null,
  ): Promise<SafeIxcOrder[]> {
    const out: SafeIxcOrder[] = [];
    for (let page = 1; page <= MAX_PAGES_PER_SUBJECT; page += 1) {
      const rows = await this.readPage(connection, ORDER_TABLE, {
        page: String(page), rp: String(PAGE_SIZE), sortname: `${ORDER_TABLE}.id`, sortorder: 'asc', grid_param: filters,
      });
      const projected = rows.map((row) => projectOrder(row, subject.source_type));
      for (const order of projected) {
        if (order.id_assunto !== subject.id) {
          throw new BadRequestException(`O IXC ignorou o filtro de assunto ${subject.id} em ${label}; a leitura foi interrompida.`);
        }
        if (label === 'status_non_final' && order.status.toUpperCase() === 'F') {
          throw new BadRequestException(`O IXC ignorou o filtro de status não finalizado no assunto ${subject.id}; a leitura foi interrompida.`);
        }
        if (dateField && from && toExclusive) {
          const date = normalizedDate(scalar((order as unknown as Record<string, unknown>)[dateField]));
          if (!date || date < from || date >= toExclusive) {
            throw new BadRequestException(`O IXC devolveu uma O.S. fora do filtro ${label} (${from} a ${toExclusive}) no assunto ${subject.id}; a leitura foi interrompida.`);
          }
        }
      }
      out.push(...projected);
      if (out.length > MAX_ROWS_PER_SUBJECT) {
        throw new BadRequestException(`O filtro ${label} do assunto ${subject.id} na conexão ${connection.name} ultrapassou o limite seguro de ${MAX_ROWS_PER_SUBJECT} linhas.`);
      }
      await this.repository.update(analysisId, {
        stage: 'ORDER_SCAN',
        progress_detail: `${connection.name}: assunto ${subject.id} · ${label} · página ${page} · ${out.length} O.S. lidas.`,
      });
      if (rows.length < PAGE_SIZE) return out;
    }
    throw new BadRequestException(`O filtro ${label} do assunto ${subject.id} na conexão ${connection.name} atingiu o limite seguro de paginação; o relatório não será concluído parcialmente.`);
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

function dateValue(value: unknown): string | null {
  const text = scalar(value);
  return !text || /^(?:null|0000-00-00(?:\s+00:00:00)?)$/i.test(text) ? null : text;
}

function projectOrder(row: Record<string, unknown>, subjectType: string | null): SafeIxcOrder {
  const id = scalar(row['id']);
  const customerId = scalar(row['id_cliente']);
  const subjectId = scalar(row['id_assunto']);
  if (!id || !subjectId) {
    throw new BadRequestException(`O IXC devolveu uma O.S. sem id ou id_assunto na tabela ${ORDER_TABLE}.`);
  }
  return {
    id,
    id_cliente: customerId,
    id_assunto: subjectId,
    status: scalar(row['status']) ?? '',
    tipo: scalar(row['tipo']),
    subject_type: subjectType,
    origem_os_aberta: scalar(row['origem_os_aberta']),
    id_contrato_kit: scalar(row['id_contrato_kit']),
    id_login: scalar(row['id_login']),
    id_estrutura: scalar(row['id_estrutura']),
    id_su_diagnostico: scalar(row['id_su_diagnostico']),
    id_diagnostico_especifico: scalar(row['id_diagnostico_especifico']),
    data_abertura: dateValue(row['data_abertura']),
    data_hora_encaminhado: dateValue(row['data_hora_encaminhado']),
    data_hora_assumido: dateValue(row['data_hora_assumido']),
    data_hora_analise: dateValue(row['data_hora_analise']),
    data_fechamento: dateValue(row['data_fechamento']),
    data_final: dateValue(row['data_final']),
    ultima_atualizacao: dateValue(row['ultima_atualizacao']),
    data_inicio: dateValue(row['data_inicio']),
    data_hora_execucao: dateValue(row['data_hora_execucao']),
    data_agenda: dateValue(row['data_agenda']),
    data_agenda_final: dateValue(row['data_agenda_final']),
    data_reservada: dateValue(row['data_reservada']),
    data_reagendar: dateValue(row['data_reagendar']),
    data_prev_final: dateValue(row['data_prev_final']),
    data_prazo_limite: dateValue(row['data_prazo_limite']),
    id_tecnico: scalar(row['id_tecnico']),
    setor: scalar(row['setor']),
    id_ticket: scalar(row['id_ticket']),
    mensagem: scalar(row['mensagem']) ?? '',
    mensagem_resposta: scalar(row['mensagem_resposta']) ?? '',
    collected_by: [],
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
