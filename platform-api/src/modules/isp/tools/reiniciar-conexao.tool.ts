import { IspToolDeps } from './_deps';
import { connectionIdFor } from './_helpers';

export function registerReiniciarConexao(deps: IspToolDeps): void {
  deps.registry.register({
    key: 'reiniciar_conexao',
    name: 'Reiniciar a conexão do cliente (ISP)',
    description:
      'Força a reconexão do login do cliente no concentrador (desconecta; o roteador reconecta em seguida). ' +
      'Use para um cliente ONLINE com problema que um reinício de conexão costuma resolver, sem depender de ele mexer no equipamento. NÃO resolve quem está OFFLINE por falta de sinal.',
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
        const resultado = await deps.connections.execute(connectionId, 'conexao.desconectar', {
          ...(customerId ? { id_cliente: customerId } : { cpf }),
          ...(login ? { login } : {}),
        });
        return { reiniciada: true, resultado };
      } catch (e) {
        deps.logger.warn(`reiniciar_conexao: falha: ${(e as Error).message}`);
        return { reiniciada: false, motivo: 'Não consegui reiniciar a conexão por aqui agora. Oriente o cliente a reiniciar o equipamento ou encaminhe para um atendente.' };
      }
    },
  });
}
