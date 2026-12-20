import { Injectable } from '@nestjs/common';
import { Connection } from '@prisma/client';
import { ConnectionsService } from '../../integration/connections/connections.service';
import { sanitizeIxcSourceFields } from './support-analysis.sanitizer';
import { SupportAnalysisFinancialQuery, SupportAnalysisFinancialRecord } from './support-analysis.types';
import { OPEN_RECEIVABLE_FILTERS } from './support-analysis.financial';

const PAGE_SIZE = 500;
const MAX_ROWS_PER_CUSTOMER = 200_000;
const MAX_PAGES = Math.ceil(MAX_ROWS_PER_CUSTOMER / PAGE_SIZE);
const CONTRACT_TABLE = 'cliente_contrato';
const RECEIVABLE_TABLE = 'fn_areceber';
export interface FinancialReaderPageProgress {
  table: string;
  page: number;
  page_fraction: number;
  rows_read: number;
  unique_records: number;
}

export type FinancialReaderProgress = (progress: FinancialReaderPageProgress) => Promise<void>;

const CONTRACT_FIELDS = [
  'id', 'id_cliente', 'id_contrato_principal', 'id_filial', 'id_tipo_contrato', 'id_vd_contrato',
  'id_motivo_inclusao', 'id_responsavel', 'id_indexador_reajuste', 'contrato', 'descricao_aux_plano_venda', 'tipo', 'status', 'status_internet',
  'motivo_inclusao',
  'status_velocidade', 'status_recorrencia', 'contrato_recorrencia', 'ids_contratos_recorrencia',
  'data', 'data_cadastro_sistema', 'data_assinatura', 'data_ativacao', 'dt_ult_ativacao',
  'ultima_atualizacao', 'data_expiracao', 'data_renovacao', 'data_retomada_contrato',
  'renovacao_automatica', 'tempo_permanencia', 'fidelidade', 'desconto_fidelidade',
  'id_cond_pag_ativ', 'tipo_condicao_pag', 'ativacao_numero_parcelas', 'ativacao_valor_parcela', 'ativacao_vencimentos',
  'id_produto_ativ', 'taxa_instalacao', 'taxa_improdutiva',
  'id_carteira_cobranca', 'tipo_cobranca', 'dia_fixo_vencimento', 'venc_personalizado',
  'isentar_contrato', 'agrupar_financeiro_contrato', 'alerta_contrato',
  'aplicar_desconto_tempo_bloqueio', 'obs_contrato',
  'data_cancelamento', 'id_responsavel_cancelamento', 'motivo_cancelamento',
  'motivo_adicional', 'concorrente_mot_adicional', 'obs_cancelamento', 'origem_cancelamento',
  'data_desistencia', 'dt_ult_desiste', 'id_responsavel_desistencia', 'motivo_desistencia', 'obs_desistencia',
  'data_acesso_desativado', 'contrato_suspenso', 'data_inicial_suspensao', 'data_final_suspensao',
  'liberacao_suspensao_parcial', 'restricao_auto_libera_susp_parcial', 'utilizando_auto_libera_susp_parc',
  'nao_susp_parc_ate', 'nao_bloquear_ate', 'nao_avisar_ate', 'bloqueio_automatico',
  'dt_ult_bloq_auto', 'dt_ult_bloq_manual', 'dt_ult_desbloq_auto', 'dt_ult_desbloq_manual',
  'liberacao_bloqueio_manual', 'desbloqueio_confianca', 'desbloqueio_confianca_ativo',
  'dt_ult_des_bloq_conf', 'dt_ult_liberacao_susp_parc', 'restricao_auto_desbloqueio',
  'motivo_restri_auto_libera_parc', 'motivo_restricao_auto_desbloq',
  'pago_ate_data', 'situacao_financeira_contrato', 'num_parcelas_atraso', 'dt_ult_finan_atraso',
  'data_negativacao', 'dt_utl_negativacao', 'id_motivo_negativacao', 'id_responsavel_negativacao', 'motivo_negativacao',
  'obs_negativacao', 'protocolo_negativacao',
];

