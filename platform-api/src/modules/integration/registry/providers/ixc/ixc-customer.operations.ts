import { BadRequestException } from '@nestjs/common';
import { ProviderContext } from '../../../../../shared/integration/provider.interface';
import {
  IxcGridFilter,
  IxcListParams,
  buildGridParam,
  chunk,
  cpfCnpjCandidates,
  IN_CHUNK_SIZE,
  isYes,
  phoneCandidates,
  PHONE_FIELDS,
  FIBRA_TABLE,
  SCOPE_GEO_CLIENTE,
  SCOPE_GEO_RADUSUARIOS,
  SCOPE_TO_FIBRA,
  SCOPE_TO_RADUSUARIOS,
} from '../ixc.helpers';
import { eqFilter, firstLabel, scopeFilters, strArg } from './_helpers';
import { ixcList } from './_http';
import { IxcTableOperations } from './ixc-table.operations';
import { T, PAGE_SIZE } from './_constants';
export class IxcCustomerOperations {
  constructor(private readonly tables: IxcTableOperations) {}
  // ─── Resolucao dos logins de um escopo de rede ──────
  /**
   * Resolve os logins ATIVOS de um escopo. Tres fontes, porque o IXC espalha a
   * informacao e nao tem operador OR:
   *   1. topologia PON  → `radpop_radio_cliente_fibra` (2 estagios, por id_login);
   *   2. rede logica    → colunas do proprio `radusuarios`;
   *   3. geografia      → `radusuarios` (endereco proprio) UNIAO `cliente`
   *      (endereco de cadastro, herdado pelos logins com bairro vazio).
   */
  async resolveLogins(
    ctx: ProviderContext,
    token: string,
    args: Record<string, unknown>,
  ): Promise<Record<string, unknown>[]> {
    const base = scopeFilters(args, SCOPE_TO_RADUSUARIOS);
    const fibra = scopeFilters(args, SCOPE_TO_FIBRA);
    const geoRad = scopeFilters(args, SCOPE_GEO_RADUSUARIOS);
    const geoCli = scopeFilters(args, SCOPE_GEO_CLIENTE);
    if (base.length === 0 && fibra.length === 0 && geoRad.length === 0) {
      throw new BadRequestException(
        'Informe ao menos um filtro de escopo. Do mais preciso ao menos: porta_pon, id_cto, id_olt, vlan, bairro.',
      );
    }
    // Topologia PON: primeiro estagio devolve os id_login daquela porta/slot.
    if (fibra.length > 0) {
      const onus = await this.tables.listAll(ctx, token, FIBRA_TABLE, {
        rp: String(PAGE_SIZE),
        sortname: `${FIBRA_TABLE}.id`,
        sortorder: 'asc',
        grid_param: buildGridParam(fibra),
      });
      const loginIds = [...new Set(onus.map((o) => String(o['id_login'] ?? '')).filter((v) => v && v !== '0'))];
      if (loginIds.length === 0) return [];
      base.push({ TB: `${T.radusuarios}.id`, OP: 'IN', P: loginIds.join(',') });
    }
    base.push({ TB: `${T.radusuarios}.ativo`, OP: '=', P: 'S' });
    if (geoRad.length === 0) return this.listLogins(ctx, token, base);
    // Geografia: logins com endereco proprio no escopo...
    const proprios = await this.listLogins(ctx, token, [...base, ...geoRad]);
    // ...uniao dos logins dos clientes cadastrados no escopo, considerando so os
    // que HERDAM o endereco (`endereco_padrao_cliente = 'S'`). Os de endereco
    // proprio ja vieram acima, e incluir os demais colocaria no incidente um
    // login que esta fisicamente noutro bairro.
    const clientes = await this.tables.listAll(ctx, token, T.cliente, {
      rp: String(PAGE_SIZE),
      sortname: `${T.cliente}.id`,
      sortorder: 'asc',
      grid_param: buildGridParam(geoCli),
    });
    const clienteIds = [...new Set(clientes.map((c) => String(c['id'] ?? '')).filter(Boolean))];
    if (clienteIds.length === 0) return proprios;
    const byId = new Map(proprios.map((l) => [String(l['id']), l]));
    // O `IN` vai em lotes: uma lista com centenas de ids numa string so faz o
    // IXC devolver `registros` VAZIO em vez de erro — o afetado sumiria calado.
    for (const lote of chunk(clienteIds, IN_CHUNK_SIZE)) {
      const herdados = await this.listLogins(ctx, token, [
        ...base,
        { TB: `${T.radusuarios}.id_cliente`, OP: 'IN', P: lote.join(',') },
      ]);
      for (const login of herdados) {
        if (isYes(login['endereco_padrao_cliente'])) byId.set(String(login['id']), login);
      }
    }
    return [...byId.values()];
  }
  listLogins(ctx: ProviderContext, token: string, filters: IxcGridFilter[]): Promise<Record<string, unknown>[]> {
    return this.tables.listAll(ctx, token, T.radusuarios, {
      rp: String(PAGE_SIZE),
      sortname: `${T.radusuarios}.id`,
      sortorder: 'asc',
      grid_param: buildGridParam(filters),
    });
  }
  // ─── Operacoes de negocio ───────────────────────────
  /** Busca o cliente por CPF/CNPJ tentando os formatos aceitos pela base. */
  async findClientes(ctx: ProviderContext, token: string, cpf?: string): Promise<Record<string, unknown>[]> {
    for (const candidate of cpfCnpjCandidates(cpf!)) {
      const rows = await ixcList(ctx, token, T.cliente, {
        qtype: `${T.cliente}.cnpj_cpf`,
        query: candidate,
        oper: '=',
        page: '1',
        rp: '5',
        sortname: `${T.cliente}.id`,
        sortorder: 'asc',
      });
      if (rows.length > 0) return rows;
    }
    return [];
  }
  /** Projeção mínima por id do ERP, usada somente para identificar um atendimento já vinculado. */
  async customerIdentification(
    ctx: ProviderContext,
    token: string,
    customerId: string,
  ): Promise<Record<string, string>[]> {
    const rows = await ixcList(ctx, token, T.cliente, eqFilter(`${T.cliente}.id`, customerId, `${T.cliente}.id`));
    return rows.slice(0, 1).flatMap((row) => {
      const id = strArg(row, 'id');
      const name = firstLabel(row, ['razao', 'fantasia']);
      const document = strArg(row, 'cnpj_cpf');
      return id && name ? [{ id, name, ...(document ? { document } : {}) }] : [];
    });
  }
  /**
   * Busca o cliente por telefone — a porta de entrada do atendimento (quem manda
   * mensagem no WhatsApp nao digita CPF). O numero mora em varias colunas e o IXC
   * nao tem `OR`, entao tenta coluna a coluna, formato a formato, e para no
   * primeiro acerto. Pior caso: `PHONE_FIELDS.length x candidatos` requisicoes.
   */
  async findClientesPorTelefone(
    ctx: ProviderContext,
    token: string,
    telefone: string,
  ): Promise<Record<string, unknown>[]> {
    for (const candidate of phoneCandidates(telefone)) {
      for (const field of PHONE_FIELDS) {
        const rows = await ixcList(ctx, token, T.cliente, {
          qtype: `${T.cliente}.${field}`,
          query: candidate,
          oper: '=',
          page: '1',
          rp: '5',
          sortname: `${T.cliente}.id`,
          sortorder: 'asc',
        });
        if (rows.length > 0) return rows;
      }
    }
    return [];
  }
  /** Linha do cliente (nao so o id): a OS precisa da filial que vem no cadastro. */
  async clienteRow(ctx: ProviderContext, token: string, cpf?: string): Promise<Record<string, unknown>> {
    const rows = await this.findClientes(ctx, token, cpf);
    const row = rows[0];
    const id = row?.['id'];
    if (!row || id === undefined || id === null || id === '') {
      throw new BadRequestException(`Nenhum cliente encontrado no IXC com o CPF/CNPJ "${cpf}".`);
    }
    return row;
  }
  /** Cadastro por ID já verificado pelo backend. Nunca é exposto ao modelo. */
  async clienteRowById(ctx: ProviderContext, token: string, idCliente: string): Promise<Record<string, unknown>> {
    if (!/^[1-9]\d*$/.test(idCliente)) throw new BadRequestException('Cliente IXC inválido.');
    const rows = await ixcList(ctx, token, T.cliente, eqFilter(`${T.cliente}.id`, idCliente, `${T.cliente}.id`));
    const row = rows[0];
    if (!row || String(row['id'] ?? '') !== idCliente) {
      throw new BadRequestException('Cliente IXC não encontrado pelo vínculo confirmado.');
    }
    return row;
  }
  async clienteId(ctx: ProviderContext, token: string, cpf?: string): Promise<string> {
    return String((await this.clienteRow(ctx, token, cpf))['id']);
  }
  /** Status de conexao do cliente (Radius). Aceita cpf OU login PPPoE. */
  async acesso(ctx: ProviderContext, token: string, args: Record<string, unknown>): Promise<Record<string, unknown>[]> {
    const login = strArg(args, 'login');
    const cpf = strArg(args, 'cpf');
    let params: IxcListParams;
    if (login) {
      params = eqFilter(`${T.radusuarios}.login`, login, `${T.radusuarios}.id`);
    } else if (cpf) {
      params = eqFilter(`${T.radusuarios}.id_cliente`, await this.clienteId(ctx, token, cpf), `${T.radusuarios}.id`);
    } else {
      throw new BadRequestException('Informe cpf ou login.');
    }
    const rows = await ixcList(ctx, token, T.radusuarios, { ...params, rp: '20' });
    return rows.map((r) => ({ ...r, online: isYes(r['online']), status: isYes(r['online']) ? 'Online' : 'Offline' }));
  }
  /**
   * Resolve a conexao (radusuarios) a partir do NOME do login (PPPoE) OU do id.
   * Devolve o id NUMERICO + o contrato do login + se ele tem endereco proprio — a
   * OS usa os tres: `id_login`/`id_contrato` sao FKs numericas, e `origem_endereco`
   * e 'L' so quando o login tem endereco proprio (senao 'C', herda do cliente).
   * Ja numerico → busca a mesma linha pra ter contrato/endereco. Nao encontrou →
   * undefined (a OS abre sem login, com origem no cliente, em vez de falhar).
   */
  async resolveLogin(
    ctx: ProviderContext,
    token: string,
    loginArg: string | undefined,
    idCliente?: string,
  ): Promise<
    | {
        id: string;
        idContrato?: string;
        enderecoProprio: boolean;
      }
    | undefined
  > {
    const v = loginArg?.trim();
    if (!v) return undefined;
    const col = /^\d+$/.test(v) ? `${T.radusuarios}.id` : `${T.radusuarios}.login`;
    const filters: IxcGridFilter[] = [{ TB: col, OP: '=', P: v }];
    if (idCliente) filters.push({ TB: `${T.radusuarios}.id_cliente`, OP: '=', P: idCliente });
    const rows = await ixcList(ctx, token, T.radusuarios, {
      page: '1',
      rp: '2',
      sortname: `${T.radusuarios}.id`,
      sortorder: 'asc',
      grid_param: buildGridParam(filters),
    });
    const row = rows[0];
    if (!row) return undefined;
    return {
      id: String(row['id']),
      idContrato: row['id_contrato'] ? String(row['id_contrato']) : undefined,
      // 'S' = herda o endereco do cliente → origem CLIENTE; diferente de 'S' = proprio.
      enderecoProprio: String(row['endereco_padrao_cliente'] ?? '').toUpperCase() !== 'S',
    };
  }
}
