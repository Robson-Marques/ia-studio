import { IspToolDeps } from './_deps';
import { asString, connectionIdFor } from './_helpers';

// AUTÔNOMO por decisão do operador: a IA executa direto e o PRÓPRIO ERP é o
// porteiro — recusa (erra) quando a regra do provedor não permite (ex.: já
// usou o desbloqueio no período). Sem aprovação humana (`requires_approval`
// false), igual ao abrir_os. Só o resultado do ERP diz se liberou.
export function registerDesbloqueioConfianca(deps: IspToolDeps): void {
  deps.registry.register({
    key: 'desbloqueio_confianca',
    name: 'Desbloqueio de confiança (ISP)',
    description:
      'Libera TEMPORARIAMENTE o acesso de um cliente bloqueado por inadimplência (desbloqueio de confiança) no ERP do provedor. ' +
      'O provedor decide se permite — se a regra dele não deixar, a ferramenta volta sem liberar; nesse caso, não prometa o desbloqueio, siga com a 2ª via/pagamento.',
    category: 'isp',
    requires_approval: false,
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
      return deps.connections.execute(connectionId, 'cliente.desbloqueio', { cpf });
    },
  });
}