const RECEIVABLE_FIELDS = [
  'id', 'id_cliente', 'id_contrato', 'id_contrato_principal', 'id_contrato_avulso',
  'id_conta', 'id_conta_class_finan', 'id_conta_class_finan_a', 'filial_id', 'id_saida',
  'previsao', 'liberado', 'id_carteira_cobranca', 'id_cobranca', 'documento', 'duplicata',
  'nn_boleto', 'nparcela', 'data_inicial', 'data_final', 'data_emissao',
  'data_vencimento', 'data_cancelamento', 'valor', 'valor_aberto', 'valor_recebido', 'pagamento_valor',
  'pagamento_data', 'credito_data', 'baixa_data', 'baixa_id_operador', 'cancelamento_id_operador',
  'valor_juros', 'valor_multas', 'desconto_condicional_valor',
  'valor_cancelado', 'parcela_proporcional', 'status', 'status_cobranca', 'tipo_cobranca',
  'tipo_recebimento', 'forma_recebimento', 'recebido_via_pix', 'recebido_por_recorrencia', 'estornado',
  'tipo_renegociacao', 'id_renegociacao', 'id_renegociacao_novo', 'titulo_renegociado',
  'id_mot_cancelamento', 'motivo_alteracao', 'obs', 'valor_class_finan', 'id_nf_gerada',
];
const PERSONAL_TEXT_FIELDS = new Set([
  'obs', 'motivo_inclusao', 'motivo_cancelamento', 'motivo_adicional', 'concorrente_mot_adicional',
  'obs_cancelamento', 'obs_contrato', 'motivo_desistencia', 'obs_desistencia', 'motivo_negativacao',
  'obs_negativacao', 'motivo_alteracao',
]);

@Injectable()
export class SupportAnalysisFinancialReader {
  constructor(private readonly connections: ConnectionsService) {}

  async collectCustomer(connection: Connection, customerId: string, onProgress?: FinancialReaderProgress) {
    // These are independent read-only IXC tables; request them concurrently so
    // a slow table does not double the wait for every customer in the report.
    // Keep each fallback local so one denied/failed table does not hide the other.
    const [contracts, titles] = await Promise.all([
      this.listCustomerTable(connection, CONTRACT_TABLE, customerId, CONTRACT_FIELDS, onProgress)
        .catch(() => failedQuery(`A consulta de ${CONTRACT_TABLE} para o cliente ${customerId} foi interrompida.`)),
      this.listCustomerTable(connection, RECEIVABLE_TABLE, customerId, RECEIVABLE_FIELDS, onProgress)
        .catch(() => failedQuery(`A consulta de ${RECEIVABLE_TABLE} para o cliente ${customerId} foi interrompida.`)),
    ]);
    return { contracts, titles };
  }

  private async listCustomerTable(
    connection: Connection,
    table: string,
    customerId: string,
    fields: string[],
    onProgress?: FinancialReaderProgress,
  ): Promise<SupportAnalysisFinancialQuery> {
    const records = new Map<string, SupportAnalysisFinancialRecord>();
    let queriedRows = 0;
    let limitation: string | null = null;
    let reachedEnd = false;

    for (let page = 1; page <= MAX_PAGES; page += 1) {
      let rows: Record<string, unknown>[];
      try {
        rows = await this.readPage(connection, table, customerId, page);
      } catch {
        limitation = `A consulta de ${table} para o cliente ${customerId} foi interrompida; confira a permissão e o acesso IXC dessa tabela.`;
        break;
      }
      queriedRows += rows.length;
      let integrityFailed = false;
      let newRecords = 0;
      for (const row of rows) {
        const rowCustomerId = scalar(row['id_cliente']);
        if (rowCustomerId !== customerId) {
          limitation = `A consulta de ${table} foi interrompida porque o IXC devolveu uma linha fora do ID de cliente solicitado.`;
          integrityFailed = true;
          break;
        }
        const id = scalar(row['id']);
        if (!id) {
          limitation = `A consulta de ${table} retornou um registro sem ID; ele não pode ser deduplicado com segurança.`;
          integrityFailed = true;
          break;
        }
        if (!records.has(id)) newRecords += 1;
        records.set(id, projectFinancialRecord(row, id, customerId, fields));
      }
      if (integrityFailed) break;
      const pageIsFinal = rows.length < PAGE_SIZE;
      await onProgress?.({
        table,
        page,
        // IXC does not return a page count. This asymptotic estimate advances
        // with each full page and completes exactly when a short page arrives.
        page_fraction: pageIsFinal ? 1 : page / (page + 2),
        rows_read: queriedRows,
        unique_records: records.size,
      });
      if (rows.length > 0 && newRecords === 0) {
        limitation = `A paginação de ${table} não avançou: uma página repetiu apenas IDs já consultados para o cliente ${customerId}.`;
        break;
      }
      if (pageIsFinal) {
        reachedEnd = true;
        break;
      }
      if (page === MAX_PAGES) limitation = `A consulta de ${table} atingiu o limite seguro de ${MAX_ROWS_PER_CUSTOMER} registros por cliente.`;
    }

    const status: SupportAnalysisFinancialQuery['status'] = reachedEnd
      ? 'complete' : records.size > 0 ? 'partial' : 'failed';
    return {
      status,
      queried_rows: queriedRows,
      unique_records: records.size,
      deduplicated_rows: Math.max(0, queriedRows - records.size),
      records: [...records.values()],
      limitation,
    };
  }

