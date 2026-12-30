// Provider ERP IXC Soft (Provedor) — segundo ERP de ISP da plataforma.
//
// A API do IXC e uma unica porta CRUD sobre tabelas do banco:
//   POST /webservice/v1/<tabela>  + header `ixcsoft: listar`  → LISTAR
//   POST /webservice/v1/<tabela>                              → INSERIR
//   PUT  /webservice/v1/<tabela>/<id>                         → EDITAR
//   DEL  /webservice/v1/<tabela>/<id>                         → EXCLUIR
// Auth sempre Basic base64("<id>:<chave>") — nunca Bearer (a API responde 400).
//
// (A doc oficial descreve a listagem como "GET com corpo JSON". `fetch` nao
// envia corpo em GET; POST com o header `ixcsoft: listar` e o caminho aceito
// pela API e usado por todos os SDKs.)
//
// Este provider expoe DUAS familias de operacoes:
//   1) O CONTRATO CANONICO da solucao ISP (`cliente.dados`, `financeiro.*`,
//      `os.cadastrar`, `conectividade.listar_com_status`...) — as chaves que
//      as tools do agente ISP consomem sem chamar HTTP diretamente.
//   2) Operacoes GENERICAS (`ixc.listar/inserir/editar/excluir`) pra qualquer
//      tabela — usadas por nos de workflow e usuarios avancados.
import { BadRequestException, Injectable } from '@nestjs/common';
import { ProviderCategory } from '@prisma/client';
import { BaseProvider } from './base.provider';
import {
  DiscoveredResource,
  DiscoveryResult,
  HealthResult,
  ProviderContext,
  ProviderMetadata,
} from '../../../../shared/integration/provider.interface';
import { IxcGridFilter, IxcListParams, buildGridParam, ixcErrorMessage } from './ixc.helpers';
import { isIxcExplicitEmptyList, normalizeIxcStructureResponse, parseIxcStructureList } from './ixc/ixc-structure-list';
import { eqFilter, firstLabel, payloadFromArgs, strArg } from './ixc/_helpers';
import { IxcTableOperations } from './ixc/ixc-table.operations';
import { IxcCustomerOperations } from './ixc/ixc-customer.operations';
import { IxcBillingOperations } from './ixc/ixc-billing.operations';
import { IxcConnectivityOperations } from './ixc/ixc-connectivity.operations';
import { IxcWorkOrderOperations } from './ixc/ixc-work-order.operations';
import { IxcTicketOperations } from './ixc/ixc-ticket.operations';
import { ixcAssertOk, ixcList, ixcRawList, ixcToken, ixcWrite } from './ixc/_http';
import { Operation, OPERATIONS, T } from './ixc/_constants';

@Injectable()
export class IxcProvider extends BaseProvider {
  private readonly tables = new IxcTableOperations();
  private readonly customers = new IxcCustomerOperations(this.tables);
  private readonly billing = new IxcBillingOperations(this.customers);
  private readonly connectivity = new IxcConnectivityOperations(this.customers);
  private readonly workOrders = new IxcWorkOrderOperations(this.customers);
  private readonly tickets = new IxcTicketOperations(this.customers);

  metadata(): ProviderMetadata {
    return {
      key: 'ixc',
      name: 'IXC Soft (Provedor)',
      category: ProviderCategory.ERP,
      description: 'ERP de provedores (ISP) — clientes, financeiro, OS, contratos e conectividade (Radius/OLT).',
      icon: 'server',
      secretKind: 'API_KEY',
      capabilities: ['health', 'discover', ...OPERATIONS.map((op) => `execute:${op}`)],
      wizardSchema: {
        testable: true,
        steps: [
          {
            id: 'endpoint',
            title: 'Endereço do IXC',
            description: 'URL do seu IXC Provedor. A plataforma acrescenta /webservice/v1 automaticamente.',
            fields: [
              {
                key: 'base_url',
                label: 'URL do IXC',
                type: 'url',
                required: true,
                placeholder: 'https://ixc.seuprovedor.com.br',
                help: 'Sem barra no final e sem /webservice/v1 — só o domínio.',
              },
            ],
          },
          {
            id: 'credentials',
            title: 'Token de acesso',
            description:
              'No IXC: Configurações → Usuários → seu usuário → marque "Permite acesso webservice" e copie o token. ' +
              'Confira também "Redes permitidas" no grupo do usuário (o IP do servidor precisa estar liberado).',
            fields: [
              {
                key: 'token',
                label: 'Token do webservice',
                type: 'password',
                secret: true,
                required: true,
                placeholder: '7:ca9baa3bc69beec5859034fccde41b49...',
                help: 'Formato "id:chave" — copie exatamente como o IXC exibe, incluindo o número e os dois-pontos.',
              },
            ],
          },
        ],
      },
    };
  }

  // ─── Health ─────────────────────────────────────────

