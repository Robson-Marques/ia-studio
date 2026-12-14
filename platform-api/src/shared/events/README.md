# Event Bus compartilhado

`EventBusService` é a porta única para publicar eventos da aplicação. Um
`EventEnvelope` carrega `event`, `trace_id`, `source_event_id`, `occurred_at` e
payload mínimo. A publicação persiste com deduplicação por `source_event_id`,
emite no `EventEmitter2` do processo e enfileira em `automation-events`; ver
[`event-bus.service.ts`](event-bus.service.ts),
[`event-envelope.ts`](event-envelope.ts) e
[`docs/diretrizes-arquiteturais.md`](../../../../docs/diretrizes-arquiteturais.md).

## Eventos com nome estático

| Nome | Produtor | Consumidores |
|---|---|---|
| `whatsapp.inbound.message` | `comm/whatsapp/nivoo-sync.service.ts` e `comm/whatsapp/whatsapp-waha-inbound.service.ts` | `ai/responders/whatsapp-assistant-responder.service.ts` no mesmo processo; também pode iniciar workflows publicados com esse gatilho. |
| `whatsapp.waha.session.alert` | `comm/whatsapp/whatsapp-waha-inbound.service.ts` | Workflows publicados com gatilho de evento; o alerta não chama diretamente o Notification Center. |
| `ai.agent.run.completed` | `ai/agents/agent-runner.service.ts` | Workflows publicados com gatilho de evento. |

O nó `EVENT_PUBLISH` publica um nome definido na configuração do workflow. Esses
eventos são dinâmicos e não aparecem na tabela. O dispatcher dos workers é o
consumidor genérico de eventos publicados que correspondem a gatilhos ativos.

Ao criar ou remover um nome estático, atualize esta tabela na mesma mudança e
documente o contrato do payload no README do módulo produtor. Para eventos
dinâmicos, a definição e validação continuam no catálogo do nó e no workflow.
