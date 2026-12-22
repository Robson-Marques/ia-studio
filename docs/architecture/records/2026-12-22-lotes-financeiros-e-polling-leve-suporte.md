---
record_id: record.lotes-financeiros-e-polling-leve-suporte
type: change-record
status: completed
created_at: 2026-12-22
updated_at: 2026-12-22
contract: workflow.system-change-base@2.1.0
policy_refs:
  - workflow.structural-documentation@1.0.0
  - workflow.software-delivery-contract@1.0.0
rmme: docs/architecture/index.md
module: docs/architecture/modules/isp.md
capability: docs/capabilities/ixc-monthly-support-report.md
---

# Lotes financeiros e polling leve da análise de suporte

## Contexto e evidência

Uma análise nova permaneceu na etapa financeira, em 73,7%, no cliente 2/32.
As capturas mostram que a tela consultava `GET /isp/support-analysis/:id` e
recebia HTTP 502 do Nginx. Esse endpoint devolve a evidência JSON inteira; a UI
repetia a leitura a cada quatro segundos durante a execução, embora só precisasse
de status, etapa, progresso e data da última atualização. Em paralelo, a coleta
financeira fazia uma leitura paginada de `cliente_contrato` e outra de
`fn_areceber` por cliente, multiplicando as viagens ao IXC pelo número de
clientes elegíveis.

## Decisão

- Consultar os clientes elegíveis por conexão em lotes de até oito IDs com o
  operador IXC `IN`, que já é usado pelo coletor para outros lotes de IDs.
- Paginá-los separadamente em `cliente_contrato` e `fn_areceber`, preservando
  os filtros de títulos abertos. Validar que toda linha retorna um dos IDs
  solicitados e reconstruir os mesmos objetos financeiros individuais por
  cliente antes de persistir.
- Persistir os resultados por lote; clientes completos de execuções anteriores
  são mantidos e não entram em lote novo. Limitações e registros continuam
  associados ao cliente original, com os IDs reais.
- Usar `GET /isp/support-analysis` para o polling de status, progresso e
  `updated_at`. Carregar o JSON completo apenas quando o usuário solicita
  exportação. O endpoint de continuação passa a devolver resumo, não a evidência
  inteira.

## Limites

O lote muda a forma de transporte, não o JSON v5, os critérios de títulos
abertos ou os dados financeiros por cliente. As páginas seguem o limite de
200.000 registros por cliente e continuam sendo verificadas por ID. A tela não
reconstrói os dados IXC; exibe o ponto que o worker salvou. O 502 observado foi
registrado na interface; esta máquina não tem acesso aos logs de Nginx, worker
ou IXC da instalação para atribuir a queda remota a uma causa de infraestrutura.

## Fontes autoritativas

- `platform-api/src/modules/isp/support-analysis/support-analysis.financial-reader.ts`:
  leitura em lote, paginação, validação e distribuição por cliente.
- `platform-api/src/modules/isp/support-analysis/support-analysis.service.ts`:
  checkpoint por cliente, progresso e persistência por lote.
- `platform-api/src/modules/isp/support-analysis/support-analysis.repository.ts`:
  seleção resumida usada para polling e resposta de continuação.
- `platform-admin/src/pages/ISP/AnaliseSuporte.jsx`: polling leve; download
  busca a evidência completa sob demanda.

## Verificação e entrega

- Build de produção da API NestJS: aprovado por chamada direta ao Nest CLI
  instalado. O wrapper `pnpm run build` tentou executar o `postinstall` local e
  foi bloqueado pela política de scripts ignorados do pnpm.
- Build de produção do painel Vite: aprovado.
- `git diff --check`: aprovado.
- Testes automatizados e consulta real ao IXC não executados.
- Release prevista: v0.13.66.
