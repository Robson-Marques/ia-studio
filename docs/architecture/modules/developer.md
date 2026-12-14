---
schema: prompt-framework/v1
id: ia-studio.module.developer
type: module-record
status: active
policy_refs:
  - workflow.structural-documentation@1.0.0
  - project.source-of-truth
updated_at: 2026-12-14
---

# Módulo Developer

## Responsabilidade e limite

Gerencia API Keys locais e a Public API versionada da instalação. A fachada
pública autentica por API Key e não expõe controllers internos autenticados por
JWT.

## Entradas e saídas

- Entradas: chamadas administrativas locais e clientes com API Key.
- Saídas: credenciais apresentadas uma única vez, metadados e respostas públicas
  versionadas.

## Dependências e consumidores

- Dependências: `core/` para ACL/auditoria e persistência local.
- Consumidores: painel Developer Center e integrações externas autorizadas.

## Contratos, invariantes e dados

- Contrato detalhado: [README Developer](../../../platform-api/src/modules/developer/README.md).
- Segredo da API Key é devolvido uma única vez; persistência guarda hash e
  prefixo. Revogar muda estado e não apaga o registro.
- Controllers internos não são publicados por esta superfície.

## Arquivos-fonte autoritativos

| Caminho | Responsabilidade curta | Autoridade |
|---|---|---|
| `platform-api/src/modules/developer/developer.module.ts` | Composição e exports | Grafo de providers ativos |
| `platform-api/src/modules/developer/README.md` | Contrato da Public API e API Keys | Descrição detalhada vigente |
| `platform-api/src/modules/developer/` | Controllers, guards e persistência do domínio | Implementação da API versionada |

## Comandos, testes e riscos

- Comando de compilação: `pnpm --dir platform-api build`.
- Specs locais: nenhum arquivo `*.spec.ts` sob `modules/developer/` foi
  encontrado no inventário desta revisão.
- Riscos/lacunas: escopos públicos são grant explícito; novos recursos precisam
  entrar sob `/api/v1/public` e passar pelo guard de API Key.
