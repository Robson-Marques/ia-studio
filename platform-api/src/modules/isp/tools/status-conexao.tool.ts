import { rows, projectConexao } from '../isp-projections';
import { IspToolDeps } from './_deps';
import { connectionIdFor } from './_helpers';

export function registerStatusConexao(deps: IspToolDeps): void {
  deps.registry.register({
    key: 'status_conexao',
    name: 'Status da conexão (ISP)',
    description: 'Verifica se o cliente está online/offline (IP, MAC, sessão) no ERP do provedor.',
    category: 'isp',
    input_schema: {
      type: 'object',
      properties: {
        cpf: { type: 'string' },
        login: { type: 'string', description: 'Login PPPoE (alternativa ao CPF).' },
      },
    },
    handler: async (args, ctx) => {
      const params: Record<string, unknown> = {};
      if (typeof args['cpf'] === 'string') params['cpf'] = args['cpf'];
      if (typeof args['login'] === 'string') params['login'] = args['login'];
      if (!params['cpf'] && !params['login']) throw new Error('Informe cpf ou login.');
      if (ctx.dryRun) return { simulated: true };
      const connectionId = await connectionIdFor(deps.resolver, args);
      const raw = await deps.connections.execute(connectionId, 'cliente.acesso', params);
      return { conexoes: rows(raw).map(projectConexao) };
    },
  });
}
