import { rows, projectBoleto, limitBoletos } from '../isp-projections';
import { IspToolDeps } from './_deps';
import { asString, connectionIdFor } from './_helpers';

export function registerSegundaViaBoleto(deps: IspToolDeps): void {
  deps.registry.register({
    key: 'segunda_via_boleto',
    name: '2ª via de boleto (ISP)',
    description:
      'Gera a 2ª via de boleto no IXC com linha digitável e link do boleto no gateway. Não há PIX copia-e-cola.',
    category: 'isp',
    input_schema: {
      type: 'object',
      properties: {
        cpf: { type: 'string' },
        formato: {
          type: 'string',
          enum: ['linha', 'pdf'],
          description: 'linha (padrão) ou pdf (base64).',
        },
      },
      required: ['cpf'],
    },
    handler: async (args, ctx) => {
      const cpf = asString(args['cpf'], 'cpf');
      const formato = typeof args['formato'] === 'string' ? args['formato'] : 'linha';
      if (ctx.dryRun) return { simulated: true, cpf, formato };
      const connectionId = await connectionIdFor(deps.resolver, args);
      if (formato === 'pdf') {
        return deps.connections.execute(connectionId, 'financeiro.boleto_base64', { cpf });
      }
      const raw = await deps.connections.execute(connectionId, 'financeiro.boleto_aberto', { cpf });
      const max = await deps.osConfig.getBoletoMax();
      const boletosProj = rows(raw).map((b) => projectBoleto(b));
      return { boletos: limitBoletos(boletosProj, max), total_em_aberto: boletosProj.length };
    },
  });
}
