# Pente-fino estrutural — Etapa 0: inventário read-only

- **Data:** 2026-12-14
- **Base:** v0.13.32, commit 3538a71
- **Especialidade:** ia-studio.system-cleanup@1.0.0
**Natureza:** a Etapa 0 foi read-only. Este registro também acompanha a execução aprovada da Etapa 1, sem transformar o inventário histórico em instrução ativa.

Este inventário atualiza as evidências da [Etapa 0 histórica de 2026-09-21](historico/etapa-0-inventario-2026-09-21.md). As decisões sobre Gemini/Ollama e o provider Baileys foram executadas desde então; as conclusões antigas de reachability não devem ser aplicadas sem esta revisão.

## 1. Método e limite

Foi percorrido o grafo de imports literais a partir das entradas:

- API: platform-api/src/main.ts e platform-api/src/worker.ts;
- painel: platform-admin/src/main.jsx.

O mapa encontrou 382 arquivos-fonte na API (371 alcançáveis) e 237 no painel (228 alcançáveis). Foram excluídos da contagem de órfãos os arquivos de teste. Também foi feita uma busca lexical de exports declarados contra os arquivos-fonte e Markdown rastreados pelo Git.

O percurso considera imports/exports estáticos, imports dinâmicos com caminho literal e require literal. Ele não prova sozinho a inexistência de consumo por reflexão, comandos externos, conteúdo do banco ou páginas servidas fora deste repositório. Por isso, itens com contrato/documentação ou consumidor externo possível ficam em “confirmar”, não em “excluir”.

Na Etapa 0, o checkout não tinha `node_modules` em `platform-api` nem `platform-admin`; nenhum build, teste, gate ou smoke foi executado naquele inventário.

Durante a validação da Etapa 1, o gate S3 encontrou apenas imports internos de pages/Desenvolvedor/console/. A tela ativa é /desenvolvedor/bancada, não a superfície SaaS removida. O filtro do gate foi estreitado para ignorar somente a página e a pasta dessa bancada; os scans de plataforma-console e /console/ continuam ativos no restante do código.

## 2. Arquivos sem caminho de importação vivo

| Item | Evidência | Classificação proposta |
|---|---|---|
| platform-admin/src/components/ui/dropdown-menu.jsx, form.jsx, popover.jsx, progress.jsx, scroll-area.jsx, separator.jsx, skeleton.jsx, tabs.jsx e tooltip.jsx | Os nove arquivos não são alcançáveis de main.jsx nem têm importador na árvore do painel. São wrappers locais de UI sem uso. | **Excluídos na Etapa 1**, após aprovação do inventário; builds e gates passaram. |
| platform-api/src/modules/comm/whatsapp/template-catalog/template-actions.ts | Sem caminho de importação nem chamador de código. Porém CLAUDE.md e o comentário de schema.prisma ainda dizem que resolveButtonUrl é o resolvedor obrigatório de botões HSM. | **Não excluir ainda.** Resolver o drift do contrato HSM primeiro: conectar o fluxo real ou retirar a regra obsoleta. |

## 3. Exports sem consumidor encontrado — execução da Etapa 2

O inventário encontrou 52 exports cujo identificador só aparecia na declaração dentro dos arquivos-fonte e Markdown rastreados. Na conferência final, os 48 candidatos sem contrato externo foram pesquisados no repositório inteiro e removidos no checkpoint v0.13.34. Os nomes abaixo são mantidos como evidência histórica da decisão; isso não remove endpoints correspondentes do backend.

