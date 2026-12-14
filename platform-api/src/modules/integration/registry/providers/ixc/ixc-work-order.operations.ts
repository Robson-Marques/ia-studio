import { BadRequestException, Logger } from '@nestjs/common';
import { ProviderContext } from '../../../../../shared/integration/provider.interface';
import { agoraIxc, eqFilter, strArg } from './_helpers';
import { ixcList, ixcWrite } from './_http';
import { OS_CLOSED_STATUS, T } from './_constants';
import { IxcCustomerOperations } from './ixc-customer.operations';
export class IxcWorkOrderOperations {
  private readonly logger = new Logger(IxcWorkOrderOperations.name);
  constructor(private readonly customers: IxcCustomerOperations) {}
  /** OS ABERTAS do cliente (anti-duplicidade). Heurística de status: tudo que
   *  NÃO está finalizado/cancelado conta como aberta. Se `id_login` vier, filtra
   *  as OS daquela conexão. Se `setor` vier, considera só as OS DAQUELE SETOR —
   *  uma OS de outro setor (ex.: financeiro) não deve bloquear um chamado de
   *  suporte. */
  async osAbertas(
    ctx: ProviderContext,
    token: string,
    args: Record<string, unknown>,
  ): Promise<Record<string, unknown>[]> {
    let idCliente = strArg(args, 'id_cliente');
    if (!idCliente) {
      const cliente = await this.customers.clienteRow(ctx, token, strArg(args, 'cpf', true)!);
      idCliente = String(cliente['id']);
    }
    const rows = await ixcList(ctx, token, T.os, {
      qtype: `${T.os}.id_cliente`,
      query: String(idCliente),
      oper: '=',
      rp: '50',
      sortname: `${T.os}.id`,
      sortorder: 'desc',
    });
    // id_login da OS e o id NUMERICO de radusuarios — resolve o nome do login
    // pro id, senao o filtro nunca casa (nome != id) e a anti-dup nao funciona.
    const login = (await this.customers.resolveLogin(ctx, token, strArg(args, 'id_login'), String(idCliente)))?.id;
    // Anti-dup por LOGIN (quando informado): uma OS aberta para aquela conexao.
    // O escopo por setor saiu porque a OS agora nasce do atendimento (su_ticket) —
    // o setor do ticket (su_ticket_setor) nao e o `setor` da OS (empresa_setor),
    // entao comparar os dois nunca casava.
    return rows.filter((r) => {
      const status = String(r['status'] ?? '').toUpperCase();
      if (OS_CLOSED_STATUS.has(status)) return false;
      if (login && r['id_login'] && String(r['id_login']) !== login) return false;
      return true;
    });
  }
  /**
   * Últimas OS reais (su_oss_chamado), independente do status. Consulta
   * separada dos tickets e limitada pelo servidor a 5 por cliente.
   */
  async osRecentes(
    ctx: ProviderContext,
    token: string,
    args: Record<string, unknown>,
  ): Promise<Record<string, unknown>[]> {
    let idCliente = strArg(args, 'id_cliente');
    if (!idCliente) {
      const cliente = await this.customers.clienteRow(ctx, token, strArg(args, 'cpf', true)!);
      idCliente = String(cliente['id']);
    }
    const records = await ixcList(ctx, token, T.os, {
      qtype: `${T.os}.id_cliente`,
      query: String(idCliente),
      oper: '=',
      rp: '5',
      sortname: `${T.os}.id`,
      sortorder: 'desc',
    });
    return this.enrichOsTeamNames(ctx, token, records);
  }
  /**
   * O histórico da OS costuma trazer apenas `setor` (id de empresa_setor).
   * Resolve o nome no próprio IXC e o entrega como dado interno projetável;
   * sem isso a Nete só consegue repetir um id e não sabe qual equipe atuou.
   */
  async enrichOsTeamNames(
    ctx: ProviderContext,
    token: string,
    records: Record<string, unknown>[],
  ): Promise<Record<string, unknown>[]> {
    const names = new Map<string, string>();
    const setorIds = [
      ...new Set(
        records.map((row) => strArg(row, 'setor')).filter((value): value is string => !!value && /^\d+$/.test(value)),
      ),
    ];
    await Promise.all(
      setorIds.map(async (id) => {
        try {
          const setorRows = await ixcList(ctx, token, T.osSetor, {
            qtype: `${T.osSetor}.id`,
            query: id,
            oper: '=',
            rp: '1',
            sortname: `${T.osSetor}.id`,
            sortorder: 'asc',
          });
          const row = setorRows[0];
          const name = row && (strArg(row, 'setor') ?? strArg(row, 'nome') ?? strArg(row, 'descricao'));
          if (name && !/^\d+$/.test(name)) names.set(id, name);
        } catch (error) {
          this.logger.warn(`IXC: nome do setor técnico ${id} indisponível: ${(error as Error).message}`);
        }
      }),
    );
    return records.map((row) => {
      const direct =
        strArg(row, 'equipe_tecnica') ??
        strArg(row, 'equipe_nome') ??
        strArg(row, 'equipe') ??
        strArg(row, 'setor_nome') ??
        strArg(row, 'nome_setor') ??
        strArg(row, 'setor_descricao');
      const setor = strArg(row, 'setor');
      const name =
        direct ?? (setor && !/^\d+$/.test(setor) ? setor : undefined) ?? (setor ? names.get(setor) : undefined);
      return name ? { ...row, equipe_tecnica: name } : row;
    });
  }
  /**
   * Encerra (finaliza) uma O.S. pelo endpoint dedicado `su_oss_chamado_fechar`.
   * `finaliza_processo: 'S'` finaliza o workflow; `status: 'F'` marca como finalizada.
   * O id da O.S. (`id_chamado`) vem de os.listar_abertas — a IA não o escolhe sozinha.
   */
  async encerrarOs(ctx: ProviderContext, token: string, args: Record<string, unknown>): Promise<unknown> {
    const idChamado = strArg(args, 'id_chamado') ?? strArg(args, 'id_os') ?? strArg(args, 'id');
    if (!idChamado) throw new BadRequestException('Informe "id_chamado" (id da O.S. a encerrar).');
    const agora = agoraIxc();
    const mensagem = strArg(args, 'mensagem') ?? 'Encerrada pelo atendimento: cliente confirmou a normalização.';
    const idTecnico = strArg(args, 'id_tecnico');
    const idSetor = strArg(args, 'id_setor') ?? strArg(args, 'setor');
    // Pré-requisito do workflow IXC: quando há técnico/setor curados, coloca a O.S.
    // em ANÁLISE antes de finalizar. Best-effort: se já estiver assumida/em análise,
    // a análise falha e segue para o fechamento (que é a etapa autoritativa).
    if (idTecnico && idSetor) {
      try {
        await this.analisarOs(ctx, token, {
          id_chamado: idChamado,
          id_setor: idSetor,
          id_tecnico: idTecnico,
          mensagem,
        });
      } catch {
        /* O.S. já em análise/assumida: segue para o fechamento. */
      }
    }
    const body: Record<string, unknown> = {
      id_chamado: idChamado,
      data_inicio: strArg(args, 'data_inicio') ?? agora,
      data_final: strArg(args, 'data_final') ?? agora,
      mensagem,
      gera_comissao: 'N',
      finaliza_processo: 'S',
      status: 'F',
      ...(idTecnico ? { id_tecnico: idTecnico } : {}),
      ...(strArg(args, 'id_su_diagnostico') ? { id_su_diagnostico: strArg(args, 'id_su_diagnostico') } : {}),
    };
    return ixcWrite(ctx, token, 'POST', 'su_oss_chamado_fechar', body);
  }
  /** Coloca a O.S. em ANÁLISE (status 'AN'). Requer técnico e setor curados (infra). */
  async analisarOs(ctx: ProviderContext, token: string, args: Record<string, unknown>): Promise<unknown> {
    const idChamado = strArg(args, 'id_chamado') ?? strArg(args, 'id_os') ?? strArg(args, 'id');
    const idSetor = strArg(args, 'id_setor') ?? strArg(args, 'setor');
    const idTecnico = strArg(args, 'id_tecnico');
    if (!idChamado || !idSetor || !idTecnico) {
      throw new BadRequestException('Para analisar a O.S. informe id_chamado, id_setor e id_tecnico.');
    }
    const agora = agoraIxc();
    const body: Record<string, unknown> = {
      id_setor: idSetor,
      id_chamado: idChamado,
      status: 'AN',
      id_tecnico: idTecnico,
      mensagem: strArg(args, 'mensagem') ?? 'Em análise pelo atendimento.',
      data_inicio: strArg(args, 'data_inicio') ?? agora,
      data_final: strArg(args, 'data_final') ?? agora,
    };
    return ixcWrite(ctx, token, 'POST', 'su_oss_chamado_analisar', body);
  }
}
