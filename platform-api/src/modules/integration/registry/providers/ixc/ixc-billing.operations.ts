import { BadRequestException, Logger } from '@nestjs/common';
import { ProviderContext } from '../../../../../shared/integration/provider.interface';
import { buildGridParam, findPixEmv } from '../ixc.helpers';
import { eqFilter, strArg } from './_helpers';
import { ixcCallListar, ixcList, ixcWrite } from './_http';
import { T } from './_constants';
import { IxcCustomerOperations } from './ixc-customer.operations';
export class IxcBillingOperations {
  private readonly logger = new Logger(IxcBillingOperations.name);
  constructor(private readonly customers: IxcCustomerOperations) {}
  /**
   * Desbloqueio de confianca: roda sobre o contrato ATIVO (`status = 'A'`).
   *
   * A rota `desbloqueio_confianca` recebe `id` = id do CONTRATO e e chamada no
   * modo listar (ver `callListar`). Verificada em base real (09/07/2026): a
   * resposta traz o prazo concedido ("desbloqueado por 5 dias, ate DD/MM").
   *
   * COMO CONFERIR O EFEITO: `cliente_contrato.dt_ult_ativacao` (data de hoje) e
   * `nao_bloquear_ate` (o prazo). NAO use `desbloqueio_confianca_ativo` nem
   * `dt_ult_des_bloq_conf` — parecem os campos certos pelo nome e nao sao; ficam
   * inalterados apos um desbloqueio bem-sucedido. `desbloqueio_confianca` (sem
   * `_ativo`) e coluna de configuracao do contrato, nao de estado.
   *
   * NAO ha fallback: sem exatamente um contrato ativo, falha alto. Desbloquear
   * o contrato errado e pior do que nao desbloquear.
   */
  async desbloqueio(ctx: ProviderContext, token: string, cpf?: string): Promise<unknown> {
    const clienteId = await this.customers.clienteId(ctx, token, cpf);
    const contratos = await ixcList(ctx, token, T.contrato, {
      ...eqFilter(`${T.contrato}.id_cliente`, clienteId, `${T.contrato}.id`),
      rp: '20',
    });
    const ativos = contratos.filter((c) => String(c['status'] ?? '').toUpperCase() === 'A');
    if (ativos.length === 0) {
      throw new BadRequestException(
        `Cliente sem contrato ativo (status "A") no IXC — desbloqueio de confiança indisponível. Contratos encontrados: ${contratos.length}.`,
      );
    }
    if (ativos.length > 1) {
      throw new BadRequestException(
        `Cliente com ${ativos.length} contratos ativos no IXC — informe qual desbloquear. Desbloquear o contrato errado é pior do que não desbloquear.`,
      );
    }
    const contratoId = String(ativos[0]!['id']);
    // Rota dedicada, chamada no modo LISTAR (header `ixcsoft: listar`), nao como
    // insert: o exemplo oficial em PHP usa `$api->get('desbloqueio_confianca',
    // ['id' => <id_contrato>])`, e `get()` do WebserviceClient e o modo listar.
    return ixcCallListar(ctx, token, 'desbloqueio_confianca', { id: contratoId });
  }
  /**
   * Boletos em aberto, do vencimento mais antigo pro mais novo.
   *
   * "Em aberto" no IXC NAO e um status especifico: e `liberado = 'S'` e status
   * diferente de 'C' (cancelado) e de 'R' (recebido) — como faz o exemplo oficial
   * "Listar boletos abertos". Filtrar por `status = 'A'` perderia titulos abertos
   * noutro estado (renegociado, em cobranca) e incluiria titulos nao liberados.
   */
  async boletosAbertos(
    ctx: ProviderContext,
    token: string,
    cpf: string | undefined,
    rp: string,
  ): Promise<Record<string, unknown>[]> {
    const clienteId = await this.customers.clienteId(ctx, token, cpf);
    return ixcList(ctx, token, T.areceber, {
      page: '1',
      rp,
      sortname: `${T.areceber}.data_vencimento`,
      sortorder: 'asc',
      grid_param: buildGridParam([
        { TB: `${T.areceber}.id_cliente`, OP: '=', P: clienteId },
        { TB: `${T.areceber}.liberado`, OP: '=', P: 'S' },
        { TB: `${T.areceber}.status`, OP: '!=', P: 'C' },
        { TB: `${T.areceber}.status`, OP: '!=', P: 'R' },
      ]),
    });
  }
  /** PDF (base64) do boleto em aberto mais antigo. */
  async boletoPdf(ctx: ProviderContext, token: string, cpf?: string): Promise<unknown> {
    const abertos = await this.boletosAbertos(ctx, token, cpf, '1');
    const boletoId = abertos[0]?.['id'];
    if (!boletoId) throw new BadRequestException('Nenhum boleto em aberto para este cliente no IXC.');
    return ixcWrite(ctx, token, 'POST', 'get_boleto', {
      boletos: String(boletoId),
      juros: 'S',
      multa: 'S',
      atualiza_boleto: 'S',
      tipo_boleto: 'arquivo',
      base64: 'S',
    });
  }
  /**
   * PIX copia-e-cola (BR Code) dos boletos em aberto. O IXC não guarda o EMV na
   * linha de `fn_areceber`; ele vem do `get_boleto` (tipo=dados), como o botão
   * "Copiar código PIX" do IXC. O código é detectado pelo FORMATO (começa com
   * "0002" + contém o GUI "BR.GOV.BCB.PIX"), sem depender do nome do campo — o
   * IXC/gateway varia. Uma chamada por boleto (teto de segurança). Devolve só os
   * que têm PIX; sem PIX → não entra (degradação graciosa, cai no boleto).
   */
  async boletosPix(ctx: ProviderContext, token: string, cpf?: string): Promise<Record<string, unknown>[]> {
    const abertos = await this.boletosAbertos(ctx, token, cpf, '100');
    const ids = abertos
      .map((b) => String(b['id'] ?? ''))
      .filter(Boolean)
      .slice(0, 12);
    const out: Record<string, unknown>[] = [];
    for (const id of ids) {
      try {
        const resp = await ixcWrite(ctx, token, 'POST', 'get_boleto', {
          boletos: id,
          juros: 'N',
          multa: 'N',
          atualiza_boleto: 'N',
          tipo_boleto: 'dados',
        });
        const pix = findPixEmv(resp);
        if (pix) out.push({ id, pix_copia_cola: pix });
      } catch (e) {
        this.logger.warn(`IXC boleto_pix ${id}: ${(e as Error).message}`);
      }
    }
    return out;
  }
}