| Arquivo | Símbolos sem uso encontrado |
|---|---|
| platform-admin/src/lib/format.js | formatCurrency, formatLimit |
| platform-admin/src/pages/IA/ia.constants.js | RUN_STATUS, AGENT_MODELS, PERSONA_TONES, PERSONA_EMOJIS, PERSONA_BREVITY, PROVIDER_KINDS, formatUsd, formatTokens |
| platform-admin/src/pages/Integracoes/integration.constants.js | categoryLabel |
| platform-admin/src/pages/WhatsApp/whatsapp.constants.js | MESSAGING_LIMIT_LABEL |
| platform-admin/src/services/ai.js | createAgent, listAgentVersions, saveAgentVersion, publishAgent, listAgentRuns, executeAgent, getCostsSummary, listBudgets, createBudget, updateBudget, simulateCost, listCollaborations, createCollaboration, listContentReviews, reviewAgentContent, exportContentReview |
| platform-admin/src/services/automation.js | updateWorkflow, renderAutomationTemplate, markNotificationRead, markAllNotificationsRead |
| platform-admin/src/services/connectchat.js | getConnectchatAgentBinding, setConnectchatAgentBinding, previewConnectchatAgent, requestConnectchatCustomerLink, completeConnectchatCustomerLink |
| platform-admin/src/services/integrations.js | listCodexModels |
| platform-admin/src/services/isp.js | `listDispatches` removido na v0.13.34. `getPublicPayment` permanece **em confirmar** porque o serviço e a API pública continuam ativos, mas não há página ou rota `/pagar/:token` no painel deste repositório. A página pode ser hospedada fora dele. |
| platform-api/src/modules/ai/knowledge/dto/knowledge.dtos.ts | KnowledgeIdsDto |
| platform-api/src/modules/ai/memory/dto/memory.dtos.ts | WriteMemoryEntryDto |
| platform-api/src/modules/ai/providers/pricing.ts | guessKindByModel |
| platform-api/src/modules/integration/registry/providers/ixc.helpers.ts | ixcDateTime |
| platform-api/src/shared/audit/request-context.ts | getRequestActor, getRequestMeta |
| platform-api/src/shared/crypto/crypto.util.ts | isEncrypted, maskSecret |
| platform-api/src/shared/permissions.constants.ts | PermissionKey |

Os 48 exports candidatos foram removidos depois da aprovação e da busca final de callsites. Não foram removidos os itens relacionados a pagamentos ou templates enquanto a localização dos consumidores públicos e o contrato HSM não forem esclarecidos.

### Drift documental ligado a helpers

- CLAUDE.md cita isValidPhone e phoneVariants como helpers do WhatsApp; nenhum consumidor de código foi encontrado.
- CLAUDE.md e schema.prisma descrevem resolveButtonUrl como obrigatório; não há importador de código para o arquivo template-actions.ts.
- A API e a ferramenta de pagamento geram link público /pagar/:token. O painel não tem rota/página com esse caminho, embora services/isp.js ainda exporte getPublicPayment. Confirmar se a página pertence a uma aplicação externa antes de alterar qualquer parte.

Esses três casos não são “lixo” até o contrato ser reconciliado com o produto e com a instalação.

## 4. Revisão das conclusões da Etapa 0 antiga

| Conclusão antiga | Evidência atual | Decisão |
|---|---|---|
| As pastas vazias de billing, licensing, organizations, workspaces e ai/costs continuam na árvore. | Nenhuma das pastas vazias listadas foi encontrada no checkout atual. | Não há remoção a fazer. Atualizar a nota histórica. |
| services/account.js está órfão. | O arquivo não existe mais. | Já removido; não reaplicar a ação. |
| template-catalog/catalog.seed.ts está órfão. | Há imports em whatsapp-templates.repository.ts, isp-os-config.service.ts e isp-dispatch.service.ts. | **Ativo. Manter.** |
| update-provider-definition.dto.ts está órfão. | O arquivo não existe mais. | Já removido; não reaplicar a ação. |
| Gemini/Ollama e os providers WhatsApp Baileys antigos aguardam decisão. | Os arquivos dos providers Gemini/Ollama e whatsapp-baileys não estão na árvore atual; a decisão de removê-los foi registrada e executada nas versões v0.11.17–v0.11.20. | Decisão anterior continua valendo. |
| “Baileys” está fora do produto. | O motor WAHA NOWEB usa Baileys e segue documentado como caminho operacional ativo em comm/README.md. | Não confundir o motor NOWEB da WAHA com os antigos providers Baileys. Manter o motor ativo. |
| PaginaPagamento.jsx é uma tela SaaS morta. | O arquivo não existe; o backend de link de pagamento ISP ainda tem controller, serviço, ferramenta, configuração e endpoint público. | Não apagar o backend. Confirmar se a interface pública é externa ou se a rota está faltando. |
| tenant-domains ainda aponta para um arquivo ausente no catálogo ativo. | A entrada foi retirada do catálogo ativo; só consta no histórico de versões do catálogo. | Não recriar nem voltar a linha ativa. |

## 5. Documentação: manter história sem deixar instrução velha ativa

O inventário de abertura encontrou 83 arquivos Markdown rastreados e 16 destinos relativos inexistentes. Na revisão desta etapa há 88 arquivos Markdown; a checagem final confirmou que todos os links relativos resolvem.

- nove links antigos em docs/architecture/historico/2026-pre-rmme.md, preservado como narrativa histórica;
- seis links para STUDIO-WORKFLOW em docs/prompt-framework/README.md, cujo caminho relativo sobe um nível a menos; um deles também usava o nome antigo de um arquivo do Workflow;
- um link para AGENTS.md em docs/prompt-framework/especialidades/adocao-studio-ux.md; esse arquivo não existe na raiz do projeto.

