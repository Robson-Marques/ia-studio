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
const FINANCE_CLIENT_CHUNK = 20;
const FINANCE_TABLE = 'fn_areceber';

export interface IxcSubject { id: string; name: string; category: SupportSubjectCategory; source_type: string | null }
export interface IxcConnectionSubjects { connection: Connection; subjects: IxcSubject[] }
export interface SupportAnalysisSubjectFilter { ixc_connection_id?: string | null; ixc_subject_id?: string | null }
export interface IxcOrderScan {
  orders: SafeIxcOrder[];
  queried_rows: number;
  deduplicated_rows: number;
  rows_by_filter: Record<string, number>;
}
export interface IxcFinancialRecord {
  id: string;
  id_cliente: string;
  due_date: string | null;
  payment_date: string | null;
  amount: string | null;
  open_amount: string | null;
  status: string | null;
  released: boolean;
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

  /** Catálogo completo usado para nomear assuntos presentes no histórico complementar. */
  async listSubjectCatalog(connection: Connection): Promise<IxcSubject[]> {
    const rows = await this.listAll(connection, SUBJECT_TABLE, { sortname: `${SUBJECT_TABLE}.id` });
    return rows.map((row) => {
      const id = scalar(row['id']);
      if (!id) throw new BadRequestException(`O IXC devolveu uma linha sem id na tabela ${SUBJECT_TABLE}; o histórico não pode ser rotulado.`);
      const name = scalar(row['assunto']) ?? scalar(row['descricao']) ?? scalar(row['nome']) ?? `Assunto ${id}`;
      return { id, name, category: categorizeSubject(name), source_type: scalar(row['tipo']) };
    });
  }

  /**
   * Busca O.S. de todos os assuntos dos clientes que têm O.S. principal no
   * relatório. A janela ampla reduz chamadas por cliente; cada vínculo é
   * posteriormente restringido aos 60 dias anteriores à abertura específica.
   */
  async listCustomerHistoryOrders(
    analysisId: string,
    connection: Connection,
    primaryOrders: SafeIxcOrder[],
  ): Promise<IxcCustomerHistoryScan> {
    const primary = primaryOrders.flatMap((order) => {
      const opened = normalizedTimestamp(order.data_abertura);
      return order.id_cliente && /^[1-9]\d*$/.test(order.id_cliente) && opened
        ? [{ clientId: order.id_cliente, opened, orderId: order.id }]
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
      const sortedOpenings = chunkOrders.map((item) => item.opened).sort();
      const earliestOpening = sortedOpenings[0];
      const latestOpening = sortedOpenings[sortedOpenings.length - 1];
      const from = addDays(earliestOpening.slice(0, 10), -60);
      const toExclusive = addDays(latestOpening.slice(0, 10), 1);
      let clientRows = 0;
      for (let page = 1; page <= MAX_PAGES_PER_SUBJECT; page += 1) {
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

  /**
   * Histórico financeiro somente dos clientes com O.S. de cancelamento no
   * recorte. Retorna valores mínimos; nunca projeta documento, linha digitável,
   * dados bancários ou observações do título.
   */
  async listCustomerFinancialRecords(
    analysisId: string,
    connection: Connection,
    customerIds: string[],
    from: string,
    toExclusive: string,
  ): Promise<{ records: IxcFinancialRecord[]; queried_rows: number; deduplicated_rows: number }> {
    const invalidIds = customerIds.filter((id) => !/^[1-9]\d*$/.test(id));
    if (invalidIds.length) throw new BadRequestException('A coleta financeira foi interrompida: há id_cliente inválido.');
    const ids = [...new Set(customerIds)];
    const records = new Map<string, IxcFinancialRecord>();
    let queriedRows = 0;
    const merge = (rows: Record<string, unknown>[], allowed: Set<string>, dateField: string | null) => {
      for (const row of rows) {
        const id = scalar(row['id']);
        const clientId = scalar(row['id_cliente']);
        const status = scalar(row['status']);
        if (!id || !clientId || !allowed.has(clientId)) {
          throw new BadRequestException(`O IXC ignorou ou devolveu dados fora do filtro em ${FINANCE_TABLE} (${connection.name}).`);
        }
        if (dateField) {
          const date = normalizedDate(scalar(row[dateField]));
          if (!date || date < from || date >= toExclusive) {
            throw new BadRequestException(`O IXC devolveu um título fora do filtro ${dateField} em ${FINANCE_TABLE} (${connection.name}).`);
          }
        } else if (String(row['liberado'] ?? '').toUpperCase() !== 'S' || ['C', 'R'].includes((status ?? '').toUpperCase())) {
          throw new BadRequestException(`O IXC ignorou o filtro de títulos em aberto em ${FINANCE_TABLE} (${connection.name}).`);
        }
        records.set(id, {
          id, id_cliente: clientId,
          due_date: dateValue(row['data_vencimento']),
          payment_date: dateValue(row['pagamento_data']),
          amount: scalar(row['valor']),
          open_amount: scalar(row['valor_aberto']),
          status, released: String(row['liberado'] ?? '').toUpperCase() === 'S',
        });
      }
    };

    for (let offset = 0; offset < ids.length; offset += FINANCE_CLIENT_CHUNK) {
      const clientChunk = ids.slice(offset, offset + FINANCE_CLIENT_CHUNK);
      const allowed = new Set(clientChunk);
      const clientFilter = { TB: `${FINANCE_TABLE}.id_cliente`, OP: 'IN', P: clientChunk.join(',') };
      for (const field of ['data_vencimento', 'pagamento_data']) {
        for (let page = 1; page <= MAX_PAGES_PER_SUBJECT; page += 1) {
          const rows = await this.readPage(connection, FINANCE_TABLE, {
            page: String(page), rp: String(PAGE_SIZE), sortname: `${FINANCE_TABLE}.id`, sortorder: 'asc',
            grid_param: [clientFilter, { TB: `${FINANCE_TABLE}.${field}`, OP: 'BE', P: toIxcDateTime(from), P2: toIxcDateTimeBefore(toExclusive) }],
          });
          queriedRows += rows.length;
          merge(rows, allowed, field);
          if (rows.length < PAGE_SIZE) break;
          if (page === MAX_PAGES_PER_SUBJECT) throw new BadRequestException(`A consulta de ${FINANCE_TABLE}.${field} atingiu o limite de paginação.`);
        }
      }
      for (let page = 1; page <= MAX_PAGES_PER_SUBJECT; page += 1) {
        const rows = await this.readPage(connection, FINANCE_TABLE, {
          page: String(page), rp: String(PAGE_SIZE), sortname: `${FINANCE_TABLE}.id`, sortorder: 'asc',
          grid_param: [clientFilter,
            { TB: `${FINANCE_TABLE}.liberado`, OP: '=', P: 'S' },
            { TB: `${FINANCE_TABLE}.status`, OP: '!=', P: 'C' },
            { TB: `${FINANCE_TABLE}.status`, OP: '!=', P: 'R' }],
        });
        queriedRows += rows.length;
        merge(rows, allowed, null);
        await this.repository.update(analysisId, {
          stage: 'FINANCE_SCAN', progress_detail: `${connection.name}: consulta financeira dos clientes com O.S. de cancelamento · página ${page} · ${records.size} títulos.`,
        });
        if (rows.length < PAGE_SIZE) break;
        if (page === MAX_PAGES_PER_SUBJECT) throw new BadRequestException(`A consulta de ${FINANCE_TABLE} atingiu o limite de paginação.`);
      }
    }
    return { records: [...records.values()], queried_rows: queriedRows, deduplicated_rows: queriedRows - records.size };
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