  async health(ctx: ProviderContext): Promise<HealthResult> {
    let token: string;
    try {
      token = await ixcToken(ctx);
    } catch (e) {
      return { ok: false, detail: (e as Error).message, checks: { credentials: false } };
    }
    try {
      // Chamada mais leve possivel que exercita auth + rota: 1 cliente.
      const res = await ixcRawList(ctx, token, T.cliente, { rp: '1', sortname: 'cliente.id' }, 8_000);
      if (res.status === 401 || res.status === 403) {
        return {
          ok: false,
          detail: 'Token recusado pelo IXC (401/403). Verifique o token, se o usuário está ativo e se o IP do servidor está em "Redes permitidas".',
          checks: { endpoint: true, credentials: false },
        };
      }
      const err = ixcErrorMessage(res.data);
      if (err) {
        return { ok: false, detail: `IXC: ${err}`, checks: { endpoint: true, credentials: false } };
      }
      const ok = res.status >= 200 && res.status < 300;
      return {
        ok,
        detail: ok
          ? `IXC alcançável e token aceito (HTTP ${res.status}).`
          : `IXC respondeu HTTP ${res.status}.`,
        checks: { endpoint: true, credentials: ok },
      };
    } catch (e) {
      return { ok: false, detail: (e as Error).message, checks: { endpoint: false } };
    }
  }

  // ─── Execute ────────────────────────────────────────

  async execute(ctx: ProviderContext, operation: string, params: unknown): Promise<unknown> {
    if (!(OPERATIONS as readonly string[]).includes(operation)) {
      throw new BadRequestException(
        `Operação desconhecida "${operation}". Disponíveis: ${OPERATIONS.join(', ')}.`,
      );
    }
    const args = params && typeof params === 'object' ? (params as Record<string, unknown>) : {};
    const token = await ixcToken(ctx);

    switch (operation as Operation) {
      case 'cliente.dados':
        return { data: await this.customers.findClientes(ctx, token, strArg(args, 'cpf', true)) };

      case 'cliente.identificacao':
        return { data: await this.customers.customerIdentification(ctx, token, strArg(args, 'customerId', true)!) };

      case 'cliente.por_telefone':
        return { data: await this.customers.findClientesPorTelefone(ctx, token, strArg(args, 'telefone', true)!) };

      case 'cliente.planos': {
        const id = await this.customers.clienteId(ctx, token, strArg(args, 'cpf', true));
        return { data: await ixcList(ctx, token, T.contrato, eqFilter(`${T.contrato}.id_cliente`, id, `${T.contrato}.id`)) };
      }

      case 'cliente.acesso':
        return { data: await this.customers.acesso(ctx, token, args) };

      case 'cliente.desbloqueio':
        return this.billing.desbloqueio(ctx, token, strArg(args, 'cpf', true));

      case 'financeiro.boleto_aberto': {
        const abertos = await this.billing.boletosAbertos(ctx, token, strArg(args, 'cpf', true), '1');
        return { data: abertos };
      }

      case 'financeiro.boleto_aberto_todos':
        return { data: await this.billing.boletosAbertos(ctx, token, strArg(args, 'cpf', true), '100') };

      case 'financeiro.historico': {
        const id = await this.customers.clienteId(ctx, token, strArg(args, 'cpf', true));
        return {
          data: await ixcList(ctx, token, T.areceber, {
            ...eqFilter(`${T.areceber}.id_cliente`, id, `${T.areceber}.id`),
            rp: '50',
            sortorder: 'desc',
          }),
        };
      }

      case 'financeiro.boleto_base64':
        return this.billing.boletoPdf(ctx, token, strArg(args, 'cpf', true));

      case 'financeiro.boleto_pix':
        return { data: await this.billing.boletosPix(ctx, token, strArg(args, 'cpf', true)) };

      case 'conectividade.listar_com_status':
        return { data: await this.connectivity.conectividade(ctx, token, args) };

      case 'os.cadastrar':
        return this.tickets.abrirAtendimento(ctx, token, args);

      case 'os.listar_abertas':
        return { data: await this.workOrders.osAbertas(ctx, token, args) };

      case 'os.listar_recentes':
        return { data: await this.workOrders.osRecentes(ctx, token, args) };

      case 'os.encerrar':
        return this.workOrders.encerrarOs(ctx, token, args);

      case 'os.analisar':
        return this.workOrders.analisarOs(ctx, token, args);

      case 'conexao.desconectar':
        return this.connectivity.desconectarCliente(ctx, token, args);

      case 'conexao.historico':
        return { data: await this.connectivity.conexaoHistorico(ctx, token, args) };

      case 'cliente.tecnologia':
        return this.connectivity.tecnologiaCliente(ctx, token, args);

      case 'atendimento.listar_chamados_recentes':
        return { data: await this.tickets.chamadosRecentes(ctx, token, args) };

      case 'atendimento.listar_setor':
        return { data: await ixcList(ctx, token, T.ticketSetor, { rp: '200', sortname: `${T.ticketSetor}.id` }) };

      case 'atendimento.listar_motivo_atendimento':
        return { data: await ixcList(ctx, token, T.osAssunto, { rp: '200', sortname: `${T.osAssunto}.id` }) };

      case 'atendimento.estrutura_listar': {
        const id = strArg(args, 'id');
        const estrutura = strArg(args, 'id_estrutura');
        if ((!id && !estrutura) || (id && !/^[1-9]\d*$/.test(id)) ||
          (estrutura && !/^[1-9]\d*$/.test(estrutura)))
          throw new BadRequestException('Informe o ID do atendimento ou da estrutura.');
        const res = await ixcRawList(ctx, token, T.ticket, {
          qtype: T.ticket + (id ? '.id' : '.id_estrutura'), query: id ?? estrutura,
          oper: '=', page: strArg(args, 'page') ?? '1', rp: '200',
          sortname: T.ticket + '.id', sortorder: 'asc',
        }, 20000);
        const envelope = normalizeIxcStructureResponse(res.data);
        if (res.status >= 200 && res.status < 300 && isIxcExplicitEmptyList(envelope))
          return { data: [], total: 0 };
        ixcAssertOk(res.status, envelope, T.ticket);
        return parseIxcStructureList(envelope);
      }

      case 'estrutura.listar': {
        const res = await ixcRawList(ctx, token, 'estrutura', {
          qtype: 'estrutura.id', query: strArg(args, 'id') ?? '0',
          oper: strArg(args, 'id') ? '=' : '>', page: strArg(args, 'page') ?? '1',
          rp: '200', sortname: 'estrutura.id', sortorder: 'asc',
        }, 20000);
        const envelope = normalizeIxcStructureResponse(res.data);
        // Algumas instalações informam ausência de registros em uma mensagem.
        if (res.status >= 200 && res.status < 300 && isIxcExplicitEmptyList(envelope))
          return { data: [], total: 0 };
        ixcAssertOk(res.status, envelope, 'estrutura');
        return parseIxcStructureList(envelope);
      }

      // ─── Genericas ────────────────────────────────────
      case 'ixc.listar': {
        const tabela = strArg(args, 'tabela', true)!;
        const listParams: IxcListParams = {
          qtype: strArg(args, 'qtype'),
          query: strArg(args, 'query'),
          oper: strArg(args, 'oper'),
          page: strArg(args, 'page') ?? '1',
          rp: strArg(args, 'rp') ?? '50',
          sortname: strArg(args, 'sortname') ?? `${tabela}.id`,
          sortorder: strArg(args, 'sortorder') === 'desc' ? 'desc' : 'asc',
        };
        const grid = args['grid_param'];
        if (Array.isArray(grid)) listParams.grid_param = buildGridParam(grid as IxcGridFilter[]);
        else if (typeof grid === 'string' && grid.trim()) listParams.grid_param = grid;
        return { data: await ixcList(ctx, token, tabela, listParams) };
      }

      case 'ixc.inserir':
        return ixcWrite(ctx, token, 'POST', strArg(args, 'tabela', true)!, payloadFromArgs(args));

      case 'ixc.editar': {
        const tabela = strArg(args, 'tabela', true)!;
        const id = strArg(args, 'id', true)!;
        return ixcWrite(ctx, token, 'PUT', `${tabela}/${id}`, payloadFromArgs(args));
      }

      case 'ixc.excluir': {
        const tabela = strArg(args, 'tabela', true)!;
        const id = strArg(args, 'id', true)!;
        return ixcWrite(ctx, token, 'DELETE', `${tabela}/${id}`, undefined);
      }
      default:
        throw new BadRequestException(`Operação "${operation}" sem implementação no provider IXC.`);
    }
  }