| Documento | Evidência de drift | Destino proposto |
|---|---|---|
| docs/faxina/historico/auditoria-geral-2026-11-16.md | Relata estado anterior à conversão dedicada e tem propostas já concluídas ou refutadas. | Movido para o arquivo histórico e marcado como supersedido; não é backlog ativo. |
| docs/architecture/historico/2026-pre-rmme.md | Narrativa preservada, mas o título ainda dizia “LER PRIMEIRO”, reproduzia protocolo de sessão antigo e tinha nove links quebrados. | Aviso de histórico aplicado; os links foram corrigidos e o mapa antigo substituído pelo RMME atual. |
| docs/prompt-framework/README.md | Os links externos tinham caminho curto e um alvo com nome de arquivo obsoleto. | Caminhos ajustados para o checkout em `Documents/` e o link foi atualizado para `COMO-INTERAGIR-COM-O-RESPONSAVEL.md`. |
| docs/architecture/historico/architecture-lock-saas-v1.md | Registro SaaS aposentado; a Capability aceita diz que ele não tem autoridade normativa. | Movido para o histórico e linkado pelo Architecture Baseline; não governa arquitetura atual. |
| docs/architecture/historico/analise-backend-aquapark-pre-build-2026-07-02.md | Análise pré-build de 1.424 linhas, sem consumidor de produto; preserva contexto histórico único. | Movida para o arquivo histórico e marcada como estudo antigo; não apagar. |
| docs/architecture/historico/base-doc-e-portes-aquapark-2026-07-10.md | Backlog dizia que várias regras e a dívida técnica ainda precisavam ser criadas; já existem fontes canônicas. | Movido para o arquivo histórico. Regras foram reconciliadas com CLAUDE/RMME/operations; Event Bus ganhou README; pendências reais estão em DT-008/009. |
| docs/architecture/historico/spec-assistente-isp-atendimento-2026-07-12.md | A tabela chama de “novas” capacidades já implementadas; o handoff ConnectChat difere da fila WhatsApp. | Contrato vivo do módulo ISP atualizado por canal; spec arquivada com ponteiro e o estado da página pública ficou em DT-008. |
| docs/architecture/historico/spec-painel-assistente-humanizado-2026-07-09.md | Especificação antiga; `roteiro` existe no backend, mas a UI de autoria e `action_permissions` não existem no painel atual. | Spec arquivada como fotografia; o backlog remanescente de autoria foi registrado em DT-009. |
| docs/prompt-framework/historico/whatsapp-connectors-1.1.0-retired.md | Contrato `retired` fora de compatibilidade com a instalação dedicada, mas ainda ficava na pasta de especialidades selecionáveis. | Movido para `historico/`; o catálogo ativo continua sem selecioná-lo e aponta para o registro aposentado. |
| Claude outputs/etapa-0-inventario-faxina.md | Cópia de docs/faxina/etapa-0-inventario.md, com uma linha de status a menos. | **Excluída na Etapa 1**; a versão canônica fica em docs/faxina/. |
| docs/architecture/historico/auditoria-pre-s4-no-go-2026-09-21.md | Snapshot NO-GO de 2026-09-21, anterior à correção; `docs/auditoria-pre-s4.md` é a evidência final de 2026-10-02. | Movido e marcado como fotografia supersedida; a evidência anterior foi preservada. |
| Claude outputs/faxina-api-build.tgz | Snapshot compactado de build/fonte sem referência no repositório. | **Excluído na Etapa 1**; era artefato gerado, não documentação nem fonte. |

A Etapa 0 de setembro e a auditoria de novembro continuam úteis para entender as decisões da época, mas precisam de rótulo “histórico/supersedido” para não competir com código, RMME e registros atuais.

## 6. Fronteiras de canais: estado real e acoplamentos

A separação principal já existe:

- backend: comm/whatsapp, comm/connectchat e comm/attendance;
- painel: páginas WhatsApp e ConnectChat separadas, com páginas Conversas como hub;
- conexões e serviços específicos continuam em whatsapp.js e connectchat.js.

Não recomendo renomear comm para chat nem criar uma pasta channels vazia só por antecipação. comm é o guarda-chuva correto para WhatsApp, ConnectChat, e-mail e canais futuros; cada canal pode continuar como irmão e o atendimento compartilhado pode ficar neutro.

Há quatro cruzamentos concretos para a próxima fatia estrutural:

