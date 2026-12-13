import { rows } from '../isp-projections';
import { IspToolDeps } from './_deps';
import { asString, connectionIdFor } from './_helpers';

export function registerAbrirOs(deps: IspToolDeps): void {
  deps.registry.register({
    key: 'abrir_os',
    name: 'Abrir ordem de serviço (ISP)',
    description:
      'Abre uma OS no ERP do provedor. Antes, checa incidente ativo no escopo do cliente: se houver manutenção com supressão de OS, informa e NÃO abre OS duplicada.',
    category: 'isp',
    // Abre direto (decisão do operador): os ids de setor/assunto vêm da CONFIG
    // curada, mais o guard de incidente + o anti-duplicidade abaixo.
    requires_approval: false,
    input_schema: {
      type: 'object',
      properties: {
        cpf: { type: 'string', description: 'CPF/CNPJ do titular (do cliente já identificado).' },
        descricao: { type: 'string', description: 'Descrição do problema do cliente (vai na observação da OS).' },
        login: { type: 'string', description: 'Login da conexão com problema (identifica a instalação; use quando houver mais de uma).' },
        contrato: { type: 'string', description: 'Id/nº do contrato da conexão com problema (quando houver mais de um).' },
      },
      required: ['cpf', 'descricao'],
    },
    handler: async (args, ctx) => {
      const cpf = typeof args['cpf'] === 'string' && args['cpf'].trim()
        ? args['cpf'].trim() : undefined;
      // Porta interna para o condutor ConnectChat: nasce somente do vínculo
      // ACTIVE/CUSTOMER validado pelo backend e não existe no schema do modelo.
      const customerId = typeof args['customer_id'] === 'string'
        && /^[1-9]\d*$/.test(args['customer_id']) ? args['customer_id'] : undefined;
      if (!cpf && !customerId) throw new Error('Informe o cliente verificado.');
      const descricao = asString(args['descricao'], 'descricao');
      const login = typeof args['login'] === 'string' && args['login'].trim() ? args['login'].trim() : undefined;
      const contrato = typeof args['contrato'] === 'string' && args['contrato'].trim() ? args['contrato'].trim() : undefined;

      // 1) Incidente ativo com supressão → não abre OS duplicada de região.
      const ref = login ?? cpf;
      const incident = ref ? await deps.lookup.activeFor(ref) : null;
      if (incident && incident.suppress_os) {
        return {
          os_aberta: false,
          motivo: 'Cliente coberto por incidente ativo com supressão de OS.',
          incident: {
            title: incident.title,
            message: incident.message,
            forecast: incident.inform_forecast ? incident.forecast : null,
          },
        };
      }
      if (ctx.dryRun) return { simulated: true, cpf };

      const connectionId = await connectionIdFor(deps.resolver, args);
      const descricaoDaOs = descricao;

      // 2) Setor + assunto da CONFIG curada (a IA não chuta ids). Override
      //    opcional se a IA mandar setor/id_assunto explicitamente.
      const cfg = await deps.osConfig.defaultForSupport(connectionId);
      // Setor/assunto vêm SÓ da CONFIG (ids curados) — o modelo NÃO sobrescreve.
      const setor = cfg?.setor_id;
      const idAssunto = cfg?.assunto_id;
      if (!setor || !idAssunto) {
        return {
          os_aberta: false,
          motivo:
            'A abertura de OS ainda não foi configurada para esta conexão (setor/assunto). Encaminhe para um atendente humano abrir o chamado.',
        };
      }

      // 3) Anti-duplicidade ESCOPADA POR SETOR: não reabrir atendimento
      //    no mesmo setor. Falha de leitura é BLOQUEANTE: sem evidência de
      //    ausência de OS não é seguro escrever no IXC autonomamente.
      let abertas: Record<string, unknown>[] = [];
      try {
        abertas = rows(
          await deps.connections.execute(connectionId, 'os.listar_abertas', {
            ...(customerId ? { id_cliente: customerId } : { cpf }),
            setor,
            ...(login ? { id_login: login } : {}),
          }),
        );
      } catch (e) {
        deps.logger.warn(`abrir_os: consulta anti-duplicidade indisponível, abertura bloqueada: ${(e as Error).message}`);
        return {
          os_aberta: false,
          motivo: 'Não consegui verificar se já existe uma OS aberta. Por segurança, não abri outra. Tente novamente quando a consulta estiver disponível.',
        };
      }
      if (abertas.length > 0) {
        const ja = abertas[0];
        return {
          os_aberta: false,
          duplicada: true,
          motivo: 'Já existe um chamado aberto para este cliente neste setor.',
          chamado: { id: ja['id'] ?? null, status: ja['status'] ?? null, assunto: ja['id_assunto'] ?? null },
        };
      }

      // 4) Abre a OS com o que a IA sabe + a config.
      const os = await deps.connections.execute(connectionId, 'os.cadastrar', {
        ...(customerId ? { id_cliente: customerId } : { cpf }),
        descricao: descricaoDaOs,
        setor,
        id_assunto: idAssunto,
        ...(login ? { id_login: login } : {}),
        ...(contrato ? { id_contrato: contrato } : {}),
      });
      return { os_aberta: true, os, active_incident: incident };
    },
  });
}
