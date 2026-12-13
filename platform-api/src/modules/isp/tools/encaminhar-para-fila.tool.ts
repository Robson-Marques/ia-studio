import { ISP_QUEUE_SETTING_KEYS, IspQueueSetor } from '../isp.constants';
import { IspToolDeps } from './_deps';
import { channelKey } from './_helpers';

export function registerEncaminharParaFila(deps: IspToolDeps): void {
  deps.registry.register({
    key: 'encaminhar_para_fila',
    name: 'Encaminhar para a fila do setor (ISP)',
    description:
      'Move a conversa para a FILA de um setor (suporte ou financeiro) para um atendente humano assumir. ' +
      'Use ao FIM do atendimento pela IA — ex.: depois de abrir o chamado (fila de suporte) ou quando o ' +
      'caso é financeiro/bloqueio. ANTES de chamar, envie UMA mensagem curta avisando o cliente que vai ' +
      'deixar na fila do setor e que um atendente continua. Não use no meio de um diagnóstico.',
    category: 'isp',
    input_schema: {
      type: 'object',
      properties: {
        setor: { type: 'string', enum: ['suporte', 'financeiro'], description: 'Fila de destino: suporte ou financeiro.' },
        motivo: { type: 'string', description: 'Motivo curto do encaminhamento (ex.: chamado aberto; caso financeiro).' },
      },
      required: ['setor'],
    },
    handler: async (args, ctx) => {
      const setor = (typeof args['setor'] === 'string' ? args['setor'].trim().toLowerCase() : '') as IspQueueSetor;
      if (setor !== 'suporte' && setor !== 'financeiro') throw new Error('Setor inválido — use "suporte" ou "financeiro".');
      const chatId = ctx.scopeKeys?.['session'];
      if (!chatId) return { encaminhado: false, motivo: 'Sem conversa em contexto para encaminhar.' };
      if (ctx.dryRun) return { simulated: true, setor };
      // ConnectChat: handoff humano = pausar a Nete nesta conversa (o operador
      // assume na UI do ConnectChat). Não há fila de setor como no WhatsApp.
      if (channelKey(ctx) === 'connectchat') {
        const convo = (await deps.connectchatInbox.listRawConversations()).find((c) => c.id === chatId);
        if (!convo) return { encaminhado: false, motivo: 'Conversa não encontrada para encaminhar.' };
        const motivoCc = typeof args['motivo'] === 'string' && args['motivo'].trim()
          ? args['motivo'].trim() : `Encaminhado para ${setor}`;
        await deps.settings.set(`ai.connectchat.human_handoff.${chatId}`, {
          active: true,
          customerRef: convo.customerRef ?? null,
          globalIdentityId: convo.globalIdentityId ?? null,
          pausedAtSequence: convo.lastSequence,
          reason: motivoCc.slice(0, 300),
          pausedAt: new Date().toISOString(),
        });
        return { encaminhado: true, setor };
      }
      const queueId = await deps.settings.getValue(ISP_QUEUE_SETTING_KEYS[setor]);
      if (typeof queueId !== 'string' || !queueId) {
        return {
          encaminhado: false,
          motivo: `A fila do setor "${setor}" ainda não foi configurada. Avise que vai encaminhar para um atendente.`,
        };
      }
      const motivo = typeof args['motivo'] === 'string' ? args['motivo'] : undefined;
      await deps.chatAssignment.handoffToQueue(chatId, queueId, motivo);
      return { encaminhado: true, setor };
    },
  });
}
