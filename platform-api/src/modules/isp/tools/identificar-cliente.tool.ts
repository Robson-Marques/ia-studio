import { rows, projectCliente } from '../isp-projections';
import { IspToolDeps } from './_deps';
import { channelKey, connectionIdFor, documentLookupGuardFor } from './_helpers';

export function registerIdentificarCliente(deps: IspToolDeps): void {
  deps.registry.register({
    key: 'identificar_cliente',
    name: 'Identificar cliente (ISP)',
    description:
      'Busca o cadastro de um cliente do provedor por CPF/CNPJ ou por telefone. No 1º contato sem documento, busque pelo telefone do WhatsApp. Mas se o cliente informar um CPF/CNPJ, identifique SEMPRE por ele — o documento tem prioridade sobre o telefone (o número pode estar salvo no cadastro de outra pessoa).',
    category: 'isp',
    input_schema: {
      type: 'object',
      properties: {
        cpf: { type: 'string', description: 'CPF ou CNPJ do cliente (com ou sem máscara).' },
        telefone: { type: 'string', description: 'Telefone do cliente, inclusive no formato do WhatsApp (5527999998888). Só no IXC.' },
      },
    },
    handler: async (args, ctx) => {
      const cpf = typeof args['cpf'] === 'string' && args['cpf'].trim() ? args['cpf'].trim() : undefined;
      const telefone = typeof args['telefone'] === 'string' && args['telefone'].trim() ? args['telefone'].trim() : undefined;
      if (!cpf && !telefone) throw new Error('Informe cpf ou telefone.');
      if (ctx.dryRun) return { simulated: true, cpf, telefone };
      // Anti-enumeração (ConnectChat): CPF/CNPJ é dado de busca, mas a conversa
      // não pode virar oráculo de cadastro do IXC.
      if (cpf && channelKey(ctx) === 'connectchat') {
        const sessionGuard = ctx.scopeKeys?.['session'];
        if (sessionGuard) {
          const guard = await documentLookupGuardFor(deps.settings, sessionGuard);
          if (guard.blocked) return { bloqueado: true, motivo: guard.motivo };
        }
      }
      const connectionId = await connectionIdFor(deps.resolver, args);
      // CPF/CNPJ tem PRECEDÊNCIA: se o cliente digitou um documento, é ele quem
      // identifica — nunca o telefone. O número só vale quando NENHUM documento
      // foi informado (1º contato); ele pode estar salvo no cadastro de OUTRA
      // pessoa, então não pode sobrepor um documento explícito do cliente.
      const raw = cpf
        ? await deps.connections.execute(connectionId, 'cliente.dados', { cpf })
        : await deps.connections.execute(connectionId, 'cliente.por_telefone', { telefone });
      const clientes = rows(raw).map(projectCliente);
      // Determinístico: o modelo NÃO adivinha como o cliente foi achado.
      const identificadoPor = cpf ? 'documento' : 'telefone';
      // Auto-vínculo (determinístico, não depende do modelo chamar outra tool).
      const session = ctx.scopeKeys?.['session'];
      if (clientes.length === 1 && session) {
        const c = clientes[0];
        if (channelKey(ctx) === 'connectchat') {
          const customerId = c['id'] != null ? String(c['id']) : '';
          const identity = ctx.scopeKeys?.['cc_identity'] ?? '';
          const seq = ctx.scopeKeys?.['cc_sequence'] ?? '';
          if (customerId && identity && seq) {
            await deps.connectchatInbox
              .autoLinkIdentifiedCustomer(session, identity, seq, connectionId, customerId)
              .catch(() => undefined);
          }
        } else {
          await deps.whatsappInbox
            .linkCustomer(session, {
              document: typeof c['cpf_cnpj'] === 'string' ? (c['cpf_cnpj'] as string) : null,
              name: typeof c['nome'] === 'string' ? (c['nome'] as string) : null,
              ref: typeof c['id'] === 'string' ? (c['id'] as string) : null,
            })
            .catch(() => undefined);
        }
      }
      return { identificado_por: identificadoPor, clientes };
    },
  });
}
