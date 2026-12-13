import { IspToolDeps } from './_deps';
import { connectionIdFor } from './_helpers';

export function registerIdentificarTecnologia(deps: IspToolDeps): void {
  deps.registry.register({
    key: 'identificar_tecnologia',
    name: 'Identificar tecnologia de acesso (fibra/rádio) (ISP)',
    description:
      'Diz se o acesso do cliente é FIBRA ou RÁDIO, lendo do sistema. Use para adaptar a orientação (ex.: rádio costuma ter o rádio no poste/torre além do roteador). Não pergunte ao cliente o que o sistema pode responder.',
    category: 'isp',
    requires_approval: false,
    input_schema: {
      type: 'object',
      properties: {
        cpf: { type: 'string', description: 'CPF/CNPJ do titular já identificado.' },
        login: { type: 'string', description: 'Login da conexão (quando houver mais de uma).' },
      },
      required: ['cpf'],
    },
    handler: async (args, ctx) => {
      const cpf = typeof args['cpf'] === 'string' && args['cpf'].trim() ? args['cpf'].trim() : undefined;
      const customerId = typeof args['customer_id'] === 'string' && /^[1-9]\d*$/.test(args['customer_id']) ? args['customer_id'] : undefined;
      if (!cpf && !customerId) throw new Error('Informe o cliente verificado.');
      const login = typeof args['login'] === 'string' && args['login'].trim() ? args['login'].trim() : undefined;
      if (ctx.dryRun) return { simulated: true, cpf };
      const connectionId = await connectionIdFor(deps.resolver, args);
      try {
        return await deps.connections.execute(connectionId, 'cliente.tecnologia', {
          ...(customerId ? { id_cliente: customerId } : { cpf }),
          ...(login ? { login } : {}),
        });
      } catch (e) {
        deps.logger.warn(`identificar_tecnologia: falha: ${(e as Error).message}`);
        return { tecnologia: 'desconhecida', motivo: 'Não consegui identificar a tecnologia agora.' };
      }
    },
  });
}