  // ─── Discover ───────────────────────────────────────

  async discover(ctx: ProviderContext): Promise<DiscoveryResult> {
    const token = await ixcToken(ctx);
    const resources: DiscoveredResource[] = [];
    // A ordem dos rotulos e POR TABELA: em `vd_contratos` o rotulo que o
    // operador ve na tela do IXC (coluna "Plano") e `nome`, nao `descricao`.
    // Setor = su_ticket_setor (departamento do ATENDIMENTO — a OS nasce do ticket);
    // só os ATIVOS (ativo='S'), pra não poluir com departamentos desativados.
    const setores = (await this.tables.discoverList(ctx, token, T.ticketSetor, 'setor', ['setor', 'nome', 'descricao'])).filter(
      (r) => String((r.meta as Record<string, unknown> | undefined)?.['ativo'] ?? 'S').toUpperCase() !== 'N',
    );
    resources.push(...setores);
    // Assuntos: SÓ os que têm PROCESSO de O.S. vinculado (`id_processo` ≠ 0). É o
    // processo que abre a OS a partir do ticket; sem ele o IXC recusa a abertura
    // ("Departamento destino"). Trazer só os válidos evita o operador escolher um
    // assunto que quebraria a abertura (prevenção, não validação depois).
    const assuntos = (await this.tables.discoverList(ctx, token, T.osAssunto, 'motivo_atendimento', ['assunto', 'descricao', 'nome'])).filter(
      (r) => {
        const p = (r.meta as Record<string, unknown> | undefined)?.['id_processo'];
        const v = p === undefined || p === null ? '' : String(p).trim();
        return v !== '' && v !== '0';
      },
    );
    resources.push(...assuntos);
    resources.push(...(await this.tables.discoverList(ctx, token, T.plano, 'plano', ['nome', 'descricao'])));
    return { resources };
  }

}
