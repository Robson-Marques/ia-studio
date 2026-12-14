---
schema: prompt-framework/v1
id: ia-studio.module.isp
type: module-record
status: active
policy_refs:
  - workflow.structural-documentation@1.0.0
  - project.source-of-truth
updated_at: 2026-12-14
---

# Módulo ISP

## Responsabilidade e limite

Implementa a vertical de provedores: ferramentas, incidentes, diagnóstico,
configuração de chamados e projeções do ERP. Dados operacionais continuam no
ERP IXC; o módulo não move regras ISP para `core/`.

## Entradas e saídas

- Entradas: pedidos do agente, painel e Connections IXC resolvidas por escopo.
- Saídas: projeções verificadas, operações IXC permitidas e estado local de
  incidentes/configuração.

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

## Arquivos-fonte autoritativos

| Caminho | Responsabilidade curta | Autoridade |
|---|---|---|
| `platform-api/src/modules/isp/isp.module.ts` | Composição e integração do domínio ISP | Grafo de providers ativos |
| `platform-api/src/modules/isp/README.md` | Contrato canônico e limites por canal | Descrição detalhada vigente |
| `platform-api/src/modules/isp/isp-tools.ts` e `tools/` | Registro e implementação das tools | Chaves e handlers expostos à IA |
| `platform-api/src/modules/integration/registry/providers/ixc/` | Operações IXC consumidas pelo ISP | Transporte e domínio ERP |

## Comandos, testes e riscos

- Comando de compilação: `pnpm --dir platform-api build`.
- Specs locais: nenhum arquivo `*.spec.ts` sob `modules/isp/` foi encontrado no
  inventário desta revisão.
- Riscos/lacunas: página pública de pagamento e autoria completa do agente têm
  estado explícito em DT-008/DT-009; não são parte desta faxina.
