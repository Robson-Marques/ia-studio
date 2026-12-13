import { rows, projectContrato } from '../isp-projections';
import { IspToolDeps } from './_deps';
import { asString, connectionIdFor } from './_helpers';

export function registerConsultarContrato(deps: IspToolDeps): void {
  deps.registry.register({
    key: 'consultar_contrato',
    name: 'Consultar contrato/plano (ISP)',
    description:
      'Mostra o plano contratado e o estado do contrato — inclusive se o acesso está BLOQUEADO por inadimplência (status_internet). Consulte antes de tratar "sem internet" como problema técnico: contrato bloqueado não se resolve com ordem de serviço.',
    category: 'isp',
    input_schema: {
      type: 'object',
      properties: {
        cpf: { type: 'string' },
      },
      required: ['cpf'],
    },
    handler: async (args, ctx) => {
      const cpf = asString(args['cpf'], 'cpf');
      if (ctx.dryRun) return { simulated: true, cpf };
      const connectionId = await connectionIdFor(deps.resolver, args);
      const raw = await deps.connections.execute(connectionId, 'cliente.planos', { cpf });
      return { contratos: rows(raw).map(projectContrato) };
    },
  });
}