1. `pages/WhatsApp/TransferModal.jsx` é usado tanto por WhatsApp quanto ConnectChat. Ele busca usuários, filas e equipes compartilhadas por meio de `services/whatsapp.js`, embora os endpoints sejam `/comm/attendance/*`.
2. `pages/Conversas/Hub.jsx` importa `formatPhoneOrId` e `contactInitials` de `pages/WhatsApp/whatsapp.constants.js`, mesmo sendo helpers também usados para ConnectChat.
3. `AudioPlayer` está em `pages/WhatsApp/` mas é importado pelo ConnectChat.
4. O comentário de `comm.module.ts` e o título/introdução de `comm/README.md` chamam o módulo de “Comunicação WhatsApp”, embora ele registre também ConnectChat, e-mail e atendimento.

Refatoração coesa proposta: pôr o modal compartilhado em `pages/Conversas/`, mover consultas de equipes/filas/usuários para `services/attendance.js`, colocar formatação de contato em helper neutro e mover o player de áudio compartilhado. Manter envio, templates, números e sessão em cada serviço/canal. Atualizar READMEs e RMME na mesma mudança.

## 7. Arquivos grandes restantes: candidatos a revisão por responsabilidade

Tamanho é um sinal para inspeção, não critério suficiente para separar. Os arquivos abaixo seguem ativos e não são itens de exclusão.

| Área | Arquivo | Linhas | Direção da revisão |
|---|---|---:|---|
| API | integration/registry/providers/ixc.provider.ts | 1148 | Há grupos claros de cliente/acesso, financeiro, conectividade/histórico e ordens de serviço. Planejar extração por domínio mantendo IProvider como fachada; fazer em slices testáveis. |
| API | ai/connectchat/connectchat-auto-responder.service.ts | 651 | Avaliar fronteiras entre polling/cursor, progresso de vínculo e composição/envio de respostas; manter o serviço como orquestrador se essas partes forem separadas. |
| Painel | Automacao/FluxoCanvas.jsx | 787 | Revisar componentes locais do canvas e configuração do grafo; não extrair o estado central sem necessidade. |
| Painel | ISP/IncidenteEditor.jsx | 639 | Separar tabs/partes de formulário somente quando cada uma tiver fronteira e estado próprios. |
| Painel | ISP/AberturaChamado.jsx | 571 | Mapear responsabilidades; o tamanho sozinho não diz que há componentes independentes. |
| Painel | Automacao/FluxoEditor.jsx | 562 | Revisar o modal de catálogo e a edição do fluxo como fronteiras separadas. |
| Painel | ConnectChat/Conversas.jsx | 552 | Separar anexos/visualização se a UI compartilhada justificar; manter comportamento do canal ConnectChat isolado. |

Numeros.jsx está em 516 linhas após a extração dos três modais na v0.13.32. O corpo da página mantém os estados compartilhados; não está classificado como split mecânico. isp-tools.ts ficou com 102 linhas após o split por ferramenta. O IxcProvider, ao contrário, ainda é o maior backend e pede uma frente própria depois da revisão do contrato de extração.

## 8. Próximos gates

1. **Etapa 1 — concluída no checkpoint v0.13.33:** os nove wrappers locais sem consumidores, a cópia de inventário e o snapshot compactado foram removidos. `platform-api` e `platform-admin` compilaram; os quatro gates passaram; o smoke HTTP do painel está registrado no change record.
2. **Etapa 2 — concluída no checkpoint v0.13.34:** 48 exports removidos após a busca final no repositório; DTOs e imports órfãos incluídos; contratos de pagamento/HSM preservados.
3. **Etapa 3 — concluída na v0.13.35:** documentos supersedidos movidos para arquivos temáticos, links e instruções antigas corrigidos, e pendências reais transferidas para records/dívida técnica.
4. **Etapa 4 — próxima versão própria:** reorganizar os cruzamentos compartilhados entre canais, sem alterar rotas, endpoints ou payloads.
5. Numeros e transporte/helpers IXC tiveram extrações em v0.13.32; qualquer split adicional dos arquivos grandes restantes exige revisão de responsabilidade e validação própria, não decisão por linhas.

Os itens excluídos na Etapa 1 foram expressamente autorizados pelo proprietário. Os motores dormentes do inventário antigo já têm decisão do proprietário e permanecem removidos; o WAHA NOWEB continua ativo. A etapa documental v0.13.35 foi verificada: 87 arquivos Markdown sem links quebrados, builds da API e do painel, quatro gates S1–S4 e smoke HTTP de `/`, `/conversas` e 78 assets JS/CSS com resposta 200.
