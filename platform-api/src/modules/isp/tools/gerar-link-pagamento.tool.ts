import { rows, projectBoleto, projectCliente } from '../isp-projections';
import { IspToolDeps } from './_deps';
import { asString, connectionIdFor } from './_helpers';

export function registerGerarLinkPagamento(deps: IspToolDeps): void {
  deps.registry.register({
    key: 'gerar_link_pagamento',
    name: 'Gerar link de pagamento (ISP)',
    description:
      'Gera um LINK público e temporário com a 2ª via dos boletos em aberto do cliente, para ele pagar SEM precisar de login. ' +
      'Use quando o cliente quer pagar/regularizar (ex.: em atraso ou bloqueado). O link expira sozinho; mande a URL que a ferramenta devolver. ' +
      'Se devolver "error", não invente link — avise o motivo. Passe o CPF/CNPJ do titular já identificado.',
    category: 'isp',
    input_schema: {
      type: 'object',
      properties: {
        cpf: { type: 'string', description: 'CPF/CNPJ do titular (do cliente já identificado).' },
      },
      required: ['cpf'],
    },
    handler: async (args, ctx) => {
      const cpf = asString(args['cpf'], 'cpf');
      if (ctx.dryRun) return { simulated: true, cpf };
      const connectionId = await connectionIdFor(deps.resolver, args);
      // Boletos EM ABERTO (TODOS — a página mostra tudo; o limite do chat não vale aqui).
      const abertos = rows(
        await deps.connections.execute(connectionId, 'financeiro.boleto_aberto_todos', { cpf }),
      ).map((b) => projectBoleto(b));
      // PIX copia-e-cola por boleto. Opcional: se o ERP não devolver, a página
      // fica só com linha digitável + link do boleto.
      try {
        const pixList = rows(
          await deps.connections.execute(connectionId, 'financeiro.boleto_pix', { cpf }),
        );
        const pixById = new Map(pixList.map((p) => [String(p['id'] ?? ''), p['pix_copia_cola']]));
        for (const b of abertos) {
          const pix = pixById.get(String(b['id'] ?? ''));
          if (typeof pix === 'string' && pix) b['pix_copia_cola'] = pix;
        }
      } catch (e) {
        deps.logger.warn(`gerar_link_pagamento: PIX indisponível (segue sem): ${(e as Error).message}`);
      }
      // Nome do titular só pra exibir na página (determinístico, vem do ERP; opcional).
      let nome: string | null = null;
      try {
        const cli = rows(await deps.connections.execute(connectionId, 'cliente.dados', { cpf })).map(
          projectCliente,
        )[0];
        nome = cli && typeof cli['nome'] === 'string' ? (cli['nome'] as string) : null;
      } catch {
        /* nome é opcional — segue sem ele */
      }
      return deps.paymentLinks.createLink({
        connectionId,
        customerRef: cpf,
        customerName: nome,
        boletos: abertos,
        createdBy: 'ia',
      });
    },
  });
}
