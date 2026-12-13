import { IspToolDeps } from './_deps';
import { asString, connectionIdFor } from './_helpers';

export function registerDiagnosticarConexao(deps: IspToolDeps): void {
  deps.registry.register({
    key: 'diagnosticar_conexao',
    name: 'Diagnosticar conexão (ISP)',
    description:
      'Passe o CPF/CNPJ do titular; a ferramenta decide sozinha as etapas (não raciocine você): ' +
      'ela suprime contratos/logins inativos e devolve a PRÓXIMA etapa — "escolher_contrato" (mostre as ' +
      'opções pelo PLANO), "escolher_login" (mostre pelo LOGIN + referência do ponto) ou "resolvido" ' +
      '(com o status do login e a situação do contrato). Quando "muitos" for verdadeiro, NÃO liste tudo: ' +
      'peça um dado para estreitar (o login, a referência do ponto ou o endereço). Apresente só o que ' +
      'estiver FORA do normal — nunca anuncie "contrato ativo". Ao cliente escolher, chame de novo passando ' +
      'id_contrato (a escolha do contrato) e depois login (a escolha da conexão).',
    category: 'isp',
    input_schema: {
      type: 'object',
      properties: {
        cpf: { type: 'string', description: 'CPF ou CNPJ do titular (do cliente já identificado).' },
        id_contrato: { type: 'string', description: 'Contrato escolhido pelo cliente (na 2ª chamada, após "escolher_contrato").' },
        login: { type: 'string', description: 'Login escolhido pelo cliente (na chamada final, após "escolher_login").' },
      },
      required: ['cpf'],
    },
    handler: async (args, ctx) => {
      const cpf = asString(args['cpf'], 'cpf');
      if (ctx.dryRun) return { simulated: true, cpf };
      const connectionId = await connectionIdFor(deps.resolver, args);
      return deps.diagnosis.diagnose(connectionId, {
        cpf,
        idContrato: typeof args['id_contrato'] === 'string' ? args['id_contrato'] : undefined,
        login: typeof args['login'] === 'string' ? args['login'] : undefined,
      });
    },
  });
}
