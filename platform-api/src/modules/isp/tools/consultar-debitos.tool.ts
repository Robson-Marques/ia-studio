import { rows, projectBoleto, limitBoletos } from '../isp-projections';
import { IspToolDeps } from './_deps';
import { asString, connectionIdFor } from './_helpers';

export function registerConsultarDebitos(deps: IspToolDeps): void {
  deps.registry.register({
    key: 'consultar_debitos',
    name: 'Consultar débitos (ISP)',
    description: 'Lista boletos em aberto e histórico financeiro de um cliente no ERP do provedor.',
    category: 'isp',
    input_schema: {
      type: 'object',
      properties: {
        cpf: { type: 'string' },
        incluir_historico: { type: 'boolean', description: 'Também retorna o histórico financeiro.' },
      },
      required: ['cpf'],
    },
    handler: async (args, ctx) => {
      const cpf = asString(args['cpf'], 'cpf');
      if (ctx.dryRun) return { simulated: true, cpf };
      const connectionId = await connectionIdFor(deps.resolver, args);
      const abertos = await deps.connections.execute(
        connectionId,
        'financeiro.boleto_aberto_todos',
        { cpf },
      );
      // Limite curado (config): vencidos primeiro, corta no máximo. Só os EM
      // ABERTO — o histórico não entra no limite.
      const max = await deps.osConfig.getBoletoMax();
      const abertosProj = rows(abertos).map((b) => projectBoleto(b));
      const out: Record<string, unknown> = { abertos: limitBoletos(abertosProj, max), total_em_aberto: abertosProj.length };
      if (args['incluir_historico'] === true) {
        const historico = await deps.connections.execute(connectionId, 'financeiro.historico', { cpf });
        out['historico'] = rows(historico).map((b) => projectBoleto(b));
      }
      return out;
    },
  });
}
