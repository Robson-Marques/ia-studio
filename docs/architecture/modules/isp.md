---
schema: prompt-framework/v1
id: ia-studio.module.isp
type: module-record
status: active
policy_refs:
  - workflow.structural-documentation@1.0.0
  - project.source-of-truth
updated_at: 2026-12-17
---

# Módulo ISP

## Responsabilidade e limite

Implementa a vertical de provedores: ferramentas, incidentes, diagnóstico,
configuração de chamados, análise mensal de O.S. e projeções do ERP. Dados
operacionais continuam no ERP IXC; o módulo não move regras ISP para `core/`.

## Entradas e saídas

- Entradas: pedidos do agente, painel e Connections IXC resolvidas por escopo.
- Saídas: projeções verificadas, operações IXC permitidas, estado local de
  incidentes/configuração e snapshots de métricas/evidências do relatório.

## Dependências e consumidores

- Dependências: `integration/` para Provider/Connection e `ai/` para catálogo e
  execução controlada de tools.
- Consumidores: agente Nete, painel e crons/serviços do próprio ISP.

## Contratos, invariantes e dados

- Contrato detalhado: [README ISP](../../../platform-api/src/modules/isp/README.md).
- Operações usam chaves canônicas do Provider; IA não escolhe conexão nem chama
  HTTP do IXC diretamente.
- Ações de escrita seguem payload e filtros documentados; escopos inválidos não
  podem ampliar silenciosamente uma consulta para todos os clientes.
- O relatório mensal usa `su_oss_assunto` → `su_oss_chamado`, lê apenas O.S.
  finalizadas por `data_fechamento` e nunca escreve no IXC. Chamados `su_ticket`
  e a tool limitada a cinco chamados continuam independentes.
- Cada execução pode cobrir todos os assuntos ou limitar-se a um assunto de uma
  conexão IXC. O filtro é salvo na própria versão do relatório, que não deve ser
  apresentada como cobertura completa do mês quando há um recorte específico.
  O catálogo de assuntos só é consultado quando o operador escolhe esse modo.
- Cada relatório pode fixar conexão, modelo e esforço LLM compatível. A execução
  e a continuação usam a configuração persistida. Após falha, reanalisar com
  outras opções exige confirmação, mantém evidência IXC completa e recomeça os
  lotes de IA; a ação principal continua o checkpoint para evitar nova coleta.
  Relatórios legados sem conexão/modelo/checkpoint não retomam usando uma
  seleção implícita do orchestrator; exigem reanálise com escolhas explícitas.
- Texto IXC é dado não confiável e é minimizado antes da análise LLM. Persistem
  apenas mensagens sanitizadas para fichas individuais e exportação, nunca a
  linha original integral.

## Arquivos-fonte autoritativos

| Caminho | Responsabilidade curta | Autoridade |
|---|---|---|
| `platform-api/src/modules/isp/isp.module.ts` | Composição e integração do domínio ISP | Grafo de providers ativos |
| `platform-api/src/modules/isp/README.md` | Contrato canônico e limites por canal | Descrição detalhada vigente |
| `platform-api/src/modules/isp/isp-tools.ts` e `tools/` | Registro e implementação das tools | Chaves e handlers expostos à IA |
| `platform-api/src/modules/isp/support-analysis/` | Leitura IXC paginada, persistência, fila, agregação e análise mensal | Contrato do relatório de suporte por O.S. |
| `platform-api/src/modules/isp/support-analysis/support-analysis.service.ts` e `dto/` | Validação, escolha de LLM, fila, continuidade e reanálise | Configuração e execução do relatório |
| `platform-admin/src/pages/ISP/AnaliseSuporte.jsx`, `SupportAnalysisDetails.jsx` e `support-analysis.export.js` | Seleção do mês/escopo/conexão/modelo/esforço, estado do job, leitura e exportação Markdown/JSON | Superfície e formatos do relatório mensal |
| `platform-admin/src/services/isp.js` | Cliente HTTP de ISP | Rotas `/isp/support-analysis` |
| `platform-api/src/modules/integration/registry/providers/ixc/` | Operações IXC consumidas pelo ISP | Transporte e domínio ERP |

## Comandos, testes e riscos

- Comando de compilação: `pnpm --dir platform-api build`.
- Specs locais: nenhum arquivo `*.spec.ts` sob `modules/isp/` foi encontrado no
  inventário desta revisão.
- Riscos/lacunas: a primeira leitura IXC do relatório mensal ainda precisa ser
  conferida na instalação para fechar sua acceptance; página pública de
  pagamento e autoria completa do agente têm estado explícito em DT-008/DT-009.
