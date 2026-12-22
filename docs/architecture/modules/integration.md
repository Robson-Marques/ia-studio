---
schema: prompt-framework/v1
id: ia-studio.module.integration
type: module-record
status: active
policy_refs:
  - workflow.structural-documentation@1.0.0
  - project.source-of-truth
updated_at: 2026-12-16
---

# Módulo Integration

## Responsabilidade e limite

Mantém Provider Registry, catálogo, Connections, Secrets Manager e Storage
Manager. Um Provider descreve um tipo de integração; cada Connection é uma
instância local configurada. O módulo não é dono de dados de negócio.

## Entradas e saídas

- Entradas: configuração local, credenciais do cofre e chamadas de módulos consumidores.
- Saídas: operações de Provider, descoberta, health, logs de integração e arquivos.

## Dependências e consumidores

- Dependências: `core/` para permissões/auditoria e Prisma para persistência local.
- Consumidores: `ai/`, `comm/`, `isp/`, `automation/` e `devtools/`.

## Contratos, invariantes e dados

- Contrato detalhado: [README do Integration Manager](../../../platform-api/src/modules/integration/README.md).
- `IProvider` é a interface única; o Registry é o único resolvedor por chave.
- Secrets são cifrados e não são devolvidos em respostas ou logs; Connections
  mudam de estado e não têm operação de exclusão.
- Conexões de IA podem guardar modelo/esforço padrão não secreto em `config`.
  OpenAI, Anthropic e Codex carregam catálogo; outros provedores usam modelo
  informado. Chamadas explícitas podem sobrescrever esses padrões; a
  análise mensal registra a seleção por relatório. Credenciais permanecem no
  Secrets Manager.
- O executor Codex categoriza falhas conhecidas sem expor `stderr`, prompt ou
  dados da conta. Falhas sem classificação são reportadas com o código de saída
  e confirmação de que a coleta IXC foi preservada.

## Arquivos-fonte autoritativos

| Caminho | Responsabilidade curta | Autoridade |
|---|---|---|
| `platform-api/src/modules/integration/integration.module.ts` | Composição do módulo | Dependências e exports |
| `platform-api/src/shared/integration/provider.interface.ts` | Contrato `IProvider` e contexto | API entre integração e consumidores |
| `platform-api/src/modules/integration/registry/providers/ixc.provider.ts` e `providers/ixc/` | Fachada IXC e operações por domínio | Operações e transporte IXC |
| `platform-api/src/modules/integration/registry/providers/codex-cli.service.ts` | Sessão isolada, status, catálogo e invocação Codex CLI; timeout rejeita independentemente de `close` e encerra o grupo de processos | Modelo/esforço aplicados por execução e isolamento por Connection |
| `platform-admin/src/pages/Integracoes/AiConnectionDefaults.jsx` | Padrões de modelo/esforço de uma conexão de IA | Seleção a partir do catálogo da conexão e entrada manual como fallback |
| `platform-api/src/modules/integration/README.md` | Contratos e submódulos | Descrição detalhada vigente |

## Comandos, testes e riscos

- Comando de compilação: `pnpm --dir platform-api build`.
- Specs locais: nenhum arquivo `*.spec.ts` sob `modules/integration/` foi
  encontrado no inventário desta revisão.
- Riscos/lacunas: comportamento externo do IXC depende de uma conexão real; não
  foi exercitado por esta compilação estrutural.
