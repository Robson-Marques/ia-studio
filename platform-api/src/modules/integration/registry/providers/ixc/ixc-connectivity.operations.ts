import { BadRequestException } from '@nestjs/common';
import { ProviderContext } from '../../../../../shared/integration/provider.interface';
import { chunk, IN_CHUNK_SIZE, FIBRA_TABLE, isYes } from '../ixc.helpers';
import { strArg } from './_helpers';
import { ixcCallListar, ixcList } from './_http';
import { T } from './_constants';
import { IxcCustomerOperations } from './ixc-customer.operations';
export class IxcConnectivityOperations {
  constructor(private readonly customers: IxcCustomerOperations) {}
  /**
   * Conectividade por escopo de rede (base do % offline e dos incidentes).
   * Consulta `radusuarios` filtrado e enriquece com nome/telefone do cliente
   * num unico lote (sem N+1), no formato que o IspConnectivityService espera.
   */
  async conectividade(
    ctx: ProviderContext,
    token: string,
    args: Record<string, unknown>,
  ): Promise<Record<string, unknown>[]> {
    const logins = await this.customers.resolveLogins(ctx, token, args);
    if (logins.length === 0) return [];
    // Clientes em lotes (operador IN) → nome + telefone pro disparo. Em lotes
    // porque um IN longo devolve vazio sem erro: os afetados ficariam sem nome
    // nem telefone, e o disparo proativo sairia mudo.
    const ids = [...new Set(logins.map((l) => String(l['id_cliente'] ?? '')).filter(Boolean))];
    const clientes: Record<string, unknown>[] = [];
    for (const lote of chunk(ids, IN_CHUNK_SIZE)) {
      clientes.push(
        ...(await ixcList(ctx, token, T.cliente, {
          qtype: `${T.cliente}.id`,
          query: lote.join(','),
          oper: 'IN',
          page: '1',
          rp: String(lote.length),
          sortname: `${T.cliente}.id`,
          sortorder: 'asc',
        })),
      );
    }
    const byId = new Map(clientes.map((c) => [String(c['id']), c]));
    return logins.map((l) => {
      const cliente = byId.get(String(l['id_cliente'] ?? ''));
      const online = isYes(l['online']);
      return {
        login: String(l['login'] ?? ''),
        nome: String(cliente?.['razao'] ?? ''),
        telefone: String(cliente?.['telefone_celular'] ?? cliente?.['fone'] ?? ''),
        status: online ? 'Online' : 'Offline',
        online,
        id_cliente: l['id_cliente'],
        bairro: l['bairro'],
        cidade: l['cidade'],
      };
    });
  }
  /**
   * Histórico de sessões RADIUS (radacct) do login, para detectar quedas e
   * instabilidade recentes da conexão. Filtra por username (o login do cliente),
   * em ordem decrescente; limite fechado no provider. Não inferimos nada aqui —
   * só devolvemos as sessões; a análise (quantas quedas, instabilidade) é feita
   * no support-context.
   */
  async conexaoHistorico(
    ctx: ProviderContext,
    token: string,
    args: Record<string, unknown>,
  ): Promise<Record<string, unknown>[]> {
    const login = strArg(args, 'login');
    if (!login) return [];
    return ixcList(ctx, token, T.radacct, {
      qtype: `${T.radacct}.username`,
      query: login,
      oper: '=',
      // A análise de flapping conta por janela (24h/48h/7d), então precisa das
      // sessões dos ÚLTIMOS 7 DIAS — não das 40 mais recentes. Com rp:40, numa
      // conexão que cai muito as 40 últimas ficam todas dentro de 24h e as três
      // janelas davam o mesmo número (o "40/40/40"). Buscamos um lote amplo pela
      // hora de término (desc); `analyzeLinkHistory` reordena, valida as datas
      // (parseIxcDate) e distribui corretamente nas janelas. Não filtramos por
      // data na query porque o formato/fuso de data do IXC varia entre instalações.
      rp: '500',
      sortname: `${T.radacct}.acctstoptime`,
      sortorder: 'desc',
    });
  }
  /** Força a reconexão do login (desconecta no concentrador). id do login OU cpf. */
  async desconectarCliente(ctx: ProviderContext, token: string, args: Record<string, unknown>): Promise<unknown> {
    const idArg = strArg(args, 'id_login') ?? strArg(args, 'id') ?? strArg(args, 'login');
    let loginId = idArg && /^\d+$/.test(idArg) ? idArg : undefined;
    if (!loginId) {
      const idCliente =
        strArg(args, 'id_cliente') ??
        (strArg(args, 'cpf')
          ? String((await this.customers.clienteRow(ctx, token, strArg(args, 'cpf')))['id'])
          : undefined);
      const login = await this.customers.resolveLogin(ctx, token, idArg, idCliente);
      loginId = login?.id;
    }
    if (!loginId) throw new BadRequestException('Login não localizado para desconectar.');
    return ixcCallListar(ctx, token, 'desconectar_clientes', { id: loginId });
  }
  /** Identifica a tecnologia de acesso do login: fibra (está na tabela de fibra) ou rádio. */
  async tecnologiaCliente(ctx: ProviderContext, token: string, args: Record<string, unknown>): Promise<unknown> {
    const idCliente =
      strArg(args, 'id_cliente') ??
      (strArg(args, 'cpf')
        ? String((await this.customers.clienteRow(ctx, token, strArg(args, 'cpf')))['id'])
        : undefined);
    const login = await this.customers.resolveLogin(
      ctx,
      token,
      strArg(args, 'id_login') ?? strArg(args, 'login'),
      idCliente,
    );
    if (!login) return { tecnologia: 'desconhecida', fibra: false, motivo: 'Login não localizado.' };
    const rows = await ixcList(ctx, token, FIBRA_TABLE, {
      qtype: `${FIBRA_TABLE}.id_login`,
      query: login.id,
      oper: '=',
      rp: '1',
      sortname: `${FIBRA_TABLE}.id`,
      sortorder: 'desc',
    });
    const fibra = rows.length > 0;
    return { tecnologia: fibra ? 'fibra' : 'radio', fibra, id_login: login.id };
  }
}
