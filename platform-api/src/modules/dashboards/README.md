# Módulo `dashboards/` — Visão consolidada (read-only)

Analytics da instalação dedicada (diretriz 34 — **Analytics LÊ agregações, nunca
logs crus, e é READ-ONLY**). Um único service que reaproveita contadores já
existentes; não grava nada.

## Endpoint

| Método | Rota | Permissão |
|---|---|---|
| GET | `/dashboards/summary` | `CORE_SETTINGS_READ` |

## O que agrega

- Execuções de automação: total e erros (`automation_executions` / `workflowExecution`).
- Mensagens WhatsApp enviadas (`comm_whatsapp_messages`, direção `OUTGOING`).
- E-mails enviados (`automation_notification_log`, `channel=email`, `SENT`).
- Saúde das conexões: total, ativas e em erro (`integration_connections`).
- Filas: `n/d` quando não há como inspecionar sem importar o broker no request.
- Custo de IA: `not_configured` (metering comercial foi aposentado com o SaaS).

## Decisões

- **Somente leitura e só agregações.** Usa `prisma.$transaction([...count()])`;
  não lê logs crus nem persiste nada.
- **Sem inspeção de fila no caminho da request** — o worker é quem monitora o
  broker; aqui reporta-se `n/d` para não acoplar o request ao Redis.

## Consumidores

Painel (`platform-admin`), tela de dashboard. Depende apenas do `PrismaService`.