  private async readPage(connection: Connection, table: string, customerId: string, page: number): Promise<Record<string, unknown>[]> {
    const gridFilters = [
      { TB: `${table}.id_cliente`, OP: '=', P: customerId },
      // Match the canonical IXC definition used by financeiro.boleto_aberto:
      // released titles, excluding canceled and received/settled rows.
      ...(table === RECEIVABLE_TABLE ? OPEN_RECEIVABLE_FILTERS.map((filter) => ({
        TB: `${table}.${filter.field}`, OP: filter.operator, P: filter.value,
      })) : []),
    ];
    const result = await this.connections.execute(connection.id, 'ixc.listar', {
      tabela: table,
      qtype: `${table}.id`,
      query: '0',
      oper: '>',
      page: String(page),
      rp: String(PAGE_SIZE),
      sortname: `${table}.id`,
      sortorder: 'asc',
      grid_param: gridFilters,
    });
    if (Array.isArray(result)) {
      if (!result.every(isRecord)) throw new Error('IXC list contains an invalid row.');
      return result;
    }
    if (!isRecord(result)) throw new Error('Invalid IXC list response.');
    const data = result['data'];
    if (Array.isArray(data)) {
      if (!data.every(isRecord)) throw new Error('IXC list contains an invalid row.');
      return data;
    }
    if (isRecord(data)) {
      const rows = Object.values(data);
      if (!rows.every(isRecord)) throw new Error('IXC list contains an invalid row.');
      return rows;
    }
    throw new Error('IXC list response does not contain records.');
  }
}

function failedQuery(limitation: string): SupportAnalysisFinancialQuery {
  return {
    status: 'failed', queried_rows: 0, unique_records: 0, deduplicated_rows: 0,
    records: [], limitation,
  };
}

function projectFinancialRecord(
  row: Record<string, unknown>,
  id: string,
  customerId: string,
  fields: string[],
): SupportAnalysisFinancialRecord {
  const sourceFields: Record<string, unknown> = {};
  const fieldAvailability: Record<string, 'present' | 'empty' | 'not_returned'> = {};
  for (const key of fields) {
    if (!Object.prototype.hasOwnProperty.call(row, key)) {
      fieldAvailability[key] = 'not_returned';
      continue;
    }
    const value = row[key];
    fieldAvailability[key] = value === null || value === '' ? 'empty' : 'present';
    sourceFields[key] = typeof value === 'string' && PERSONAL_TEXT_FIELDS.has(key) ? redactPersonalText(value) : value;
  }
  return {
    id,
    id_cliente: customerId,
    source_fields: sanitizeIxcSourceFields(sourceFields),
    field_availability: fieldAvailability,
  };
}

function scalar(value: unknown): string | null {
  if (typeof value !== 'string' && typeof value !== 'number') return null;
  const text = String(value).trim();
  return text || null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

function redactPersonalText(value: string): string {
  return value
    .replace(/(?:https?:\/\/|www\.)[^\s<>"']+/gi, '[link removido]')
    .replace(/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi, '[e-mail removido]')
    .replace(/\b\d{3}\.?\d{3}\.?\d{3}-?\d{2}\b/g, '[documento removido]')
    .replace(/\b\d{2}\.?\d{3}\.?\d{3}\/?\d{4}-?\d{2}\b/g, '[documento removido]')
    .replace(/(?:\+?55\s*)?(?:\(?\d{2}\)?\s*)?9?\d{4}[-.\s]?\d{4}/g, '[telefone removido]');
}
