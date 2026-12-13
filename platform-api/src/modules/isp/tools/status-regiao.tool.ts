import { IspToolDeps } from './_deps';
import { connectionIdFor, scopeFromArgs } from './_helpers';

export function registerStatusRegiao(deps: IspToolDeps): void {
  deps.registry.register({
    key: 'status_regiao',
    name: 'Status da região (ISP)',
    description:
      'Verifica se há anomalia de rede na região do cliente, por filtros de topologia. Falha de rede é topologia, não geografia: prefira porta_pon > id_cto > id_olt > vlan; bairro/cidade só como último recurso. Devolve uma SITUAÇÃO (normal / anomalia_regiao / incidente_ativo) e a orientação — o sistema decide o limiar e, quando é anomalia, já aciona a equipe. Nunca informe percentuais, OLT/CTO ou nº de clientes ao cliente.',
    category: 'isp',
    input_schema: {
      type: 'object',
      properties: {
        porta_pon: { type: 'string', description: 'Porta PON no formato frame/slot/pon (ex.: "0/1/1") — o filtro mais preciso: a PON inteira cai junto.' },
        id_porta_pon: { type: 'string', description: 'Id numérico da porta PON, quando conhecido (mais rápido que porta_pon).' },
        id_slot: { type: 'string', description: 'Slot da OLT (slot 0 é válido).' },
        numero_pon: { type: 'string', description: 'Número da PON dentro do slot (PON 0 é válida).' },
        id_cto: { type: 'string', description: 'Caixa/CTO do cliente.' },
        porta_cto: { type: 'string', description: 'Porta do splitter dentro da CTO.' },
        id_olt: { type: 'string', description: 'OLT/transmissor.' },
        vlan: { type: 'string', description: 'VLAN do cliente (não use "0" — significa "sem VLAN").' },
        ip_concentrador: { type: 'string', description: 'IP do concentrador (BRAS/BNG).' },
        interface_concentrador: { type: 'string', description: 'Interface do concentrador — só discrimina se houver uma interface por VLAN.' },
        bairro: { type: 'string', description: 'Geografia: proxy ruim de topologia (vizinhos podem estar em PONs distintas).' },
        cidade: { type: 'string', description: 'Geografia: use só se nada mais estiver disponível.' },
        customer_ref: { type: 'string', description: 'Login/CPF do cliente (para checar incidente ativo).' },
      },
    },
    handler: async (args, ctx) => {
      if (ctx.dryRun) return { simulated: true };
      const connectionId = await connectionIdFor(deps.resolver, args);
      const scope = scopeFromArgs(args);
      const summary = await deps.connectivity.query(connectionId, scope);

      // Reativo: se o cliente já pertence a um incidente ATIVO, informa a manutenção.
      let activeIncident = null;
      if (typeof args['customer_ref'] === 'string' && args['customer_ref'].trim()) {
        activeIncident = await deps.lookup.activeFor(args['customer_ref'].trim());
      }
      if (activeIncident) {
        return {
          situacao: 'incidente_ativo',
          active_incident: activeIncident,
          orientacao:
            'Há manutenção/incidente ativo na região do cliente: informe que a equipe já está atuando e NÃO abra chamado. Não cite percentuais nem detalhes técnicos.',
        };
      }

      // Determinismo (regra de ouro): o LIMIAR vem da config, nunca do modelo.
      const cfg = await deps.osConfig.getPlantaoConfig();
      const hasScope = Object.keys(scope).length > 0;
      const anomalia = hasScope && summary.total > 0 && summary.offline_pct >= cfg.limiar_pct;

      if (!anomalia) {
        return {
          situacao: 'normal',
          orientacao:
            'Sem anomalia regional detectada. Se a conexão do cliente estiver offline de forma isolada, siga o fluxo técnico normal (orientar reiniciar o modem; se persistir, oferecer abrir um chamado).',
        };
      }

      // Anomalia sem incidente cadastrado (spec §3): o SISTEMA registra o rascunho
      // por escopo e aciona a equipe de plantão. O modelo só apresenta.
      let equipeAcionada = false;
      try {
        const r = await deps.incidents.registerDetectedAnomaly({
          connectionId,
          scope,
          stats: { total: summary.total, offline: summary.offline, offline_pct: summary.offline_pct },
        });
        equipeAcionada = r.alerted || r.created;
      } catch (e) {
        deps.logger.warn(`Falha ao acionar a equipe na anomalia de região: ${(e as Error).message}`);
      }
      return {
        situacao: 'anomalia_regiao',
        equipe_acionada: equipeAcionada,
        orientacao:
          'Foi identificada uma instabilidade na região do cliente e a equipe já foi acionada. NÃO abra chamado de suporte (é rede, não instalação) e NÃO cite números, OLT/CTO nem percentuais — diga apenas que a equipe já está verificando.',
      };
    },
  });
}
