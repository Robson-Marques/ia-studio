import { BadRequestException, Injectable } from '@nestjs/common';
import { Connection, IspSupportAnalysisStatus } from '@prisma/client';
import { ConnectionsService } from '../../integration/connections/connections.service';
import { IspConnectionResolver } from '../isp-connection.resolver';
import { SupportAnalysisRepository } from './support-analysis.repository';
import { SafeIxcOrder } from './support-analysis.types';
import { sanitizeIxcSourceFields } from './support-analysis.sanitizer';
import { DEFAULT_LOOKBACK_DAYS } from './support-analysis.constants';

const SUBJECT_TABLE = 'su_oss_assunto';
const ORDER_TABLE = 'su_oss_chamado';
const PAGE_SIZE = 500;
const MAX_ROWS_PER_SUBJECT = 200_000;
const MAX_PAGES_PER_SUBJECT = Math.ceil(MAX_ROWS_PER_SUBJECT / PAGE_SIZE) + 1;

export interface IxcSubject { id: string; name: string; source_type: string | null; source_fields: Record<string, unknown> }
export interface IxcConnectionSubjects { connection: Connection; subjects: IxcSubject[] }
export interface SupportAnalysisSubjectFilter { ixc_connection_id?: string | null; ixc_subject_id?: string | null }
export interface IxcOrderScan {
  orders: SafeIxcOrder[];
  queried_rows: number;
  deduplicated_rows: number;
  discarded_nonfinal_status_rows: number;
}
export interface IxcCustomerHistoryScan {
  orders: SafeIxcOrder[];
  queried_rows: number;
  deduplicated_rows: number;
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
      const rows = await this.listAll(connection, SUBJECT_TABLE, { sortname: `${SUBJECT_TABLE}.id` }, analysisId);
      const discovered = rows.map((row) => {
        const id = scalar(row['id']);
        if (!id) throw new BadRequestException(`O IXC devolveu uma linha sem id na tabela ${SUBJECT_TABLE}; a varredura foi interrompida.`);
        const name = scalar(row['assunto']) ?? scalar(row['descricao']) ?? scalar(row['nome']) ?? `Assunto ${id}`;
        return { id, name, source_type: scalar(row['tipo']), source_fields: sanitizeIxcSourceFields(row) };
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

  /** Catálogo completo usado para nomear assuntos presentes no histórico complementar. */
  async listSubjectCatalog(connection: Connection, analysisId?: string): Promise<IxcSubject[]> {
    const rows = await this.listAll(connection, SUBJECT_TABLE, { sortname: `${SUBJECT_TABLE}.id` }, analysisId);
    return rows.map((row) => {
      const id = scalar(row['id']);
      if (!id) throw new BadRequestException(`O IXC devolveu uma linha sem id na tabela ${SUBJECT_TABLE}; o histórico não pode ser rotulado.`);
      const name = scalar(row['assunto']) ?? scalar(row['descricao']) ?? scalar(row['nome']) ?? `Assunto ${id}`;
      return { id, name, source_type: scalar(row['tipo']), source_fields: sanitizeIxcSourceFields(row) };
    });
  }

  /**
   * Busca O.S. de todos os assuntos dos clientes que têm O.S. principal no
   * relatório. A janela ampla reduz chamadas por cliente; cada vínculo é
   * posteriormente restringido à janela escolhida antes da abertura específica.
   */
  async listCustomerHistoryOrders(
    analysisId: string,
    connection: Connection,
    primaryOrders: SafeIxcOrder[],
    _extractionCutoffAt?: string,
    _lookbackDays?: number,
  ): Promise<IxcCustomerHistoryScan> {
    const primary = primaryOrders.flatMap((order) => {
      const opened = normalizedTimestamp(order.data_abertura);
      const closed = normalizedTimestamp(order.data_fechamento);
      return order.id_cliente && /^[1-9]\d*$/.test(order.id_cliente) && opened && closed && closed >= opened
        ? [{ clientId: order.id_cliente, opened, closed }]
        : [];
    });
    const clients = [...new Set(primary.map((item) => item.clientId))];
    const out = new Map<string, SafeIxcOrder>();
    let queriedRows = 0;
    const chunkSize = 25;
    for (let offset = 0; offset < clients.length; offset += chunkSize) {
      const clientChunk = clients.slice(offset, offset + chunkSize);
      const allowed = new Set(clientChunk);
      const chunkOrders = primary.filter((item) => allowed.has(item.clientId));
      const earliestStart = chunkOrders.map((item) => addDays(item.opened.slice(0, 10), -DEFAULT_LOOKBACK_DAYS)).sort()[0];
      const latestClose = chunkOrders.map((item) => item.closed.slice(0, 10)).sort().at(-1)!;
      const from = earliestStart;
      const toExclusive = addDays(latestClose, 1);
      let clientRows = 0;
      for (let page = 1; page <= MAX_PAGES_PER_SUBJECT; page += 1) {
        await this.assertRunning(analysisId);
        const rows = await this.readPage(connection, ORDER_TABLE, {
          page: String(page), rp: String(PAGE_SIZE), sortname: `${ORDER_TABLE}.id`, sortorder: 'asc',
          grid_param: [
            { TB: `${ORDER_TABLE}.id_cliente`, OP: 'IN', P: clientChunk.join(',') },
            { TB: `${ORDER_TABLE}.data_abertura`, OP: 'BE', P: toIxcDateTime(from), P2: toIxcDateTimeBefore(toExclusive) },
          ],
        });
        queriedRows += rows.length;
        clientRows += rows.length;
        const projected = rows.map((row) => projectOrder(row, null));
        for (const order of projected) {
          if (!order.id_cliente || !allowed.has(order.id_cliente)) {
            throw new BadRequestException(`O IXC ignorou o filtro id_cliente no histórico complementar (${connection.name}); a leitura foi interrompida.`);
          }
          const opened = normalizedDate(order.data_abertura);
          if (!opened || opened < from || opened >= toExclusive) {
            throw new BadRequestException(`O IXC devolveu uma O.S. fora da janela de abertura do histórico complementar (${connection.name}).`);
          }
          out.set(order.id, order);
        }
        await this.repository.update(analysisId, {
          stage: 'CUSTOMER_HISTORY_SCAN',
          progress_current: Math.min(offset + chunkSize, clients.length),
          progress_total: clients.length,
          progress_detail: `${connection.name}: histórico de todos os assuntos · clientes ${Math.min(offset + chunkSize, clients.length)}/${clients.length} · ${out.size} O.S. históricas lidas.`,
        });
        if (rows.length < PAGE_SIZE) break;
        if (page === MAX_PAGES_PER_SUBJECT) {
          throw new BadRequestException(`O histórico por cliente atingiu o limite seguro de paginação em ${connection.name}.`);
        }
      }
      if (clientRows > MAX_ROWS_PER_SUBJECT) {
        throw new BadRequestException(`O histórico de clientes excedeu o limite seguro de ${MAX_ROWS_PER_SUBJECT} O.S. em ${connection.name}.`);
      }
    }
    return { orders: [...out.values()], queried_rows: queriedRows, deduplicated_rows: queriedRows - out.size };
  }

  async listRelevantOrders(
    analysisId: string,
    connection: Connection,
    subject: IxcSubject,
    from: string,
    toExclusive: string,
  ): Promise<IxcOrderScan> {
    const collected = new Map<string, SafeIxcOrder>();
    let queriedRows = 0;
    let discardedNonfinalStatusRows = 0;
    const seenPageIds = new Set<string>();
    for (let page = 1; page <= MAX_PAGES_PER_SUBJECT; page += 1) {
      await this.assertRunning(analysisId);
      const rows = await this.readPage(connection, ORDER_TABLE, {
        page: String(page), rp: String(PAGE_SIZE), sortname: `${ORDER_TABLE}.id`, sortorder: 'asc',
        grid_param: [
          { TB: `${ORDER_TABLE}.id_assunto`, OP: '=', P: subject.id },
          { TB: `${ORDER_TABLE}.data_fechamento`, OP: 'BE', P: toIxcDateTime(from), P2: toIxcDateTimeBefore(toExclusive) },
          { TB: `${ORDER_TABLE}.status`, OP: '=', P: 'F' },
        ],
      });
      queriedRows += rows.length;
      let newPageIds = 0;
      for (const row of rows) {
        const order = projectOrder(row, subject.source_type);
        if (!seenPageIds.has(order.id)) {
          seenPageIds.add(order.id);
          newPageIds += 1;
        }
        if (order.id_assunto !== subject.id) {
          throw new BadRequestException(`O IXC ignorou o filtro de assunto ${subject.id} (${connection.name}); a leitura foi interrompida.`);
        }
        const closed = normalizedDate(order.data_fechamento);
        if (!closed || closed < from || closed >= toExclusive) {
          throw new BadRequestException(`O IXC devolveu uma O.S. fora do intervalo de fechamento solicitado (${from} a ${toExclusive}).`);
        }
        if (order.status.trim().toUpperCase() !== 'F') {
          discardedNonfinalStatusRows += 1;
          continue;
        }
        this.mergeOrders(collected, [order], 'data_fechamento');
      }
      if (rows.length === PAGE_SIZE && newPageIds === 0) {
        throw new BadRequestException(`A paginação do assunto ${subject.id} repetiu IDs em ${connection.name}; a coleta não será marcada como completa.`);
      }
      await this.repository.update(analysisId, {
        stage: 'ORDER_SCAN',
        progress_detail: `${connection.name}: assunto ${subject.id} · fechamento no período · página ${page} · ${collected.size} O.S. finalizadas únicas.`,
      });
      if (rows.length < PAGE_SIZE) break;
      if (page === MAX_PAGES_PER_SUBJECT) {
        throw new BadRequestException(`A consulta de fechamento do assunto ${subject.id} atingiu o limite seguro de paginação.`);
      }
    }

    const orders = [...collected.values()];
    if (orders.length > MAX_ROWS_PER_SUBJECT) {
      throw new BadRequestException(`O assunto ${subject.id} na conexão ${connection.name} ultrapassou o limite seguro de ${MAX_ROWS_PER_SUBJECT} O.S.; o relatório não será concluído parcialmente.`);
    }
    return {
      orders,
      queried_rows: queriedRows,
      deduplicated_rows: queriedRows - orders.length - discardedNonfinalStatusRows,
      discarded_nonfinal_status_rows: discardedNonfinalStatusRows,
    };
  }

  /** Keeps the structure account's closed O.S. for the selected period in its own section. */
  async listStructureOrders(
    analysisId: string,
    connection: Connection,
    from: string,
    toExclusive: string,
  ): Promise<IxcCustomerHistoryScan> {
    const collected = new Map<string, SafeIxcOrder>();
    let queriedRows = 0;
    const append = (rows: SafeIxcOrder[], source: string) => {
      for (const row of rows) {
        const existing = collected.get(row.id);
        collected.set(row.id, existing
          ? { ...existing, collected_by: [...new Set([...existing.collected_by, source])] }
          : { ...row, collected_by: [source] });
      }
    };

    const closedRows = await this.readStructureOrders(analysisId, connection, 'data_fechamento', [
      { TB: `${ORDER_TABLE}.id_cliente`, OP: '=', P: '2' },
      { TB: `${ORDER_TABLE}.data_fechamento`, OP: 'BE', P: toIxcDateTime(from), P2: toIxcDateTimeBefore(toExclusive) },
      { TB: `${ORDER_TABLE}.status`, OP: '=', P: 'F' },
    ], 'data_fechamento', from, toExclusive);
    queriedRows += closedRows.length;
    append(closedRows, 'data_fechamento');
    if (collected.size > MAX_ROWS_PER_SUBJECT) {
      throw new BadRequestException(`A coleta de estrutura em ${connection.name} ultrapassou o limite seguro de ${MAX_ROWS_PER_SUBJECT} O.S.`);
    }
    return { orders: [...collected.values()], queried_rows: queriedRows, deduplicated_rows: queriedRows - collected.size };
  }

  /** Collects all catalogued cancellation/material-return O.S. for eligible customers. */
  async listRelatedCancellationOrders(
    analysisId: string,
    connection: Connection,
    primaryOrders: SafeIxcOrder[],
    subjectIds: string[],
    progressScope: { source_index: number; source_count: number },
  ): Promise<IxcCustomerHistoryScan> {
    const customerIds = [...new Set(primaryOrders.map((order) => order.id_cliente)
      .filter((id): id is string => !!id && /^[1-9]\d*$/.test(id)))];
    const relatedSubjectIds = [...new Set(subjectIds)];
    if (!customerIds.length || !relatedSubjectIds.length) {
      return { orders: [], queried_rows: 0, deduplicated_rows: 0 };
    }

    const collected = new Map<string, SafeIxcOrder>();
    let queriedRows = 0;
    let completedBatches = 0;
    const batchCount = Math.ceil(customerIds.length / 25) * Math.ceil(relatedSubjectIds.length / 10);
    for (let clientOffset = 0; clientOffset < customerIds.length; clientOffset += 25) {
      const clientChunk = customerIds.slice(clientOffset, clientOffset + 25);
      for (let subjectOffset = 0; subjectOffset < relatedSubjectIds.length; subjectOffset += 10) {
        const subjectChunk = relatedSubjectIds.slice(subjectOffset, subjectOffset + 10);
        for (let page = 1; page <= MAX_PAGES_PER_SUBJECT; page += 1) {
          await this.assertRunning(analysisId);
          const rows = await this.readPage(connection, ORDER_TABLE, {
            page: String(page), rp: String(PAGE_SIZE), sortname: `${ORDER_TABLE}.id`, sortorder: 'asc',
            grid_param: [
              { TB: `${ORDER_TABLE}.id_cliente`, OP: 'IN', P: clientChunk.join(',') },
              { TB: `${ORDER_TABLE}.id_assunto`, OP: 'IN', P: subjectChunk.join(',') },
            ],
          });
          queriedRows += rows.length;
          let newRows = 0;
          for (const row of rows) {
            const order = projectOrder(row, null);
            if (!clientChunk.includes(order.id_cliente ?? '') || !subjectChunk.includes(order.id_assunto ?? '')) {
              throw new BadRequestException(`O IXC ignorou o filtro de cliente/assunto na busca complementar de cancelamentos e retiradas (${connection.name}).`);
            }
            if (!collected.has(order.id)) newRows += 1;
            collected.set(order.id, order);
          }
          if (rows.length === PAGE_SIZE && newRows === 0) {
            throw new BadRequestException(`A paginação complementar de cancelamentos e retiradas repetiu IDs em ${connection.name}.`);
          }
          const pageFraction = rows.length < PAGE_SIZE ? 1 : page / (page + 2);
          const sourceFraction = (completedBatches + pageFraction) / batchCount;
          const overallFraction = (progressScope.source_index + sourceFraction) / progressScope.source_count;
          await this.repository.update(analysisId, {
            stage: 'RELATED_ORDER_SCAN',
            progress_current: Math.floor(overallFraction * 1_000),
            progress_total: progressScope.source_count * 1_000,
            progress_detail: `${connection.name}: O.S. relacionadas de cancelamento/retirada · página ${page} · ${collected.size} registros únicos.`,
          });
          if (rows.length < PAGE_SIZE) {
            completedBatches += 1;
            break;
          }
          if (page === MAX_PAGES_PER_SUBJECT) {
            throw new BadRequestException(`A busca de O.S. relacionadas atingiu o limite seguro de paginação em ${connection.name}.`);
          }
        }
      }
    }
    return { orders: [...collected.values()], queried_rows: queriedRows, deduplicated_rows: queriedRows - collected.size };
  }

  private async readStructureOrders(
    analysisId: string,
    connection: Connection,
    label: string,
    filters: Array<{ TB: string; OP: string; P: string; P2?: string }>,
    dateField: string | null,
    from: string | null,
    toExclusive: string | null,
  ): Promise<SafeIxcOrder[]> {
    const out: SafeIxcOrder[] = [];
    for (let page = 1; page <= MAX_PAGES_PER_SUBJECT; page += 1) {
      await this.assertRunning(analysisId);
      const rows = await this.readPage(connection, ORDER_TABLE, {
        page: String(page), rp: String(PAGE_SIZE), sortname: `${ORDER_TABLE}.id`, sortorder: 'asc', grid_param: filters,
      });
      const projected = rows.map((row) => projectOrder(row, null));
      for (const order of projected) {
        if (order.id_cliente !== '2') {
          throw new BadRequestException(`O IXC ignorou o filtro do cadastro de estrutura ID 2 em ${label}; a leitura foi interrompida.`);
        }
        if (label === 'data_fechamento' && order.status.trim().toUpperCase() !== 'F') {
          throw new BadRequestException(`O IXC devolveu uma O.S. não finalizada na consulta de fechamento do cadastro de estrutura ID 2; a leitura foi interrompida.`);
        }
        if (dateField && from && toExclusive) {
          const date = normalizedDate(scalar((order as unknown as Record<string, unknown>)[dateField]));
          if (!date || date < from || date >= toExclusive) {
            throw new BadRequestException(`O IXC devolveu uma O.S. de estrutura fora do filtro ${label}; a leitura foi interrompida.`);
          }
        }
      }
      out.push(...projected);
      if (out.length > MAX_ROWS_PER_SUBJECT) {
        throw new BadRequestException(`O filtro ${label} do cadastro de estrutura ID 2 ultrapassou o limite seguro de ${MAX_ROWS_PER_SUBJECT} linhas.`);
      }
      await this.repository.update(analysisId, {
        stage: 'STRUCTURE_SCAN',
        progress_detail: `${connection.name}: coleta complementar do cadastro de estrutura ID 2 · ${label} · página ${page} · ${out.length} O.S. lidas.`,
      });
      if (rows.length < PAGE_SIZE) return out;
    }
    throw new BadRequestException(`A coleta do cadastro de estrutura ID 2 em ${connection.name} atingiu o limite seguro de paginação.`);
  }

  private mergeOrders(target: Map<string, SafeIxcOrder>, rows: SafeIxcOrder[], source: string) {
    for (const row of rows) {
      const existing = target.get(row.id);
      target.set(row.id, existing
        ? { ...existing, collected_by: [...new Set([...existing.collected_by, source])] }
        : { ...row, collected_by: [source] });
    }
  }

  private async listAll(connection: Connection, table: string, base: Record<string, unknown>, analysisId?: string) {
    const out: Record<string, unknown>[] = [];
    for (let page = 1; page <= MAX_PAGES_PER_SUBJECT; page += 1) {
      await this.assertRunning(analysisId);
      const rows = await this.readPage(connection, table, {
        ...base, page: String(page), rp: String(PAGE_SIZE), sortname: `${table}.id`, sortorder: 'asc',
      });
      await this.assertRunning(analysisId);
      out.push(...rows);
      if (rows.length < PAGE_SIZE) return out;
    }
    throw new BadRequestException(`A tabela ${table} excedeu o limite de paginação. O relatório não foi iniciado para evitar omissão de dados.`);
  }

  private async assertRunning(analysisId?: string) {
    if (!analysisId) return;
    const status = await this.repository.findStatus(analysisId);
    if (status !== IspSupportAnalysisStatus.RUNNING) throw new Error('A análise foi cancelada pelo usuário.');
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
  if (!id) {
    throw new BadRequestException(`O IXC devolveu uma O.S. sem id na tabela ${ORDER_TABLE}; a leitura não pode deduplicar esse registro.`);
  }
  return {
    id,
    source_fields: sanitizeIxcSourceFields(row),
    id_cliente: customerId,
    id_assunto: subjectId,
    status: scalar(row['status']) ?? '',
    status_conexao: scalar(row['status_conexao']),
    status_assinatura: scalar(row['status_assinatura']),
    status_sla: scalar(row['status_sla']),
    status_pesquisa_satisfacao: scalar(row['status_pesquisa_satisfacao']),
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
    id_atendente: scalar(row['id_atendente']),
    setor: scalar(row['setor']),
    id_ticket: scalar(row['id_ticket']),
    solucao: scalar(row['solucao']),
    justificativa_sla_atrasado: scalar(row['justificativa_sla_atrasado']),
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

function normalizedTimestamp(value: string | null): string | null {
  if (!value) return null;
  const iso = value.match(/^(\d{4}-\d{2}-\d{2})(?:[ T](\d{2}:\d{2}:\d{2}))?/);
  if (iso) return `${iso[1]}T${iso[2] ?? '00:00:00'}`;
  const br = value.match(/^(\d{2})\/(\d{2})\/(\d{4})(?:\s+(\d{2}:\d{2}:\d{2}))?/);
  return br ? `${br[3]}-${br[2]}-${br[1]}T${br[4] ?? '00:00:00'}` : null;
}

function addDays(value: string, days: number): string {
  const date = new Date(`${value}T00:00:00Z`);
  return new Date(date.getTime() + days * 86_400_000).toISOString().slice(0, 10);
}

function dateInSaoPaulo(date: Date): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(date);
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${values['year']}-${values['month']}-${values['day']}`;
}

function toIxcDateTime(isoDate: string): string {
  return `${isoDate} 00:00:00`;
}

function toIxcDateTimeBefore(isoDate: string): string {
  const [year, month, day] = isoDate.split('-').map(Number);
  const previousDay = new Date(Date.UTC(year, month - 1, day) - 86_400_000).toISOString().slice(0, 10);
  return `${previousDay} 23:59:59`;
}
