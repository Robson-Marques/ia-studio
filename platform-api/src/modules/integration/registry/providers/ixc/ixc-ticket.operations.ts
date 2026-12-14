import { BadRequestException } from '@nestjs/common';
import { ProviderContext } from '../../../../../shared/integration/provider.interface';
import { eqFilter, strArg } from './_helpers';
import { ixcCallListar, ixcList, ixcWrite } from './_http';
import { T } from './_constants';
import { IxcCustomerOperations } from './ixc-customer.operations';
export class IxcTicketOperations {
  constructor(private readonly customers: IxcCustomerOperations) {}
  /**
   * Histórico recente de atendimentos do cliente para leitura assistida.
   * O limite é fechado no provider: mesmo um chamador interno não consegue
   * transformar a consulta numa varredura do IXC. "Recente" é a ordem
   * decrescente do identificador do próprio atendimento; não inferimos datas
   * ou status de encerramento que possam variar entre instalações do IXC.
   */
  async chamadosRecentes(
    ctx: ProviderContext,
    token: string,
    args: Record<string, unknown>,
  ): Promise<Record<string, unknown>[]> {
    let idCliente = strArg(args, 'id_cliente');
    if (!idCliente) {
      const cliente = await this.customers.clienteRow(ctx, token, strArg(args, 'cpf', true)!);
      idCliente = String(cliente['id']);
    }
    return ixcList(ctx, token, T.ticket, {
      qtype: `${T.ticket}.id_cliente`,
      query: idCliente,
      oper: '=',
      rp: '5',
      sortname: `${T.ticket}.id`,
      sortorder: 'desc',
    });
  }
  /**
   * Abre a OS pelo fluxo NATIVO do IXC (OpaSuite): gera um protocolo de
   * atendimento e insere um `su_ticket` cujo ASSUNTO tem um processo vinculado
   * ("O.S. OPA SUITE") — o processo abre a OS com CONTRATO e ENDERECO no contexto.
   * Isso preenche o que o insert direto em `su_oss_chamado` deixava vazio. O
   * `id_assunto` (com processo) e o `setor` (departamento = `su_ticket_setor`) vem
   * da config; `extra` sobrescreve qualquer campo do ticket.
   */
  async abrirAtendimento(ctx: ProviderContext, token: string, args: Record<string, unknown>): Promise<unknown> {
    const idCliente = strArg(args, 'id_cliente');
    const cliente = idCliente
      ? await this.customers.clienteRowById(ctx, token, idCliente)
      : await this.customers.clienteRow(ctx, token, strArg(args, 'cpf', true));
    const assunto = strArg(args, 'id_assunto') ?? strArg(args, 'motivo');
    const setor = strArg(args, 'setor'); // id_ticket_setor (departamento)
    // Conexao: id_login NUMERICO + contrato do login + se tem endereco proprio.
    const conexao = await this.customers.resolveLogin(ctx, token, strArg(args, 'id_login'), String(cliente['id']));
    const login = conexao?.id;
    // id_contrato: o passado (se numerico) OU o contrato do proprio login.
    const idContratoArg = strArg(args, 'id_contrato');
    const idContrato = idContratoArg && /^\d+$/.test(idContratoArg) ? idContratoArg : conexao?.idContrato;
    if (!assunto) {
      throw new BadRequestException(
        'Informe "id_assunto" (assunto com processo de OS vinculado). Os assuntos vêm do Descobrir recursos da conexão.',
      );
    }
    if (!setor) {
      throw new BadRequestException(
        'Informe "setor" (departamento do atendimento) — obrigatório. Os departamentos vêm do Descobrir recursos da conexão.',
      );
    }
    const idFilial = strArg(args, 'id_filial') ?? strArg(cliente, 'filial_id');
    if (!idFilial) {
      throw new BadRequestException('Cliente sem filial no cadastro do IXC — informe "id_filial".');
    }
    const descricao = strArg(args, 'descricao', true)!;
    // O assunto obriga um processo ("Obrigar processo no atendimento"=Sim). Via API
    // o IXC exige `id_wfl_processo` explicito ("Por favor preencha um processo!") —
    // e o processo que abre a OS e o configurado NO PROPRIO assunto (`id_processo`,
    // ex.: O.S. OPA SUITE). Busca-o do assunto (deterministico).
    const idProcesso = await this.processoDoAssunto(ctx, token, assunto);
    const protocolo = await this.gerarProtocolo(ctx, token);
    const body: Record<string, unknown> = {
      tipo: 'C',
      ...(protocolo ? { protocolo } : {}),
      id_cliente: String(cliente['id']),
      id_filial: idFilial,
      id_assunto: assunto,
      id_ticket_setor: setor,
      ...(idProcesso ? { id_wfl_processo: idProcesso } : {}),
      // `titulo` = "Descrição do assunto" (OBRIGATORIO no IXC — sem ele o ticket
      // recusa com "faltando a descrição do assunto"). Curto; a mensagem completa
      // vai em `menssagem`.
      titulo: descricao.length > 200 ? descricao.slice(0, 200) : descricao,
      // Origem do endereco: LOGIN ('L') so quando o login tem endereco PROPRIO;
      // senao CLIENTE ('C') — o login herda o endereco do cadastro. O ticket copia
      // o endereco pro contexto e o processo leva pra OS.
      origem_endereco: conexao?.enderecoProprio ? 'L' : 'C',
      menssagem: descricao, // grafia da API do IXC ("menssagem")
      su_status: 'N',
      status: 'T',
      prioridade: 'N',
      id_ticket_origem: 'I',
      interacao_pendente: 'N',
      origem_cadastro: 'P',
      atualizar_cliente: 'S',
      atualizar_login: 'S',
      ...(login ? { id_login: login } : {}),
      ...(idContrato ? { id_contrato: idContrato } : {}),
      ...(args['extra'] && typeof args['extra'] === 'object' ? (args['extra'] as Record<string, unknown>) : {}),
    };
    return ixcWrite(ctx, token, 'POST', T.ticket, body);
  }
  /**
   * Gera um novo protocolo de atendimento (rota dedicada, modo LISTAR — igual ao
   * `desbloqueio_confianca`). Tolera formatos (campo comum ou corpo cru). Sem
   * protocolo o ticket ainda abre; o IXC apenas prefere um.
   */
  async gerarProtocolo(ctx: ProviderContext, token: string): Promise<string | undefined> {
    try {
      const res = (await ixcCallListar(ctx, token, 'gerar_protocolo_atendimento', {})) as unknown;
      if (typeof res === 'string') return res.trim() || undefined;
      if (res && typeof res === 'object') {
        const o = res as Record<string, unknown>;
        const v = o['protocolo'] ?? o['retorno'] ?? o['message'] ?? o['mensagem'];
        if (typeof v === 'string' && v.trim()) return v.trim();
        if (typeof v === 'number') return String(v);
      }
      return undefined;
    } catch {
      return undefined; // sem protocolo o ticket ainda abre
    }
  }
  /**
   * Lê o processo vinculado a um assunto (`su_oss_assunto.id_processo`) — o processo
   * que abre a OS ao criar o ticket. `0`/vazio → undefined (assunto sem processo).
   */
  async processoDoAssunto(ctx: ProviderContext, token: string, idAssunto: string): Promise<string | undefined> {
    // A leitura do assunto no IXC ERRA CALADO (a listagem às vezes volta VAZIA sem
    // erro). Sem o `id_processo`, o ticket sai sem `id_wfl_processo` e o IXC pede o
    // "Departamento destino" (a intermitência observada). Repete a leitura quando a
    // lista vier vazia — o assunto/processo em si é estável.
    for (let tentativa = 0; tentativa < 3; tentativa++) {
      const rows = await ixcList(
        ctx,
        token,
        T.osAssunto,
        eqFilter(`${T.osAssunto}.id`, idAssunto, `${T.osAssunto}.id`),
      );
      if (rows.length > 0) {
        const p = rows[0]['id_processo'];
        const v = p === undefined || p === null ? '' : String(p);
        return v && v !== '0' ? v : undefined;
      }
      // lista vazia = possível "erra calado" do IXC → tenta de novo
    }
    return undefined;
  }
}
