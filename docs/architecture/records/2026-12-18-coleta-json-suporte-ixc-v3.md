---
record_id: record.coleta-json-suporte-ixc-v3
type: change-record
status: completed
created_at: 2026-12-18
updated_at: 2026-12-18
contract: workflow.system-change-base@2.1.0
policy_refs:
  - workflow.structural-documentation@1.0.0
  - workflow.software-delivery-contract@1.0.0
rmme: docs/architecture/index.md
---

# Coleta IXC de suporte em JSON v3

> Este record registra o contrato da coleta/exportação publicado em v0.13.51.
> A v0.13.52 restaura conexão/modelo/esforço e uma análise Markdown separada;
> o JSON v3 e seu exportador permanecem inalterados. O estado atual da barra e
> da etapa de IA está em
> [`2026-12-18-controles-ia-suporte-json-preservado.md`](2026-12-18-controles-ia-suporte-json-preservado.md).

## Objetivo

Entregar uma extração mensal fiel de O.S. do IXC para análise externa. A tela
deve iniciar, acompanhar, continuar, selecionar, baixar e apagar execuções sem
gerar uma análise interna ou duplicar o conteúdo do arquivo na página.

## Decisões e comportamento

- A fonte principal é `su_oss_chamado`, precedida do catálogo `su_oss_assunto`.
  A coleta consulta separadamente os campos de data e o status atual `A`. Datas,
  status e mensagens permanecem evidências de origem; não se infere causa,
  resultado, classificação, reincidência, duplicidade ou reabertura.
- A saída é um único JSON `newnet-ixc-support-collection/3.0`, com IDs reais e
  valores originais retornados em `campos_originais`, exceto credenciais.
  Campos presentes, vazios e não retornados são distinguidos. O mês parcial,
  totais, filtros, erros, históricos, vínculos e limitações são explícitos.
- Cada O.S. principal consulta os 60 dias anteriores à abertura e O.S.
  posteriores até o fim da data local da coleta, por ID do cliente e todos os
  assuntos. Registros históricos únicos e relações principal/histórica são
  seções separadas, sem alterar os totais do assunto escolhido.
- O cadastro estrutural `id_cliente = 2` é preservado. Quando o operador limita
  a coleta a um assunto, uma consulta adicional busca esse cadastro nos demais
  assuntos do período; registros já exportados como principais ou históricos
  são referenciados para evitar duplicação entre seções.
- A paginação de 500 registros, o limite por filtro, ordenação, linhas
  consultadas e deduplicadas são expostos no JSON. Como o envelope IXC não
  informa páginas totais, nenhuma contagem de página é estimada. A duração
  abertura/encerramento é exportada com datas originais, precisão, dias, horas,
  minutos e exceções auditáveis.
- Checkpoints persistem a coleta concluída de cada assunto. Se uma execução
  falhar, **Continuar** confere o catálogo e retoma do último assunto salvo; se
  a fonte mudou, descarta o checkpoint incompatível e reinicia com estado
  observável. A evidência completa salva pode ser finalizada sem nova consulta.
- A tela mantém a seleção de mês/escopo, progresso percentual aproximado, lista
  responsiva, download JSON e lixeira com confirmação para estados terminais.
  Não oferece Markdown, PDF, resumo interno, IA, modelo/esforço nem coleta
  financeira.
- Execuções em schemas anteriores continuam acessíveis, mas a exportação
  registra o schema de origem e marca a cobertura como incompleta; não simula
  que o registro antigo contém os campos originais do v3.

## Limites da origem

A collection disponibilizada documenta leitura de assuntos e O.S., mas não
documenta uma fonte autorizada para a sequência integral de mensagens da aba de
interações, transições de status nem catálogo de diagnósticos. As mensagens e
respostas atuais, códigos de diagnóstico existentes e todos os demais campos
retornados são preservados; lacunas ficam no JSON. Nenhuma consulta ao IXC real
foi executada neste checkout.

## Arquivos e documentação

- Backend: leitor, histórico, helpers, sanitizer, tipos, compatibilidade,
  service, DTO e controller de `platform-api/src/modules/isp/support-analysis/`.
- Painel: `AnaliseSuporte.jsx`, `SupportAnalysisHistory.jsx` e
  `support-analysis.export.js`; removida a exportação Markdown e a chamada de
  reanálise de IA do cliente de API.
- Contrato normativo: `docs/capabilities/ixc-monthly-support-report.md`.
- Dicionário: `docs/capabilities/ixc-monthly-support-report-data-dictionary.md`.
- Exemplo estrutural v3: `docs/examples/isp-support-analysis-v3.example.json`.
- README do módulo ISP, README do painel, glossário e RMME atualizados.
- Records antigos de relatório IA/Markdown marcados como `superseded` e
  apontados para esta decisão. O record de lixeira/progresso continua válido.

## Verificação e entrega

- Build de produção do backend NestJS: passou.
- Build de produção do painel Vite: passou.
- `git diff --check`: executado antes da entrega.
- Testes automatizados não foram executados nesta mudança.
- Sem acesso à conexão IXC da instalação neste checkout; filtros e paginação
  ainda precisam de conferência operacional durante a primeira execução real.
