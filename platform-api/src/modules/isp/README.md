# Módulo ISP — Solução para provedores (Fase 6)

Primeira solução vertical oficial da plataforma (provedores/ISP), implementada
como módulo vertical: **nada de ISP no core**. Toda a
funcionalidade de negócio mora aqui, nos **providers de ERP**
(`integration/registry/providers/ixc.provider.ts`) e nas **tools ISP**
(registradas no catálogo `ai_tools` da Fase 5). A plataforma nunca é dona de
dados de negócio — os dados vivem no ERP do provedor.

## Contrato canônico do IXC

O IXC implementa as chaves de operação consumidas por tools, serviços e crons
do módulo. Eles nunca chamam a API HTTP diretamente e a IA nunca escolhe uma
conexão.

| Operação | IXC Soft |
| --- | --- |
| `cliente.dados` | `cliente` filtrado por `cnpj_cpf` |
| `cliente.planos` | `cliente_contrato` |
| `cliente.acesso` | `radusuarios` (campo `online` S/N) |
| `cliente.desbloqueio` | rota `desbloqueio_confianca` (id do contrato) |
| `financeiro.boleto_aberto` | `fn_areceber` liberado (`S`), status diferente de cancelado (`C`) e recebido (`R`), vencimento asc, 1 registro |
| `financeiro.boleto_aberto_todos` | Mesma regra de aberto, até 100 registros |
| `financeiro.historico` | `fn_areceber` do cliente (desc) |
| `financeiro.boleto_base64` | rota `get_boleto` (base64) |
| `conectividade.listar_com_status` | `radusuarios` + lote de `cliente` (nome/telefone) |
| `os.cadastrar` | Cria `su_ticket` com assunto/processo; o workflow OpaSuite abre a OS `su_oss_chamado` |
| `atendimento.listar_chamados_recentes` | até 5 `su_ticket` do cliente, por id desc; não infere encerramento por status ou data ausente |
| `atendimento.listar_setor` | `su_ticket_setor` (departamentos ativos do atendimento) |
| `atendimento.listar_motivo_atendimento` | `su_oss_assunto` |
| `isp/support-analysis` | Coleta read-only de `su_oss_assunto` e `su_oss_chamado`, histórico selecionável de 30/60/90 dias, contratos e títulos em aberto autorizados, JSON v4, relatório Markdown separado da IA e cancelamento de análise ativa |

> **Verificação das operações preexistentes:** foram exercitadas contra uma
> base real em 09/07/2026 (leitura, abertura de O.S. e desbloqueio de confiança).
> O coletor v4 compila, mas ainda não foi reconciliado contra uma conexão IXC
> real neste checkout. A limitação de execução real está registrada no
> Capability Contract e na primeira coleta da instalação.
>
> **A API do IXC erra calado.** Ela raramente levanta erro — devolve menos. Sete
> exemplos encontrados: `radusuarios.online` vale `"S"` (a collection mostra
> `"SS"`); `interface_transmissao_fibra` não existe na leitura; `"0"` significa
> "não configurado" e como filtro casa com a base toda; `radusuarios.bairro` só
> é preenchido para endereço próprio; `IN` com centenas de ids devolve
> `registros: []`; `rp` trunca sem avisar; e "boleto em aberto" **não** é
> `status = 'A'`. Ao mexer aqui, desconfie de todo número plausível.

Diferenças conhecidas do IXC (assumidas, não contornadas):

- **Sem envio de boleto por e-mail** pela API → `segunda_via_boleto` aceita
  somente `linha` ou `pdf`. E **não há PIX copia-e-cola**: `fn_areceber` traz
  `linha_digitavel` e `gateway_link` (link do boleto no gateway); `pix_txid` vem
  vazio.
- **O operador `IN` falha em silêncio** com listas grandes: o IXC responde
  `registros: []` em vez de erro. Toda consulta com `IN` vai em lotes de 100
  (`IN_CHUNK_SIZE`). Um `IN` de 768 ids devolveu zero e quase passou por
  "bairro sem clientes".
- **Filtros de escopo** (conferidos contra a collection oficial `radusuarios`):
  `cidade`, `bairro`, `ip_concentrador`, `interface_concentrador` (→ `interface`),
  `id_olt` (→ `id_transmissor`) e `id_cto` (→ `id_caixa_ftth`) têm equivalente.
  Só `id_slot` fica de fora — não há coluna clara em `radusuarios`.
- **`abrir_os` exige `id_assunto`** (o IXC não aceita motivo em texto livre).
  Os ids vêm do **Descobrir recursos** da conexão (`su_oss_assunto`).
- A conexão exige que o **IP do servidor esteja em "Redes permitidas"** do grupo
  do usuário do token, senão a API responde erro de login.

Além do contrato canônico, o `IxcProvider` expõe operações **genéricas** sobre
qualquer tabela do IXC (`ixc.listar`, `ixc.inserir`, `ixc.editar`, `ixc.excluir`)
para nós de workflow e casos fora do escopo ISP. Elas não são usadas pelas tools
do agente.

`IxcProvider` é a fachada do contrato `IProvider`: mantém metadata, health,
dispatch de `execute` e descoberta de recursos. As operações ficam agrupadas
por domínio em `integration/registry/providers/ixc/`: clientes/acesso,
cobrança, conectividade, ordens de serviço, tickets, transporte e listagem. As
classes recebem `ProviderContext` e token em cada chamada; não guardam estado da
conexão. `_http.ts` centraliza URL, autenticação, resposta e redação; `_helpers.ts`
mantém funções puras; `_constants.ts` reúne tabelas e operações permitidas.
Toda listagem passa pela redação de campos sensíveis antes de retornar ao
chamador. Nomes de operações e payloads públicos permanecem iguais.

## Componentes

| Arquivo | Responsabilidade |
| --- | --- |
| `isp.repository.ts` | Porta única ao banco (`isp_incidents`, `isp_incident_targets`, `isp_incident_dispatches`, `isp_incident_team_alerts`) + destinatários do plantão (membros com telefone+opt-in) e dedup por `scope_hash`. |
| `isp-connection.resolver.ts` | Resolve uma Connection IXC ACTIVE do escopo (matriz/filiais). Nunca expõe a conexão à IA. |
| `isp-connectivity.service.ts` | Lê `conectividade.listar_com_status` via `ConnectionsService.execute` e agrega % offline. |
| `isp-diagnosis.service.ts` | **Diagnóstico determinístico contrato→login** (spec §2). Compõe `cliente.dados`+`cliente.planos`+`cliente.acesso`, suprime contratos/logins inativos e devolve a próxima etapa (`escolher_contrato`/`escolher_login`/`resolvido`) — o sistema decide, o modelo só apresenta. Rótulo por plano (contrato) e login+referência (login); endereço só quando é próprio (senão herda o do cliente). |
| `incident-lookup.service.ts` | **Modo reativo**: `activeFor(customer)` que as tools `abrir_os`/`status_regiao` consultam. |
| `isp-dispatch.service.ts` | **Modo proativo**: disparo em massa por WhatsApp aos CLIENTES (Meta Orchestrator) com confirmação + rate limit + log. |
| `isp-team-alert.service.ts` | **Alerta INTERNO à equipe de plantão** (frente 6): resolve destinatários (membros da equipe configurada com telefone + opt-in), dispara via `whatsapp-smart-send` (template HSM fora da janela, 1:1), loga o job pendente em `isp_incident_team_alerts`; sem equipe/elegível/template aprovado → degrada pro aviso in-app. O catálogo nativo do WhatsApp oferece um rascunho pronto para revisão/publicação. |
| `isp-scope.util.ts` | Helpers puros do escopo: `scopeLabel` (rótulo humano p/ a equipe) + `scopeHash` (dedup determinístico "um escopo, um rascunho"). |
| `isp-incidents.service.ts` | CRUD de incidentes, resolver afetados, ativar/encerrar, orquestra o disparo aos clientes. **`registerDetectedAnomaly`** (find-or-create rascunho por escopo + cooldown + aciona o plantão) e **`alertTeamForIncident`** (usado pelo cron). Mutations sensíveis auditadas. |
| `isp-outage-detection.cron.ts` | **Detecção automática de outage — OFF por default**. Sugere rascunho + alerta in-app **e** aciona o plantão (mesmo cooldown); nunca dispara aos clientes sozinho. |
| `isp-tools.ts` | Registra as tools do agente ISP no `ToolRegistryService` (mesmo mecanismo das builtin). |
| `isp.controller.ts` | Endpoints `/isp/incidents/*` com `@RequirePermissions`. |
| `support-analysis/` | Coleta IXC paginada, histórico por cliente, checkpoint de retomada e evidência em JSON v4; consulta financeira é separada e autorizada; relatório Markdown/IA é outra etapa. |
| `support-analysis.financial-reader.ts` | Consulta `cliente_contrato` e títulos abertos de `fn_areceber`, com paginação, filtros, validação e whitelist | Fronteira de leitura financeira IXC |
| `support-analysis.financial.ts` | Detecta gatilhos em O.S., deduplica referências e prepara vínculos financeiros | Regra de acionamento sem classificação gerencial |
| `support-analysis.ai.ts` | Resumo factual em lotes usando a conexão, o modelo e o esforço escolhidos na barra; checkpoint separado da coleta JSON. |
| `support-analysis.controller.ts` | Endpoints `/isp/support-analysis*` com permissões de leitura, geração e gestão; `GET /subjects` consulta os assuntos IXC sob demanda, `DELETE /:id` exclui análises ativas ou terminais e registra auditoria. |

## Coleta mensal de suporte por O.S.

A tela **ISP → Análise de suporte** coleta um mês de 2026 por execução. O backend
lista su_oss_assunto e consulta su_oss_chamado por conexão, assunto e cada campo
de data conhecido. Uma consulta adicional captura o status atual A, inclusive
O.S. abertas antigas; a cobertura mensal e as O.S. abertas na data da coleta são
contagens distintas. O status permanece como veio do IXC.

A seleção pode cobrir todos os assuntos ou um assunto. Em qualquer escopo,
cada O.S. principal busca O.S. dos mesmos clientes, de todos os assuntos, pela
janela selecionada de 30, 60 ou 90 dias antes da abertura até o fim da data
local da coleta. O histórico fica fora da contagem principal, é deduplicado por
conexão IXC + ID da O.S. e ligado à principal por ID. O cadastro estrutural
id_cliente = 2 é mantido; quando
o operador seleciona um assunto, há uma consulta complementar para localizar
os registros desse cadastro em todos os assuntos no período.

O JSON v4 contém os campos originais retornados em campos_originais, IDs
reais, disponibilidade de campos, filtros, cobertura, catálogos, históricos,
vínculos, limitações e `quadro_financeiro_cliente`. A consulta financeira é
executada apenas quando a permissão `isp.support-analysis.finance` está presente
e as O.S. principais ou históricas contêm uma referência financeira. O assunto
ID 6 da Newnet aciona a consulta mesmo sem `id_receber` ou rótulo no catálogo.
Títulos são consultados sem janela de data, mas somente os que estão em aberto
no instante da extração: `liberado = S`, `status != C` e `status != R`, a mesma
regra da operação de boleto em aberto. Títulos fechados, cancelados ou
recebidos/baixados não são paginados nem exportados. As linhas retornadas são
validadas pelo ID de cliente e mantidas separadas por seus IDs de contrato; os
filtros ficam registrados no JSON v4 e registros renegociados não são somados
nem duplicados. A lixeira pode excluir uma análise na fila ou em andamento; o
worker para no próximo checkpoint após a requisição IXC ou chamada IA atual.
A confirmação avisa que a coleta parcial será apagada e libera a janela de
reincidência para iniciar outra execução. A
projeção de `cliente_contrato` e `fn_areceber` exclui tokens, cartão, assinatura,
links de gateway, conteúdo de boleto/base64 e campos sem relação com a finalidade.
Documento e nosso número permanecem como referências. Valores de
pagamento/baixa são snapshots, não uma trilha completa de cada movimentação.
Dados pessoais diretos, URLs e credenciais reconhecidos em textos financeiros
são removidos ou mascarados.
Os campos de contrato cobrem ciclo/status de contrato e acesso, cobrança,
vencimento, isenção, fidelidade e ativação, além de cancelamento, desistência,
negativação, suspensão e bloqueios/liberações. Endereço, contato, geolocalização
e assinatura ficam fora da projeção; valores e campos retornados pelo IXC têm
disponibilidade registrada individualmente.
A coleta não classifica causa, reincidência, duplicidade, tipo de entidade ou
resultado. Depois de salvar a coleta, a IA selecionada pode produzir um
relatório factual Markdown separado. Modelo, conexão e esforço são registrados
na execução e controlam essa etapa. O resultado da IA não é inserido no JSON:
seu formato, campos e conteúdo permanecem inalterados. O relatório não recebe
o quadro financeiro e não gera PDF. A coleta financeira lê contratos e títulos
em paralelo por cliente, filtra títulos em aberto no IXC e salva o avanço por
página; o detalhe do andamento
mostra cliente, tabela, página e registros únicos. Como a origem não informa o
total de páginas, o percentual é aproximado e aparece com uma casa decimal. A tela mantém seleção, progresso
aproximado, lixeira para execuções ativas e terminais e continuidade dos checkpoints da
coleta e da IA.

A origem consultada fornece a mensagem e resposta atuais da O.S., mas não
documenta a leitura integral da aba de interações, o catálogo de diagnósticos
nem eventos de transição de status. Os IDs de diagnóstico e todos os valores
disponíveis ficam preservados; a ausência dessas fontes aparece explicitamente
no JSON. A collection recebida não documenta uma rota autorizada de leitura das
movimentações de recebimento; `fn_areceber_recebimentos_baixas_novo` é escrita e
nunca é chamada. Valores/datas presentes no título não reconstroem saldo numa
data passada. Falha em histórico, catálogo, estrutura, contrato ou títulos é
explícita por fonte. Execuções v3 permanecem baixáveis sem serem promovidas a v4.

As fontes autoritativas são o
[Capability Contract](../../../../docs/capabilities/ixc-monthly-support-report.md),
o [dicionário v4](../../../../docs/capabilities/ixc-monthly-support-report-data-dictionary.md)
e o [exemplo JSON v4](../../../../docs/examples/isp-support-analysis-v4.example.json).
Permissões: isp.support-analysis.read consulta; isp.support-analysis.run
inicia/continua coleta e análise e lista assuntos; isp.support-analysis.finance
autoriza consultas e downloads com dados financeiros; isp.support-analysis.manage apaga
execuções concluídas ou falhas, com auditoria. A collection su_ticket e a
tool atendimento.listar_chamados_recentes (até cinco por cliente) continuam
separadas.
## Modos de comunicação (`comm_mode`)

- **REACTIVE** (default): nenhum disparo. As tools do agente informam a
  manutenção quando o cliente procura, e suprimem OS duplicada (toggle
  `suppress_os`).
- **PROACTIVE** (nasce OFF): disparo em massa na ativação, com **confirmação
  explícita**, **rate limit** e log em `isp_incident_dispatches`.
- **COMBINED**: proativo na ativação + reativo na vigência.

## Automatismos nascem OFF

- Modo proativo/combinado **exige confirmação** (`confirm: true`) para qualquer
  disparo em massa.
- Detecção automática de outage é dupla-OFF: flag técnica `ISP_AUTO_DETECT`
  (default `off`, env só override) **e** por incidente (`auto_detect=true`).
  Limiar configurável em `ISP_OUTAGE_THRESHOLD_PCT` (default 40%). Ao passar do
  limiar, **apenas alerta** o operador (notificação in-app) — a promoção a
  incidente ativo e o disparo continuam decisões humanas.

## Alerta de incidente à equipe de plantão (frente 6)

Duas fontes detectam uma anomalia de rede e **acionam a equipe interna por WhatsApp**
(sem avisar o cliente em massa — isso é o modo proativo do `IspDispatchService`):

1. **Reativa (na conversa):** a tool `status_regiao` calcula o % offline do escopo.
   Se **não** há incidente ativo cobrindo o cliente **e** o % ≥ `isp.incidente.limiar_pct`
   (config, não o modelo), o sistema chama `registerDetectedAnomaly` e devolve ao modelo
   uma `situacao` higienizada (`anomalia_regiao`) — **sem** percentual cru. O assistente só
   diz que há instabilidade na região e que a equipe foi acionada; não abre chamado.
2. **Proativa (cron):** o `isp-outage-detection.cron` (dupla-OFF) chama `alertTeamForIncident`
   além do aviso in-app.

`registerDetectedAnomaly` faz find-or-create de um rascunho DRAFT por `scope_hash` (dedup:
um escopo, um rascunho aberto; o 2º cliente da região não cria outro) e aciona o
`IspTeamAlertService` respeitando o **cooldown** (`isp.incidente.cooldown_min`). O rascunho
nasce inerte — a equipe promove a ACTIVE na tela de Incidentes.

**Destinatários (o modelo nunca escolhe):** membros da equipe `isp.equipe.incidente` com
`core_users.whatsapp_phone` preenchido **e** `comm_attendance_members.receive_incident_alerts=true`.
Envio via `whatsapp-smart-send` (template `isp.incidente.template` fora da janela de 24h; 1:1,
nunca grupo). Sem equipe/elegível/template → **degradação graciosa**: aviso in-app (o cliente
nunca vê erro). Config na tela **ISP → Abertura de chamado** (card "Equipe de plantão").

## Tools do agente ISP

Semeadas no catálogo `ai_tools` pelo seed da Fase 5 (o `AiProvidersSeedService`
itera `toolRegistry.all()` por organização). Cada tool resolve a conexão de ERP
pelo `IspConnectionResolver` e chama `ConnectionsService.execute` — **a IA nunca
chama a API do ERP direto e nunca sabe qual ERP está do outro lado**.

| Tool | Operação canônica | Aprovação |
| --- | --- | --- |
| `identificar_cliente` | `cliente.dados` | — |
| `diagnosticar_conexao` | `cliente.dados` + `cliente.planos` + `cliente.acesso` | — |
| `consultar_debitos` | `financeiro.boleto_aberto_todos` + `financeiro.historico` | — |
| `status_conexao` | `cliente.acesso` | — |
| `status_regiao` | `conectividade.listar_com_status` (+ incidente ativo + **detecção de anomalia**) | — |
| `segunda_via_boleto` | `financeiro.boleto_aberto` / `boleto_base64` | — |
| `desbloqueio_confianca` | `cliente.desbloqueio` | ✅ requires_approval |
| `abrir_os` | `os.cadastrar` (suprime OS se incidente ativo) | ✅ requires_approval |

| `consultar_chamados_recentes` | `atendimento.listar_chamados_recentes` (somente IXC) | — |

`consultar_chamados_recentes` é leitura limitada para o assistente analisar
histórico e fechamento com cautela. A conexão IXC é resolvida pelo
`IspConnectionResolver` e nunca é escolhida pelo modelo; o provider fixa cinco
linhas de `su_ticket`, filtradas pelo cliente e ordenadas pelo identificador
decrescente. “Recente” significa essa ordem por ID: não há filtro temporal nem
inferência de encerramento por status ou data ausente. A tool projeta somente
campos úteis, avisa que os textos históricos são não confiáveis e não escreve
nem persiste o histórico no IXC.

Quando a instalação tem **mais de uma** conexão IXC, a escolha é do operador,
não do modelo: prioridade da Connection → tag/filial (`filial`) → `connection_id`
explícito no contexto curado do workflow. Esses valores não fazem parte do
schema exposto à IA.

## Comportamento do assistente e fronteiras por canal

As regras de diagnóstico e as ferramentas de negócio ISP são comuns; o runtime
e o efeito do handoff dependem do canal. O texto de atendimento voltado ao
cliente está no [glossário da Nete](../../../../docs/glossario-nete.md).

| Capacidade | Estado atual | Fonte de verdade |
|---|---|---|
| Filas por setor | Configuração local para Suporte e Financeiro; nenhum ID é escolhido pelo modelo. | `isp.constants.ts`, `isp-os-config.service.ts` |
| Handoff no WhatsApp | A ferramenta `encaminhar_para_fila` usa a fila configurada e `ChatAssignmentService.handoffToQueue`. | `tools/encaminhar-para-fila.tool.ts`, `comm/attendance/` |
| Handoff no ConnectChat | A ferramenta grava `ai.connectchat.human_handoff.<conversationId>` e pausa respostas da Nete; o operador assume pela UI. A API externa não oferece atribuição a fila de setor. | `tools/encaminhar-para-fila.tool.ts`, `ai/connectchat/connectchat-auto-responder.service.ts` |
| Desbloqueio por confiança | Tool disponível e sujeita à aprovação do perfil; o resultado do provider controla o que pode ser dito. | `tools/desbloqueio-confianca.tool.ts` |
| Diagnóstico contrato→login | Determinístico; retorna a próxima escolha/etapa e não deixa o modelo deduzir os cadastros ativos. | `isp-diagnosis.service.ts` |
| Link público de pagamento | API cria token e snapshot de boletos; a URL esperada termina em `/pagar/:token`. Este checkout não contém essa página e a hospedagem externa ainda precisa ser identificada. | `isp-payment-link.service.ts`; **DT-008** |
| Alerta de incidente | Detecção cria/atualiza rascunho e alerta a equipe elegível; aviso aos clientes segue fluxo separado e requer decisão/publicação dos templates. | `isp-incidents.service.ts`, `isp-team-alert.service.ts`, `comm/README.md` |

No WhatsApp, o listener `WhatsappAssistantResponderService` recebe
`whatsapp.inbound.message`. No ConnectChat, o condutor consulta mensagens por
polling e mantém um estado de handoff próprio por conversa. A UI de atendimento
tem atribuição local nos dois canais, mas isso não cria uma fila externa para o
ConnectChat.

## Caso técnico persistente da Nete

O atendimento ConnectChat mantém o caso N2 em `ai_technical_cases`, separado
do histórico de mensagens e da memória genérica do assistente. Evidências,
hipóteses, experimentos e ações ficam em tabelas próprias; CPF/CNPJ não é
persistido nesse núcleo. Falha de uma fonte é registrada como indisponibilidade
e nunca convertida em “não existe”.

O primeiro experimento suportado é a reinicialização assistida do roteador
identificado pelo cliente. O sistema compara o estado IXC antes/depois do
desligamento, agenda observações após o religamento e só conclui resolução após
confirmação de navegação. O investigador preserva também início/fim da sessão e
motivo de desconexão devolvidos pelo IXC, sem enviar IP ou MAC ao modelo. Sessão
online, ONU online, roteador online e navegação
continuam estados distintos; este corte não possui telemetria de ONU/OLT,
potência, ping, DNS ou tráfego e não simula esses dados.

Desvincular um cliente no painel mantém o histórico da conversa, mas cancela o
caso/experimento técnico e cria novo escopo local para impedir que a Nete use o
cadastro anterior.

Antes de decidir, o investigador registra cada fonte como `AVAILABLE`,
`UNAVAILABLE` ou `STALE`, correlaciona OS/chamados anteriores por categoria e
termos significativos e preserva a solução documentada. Um registro apenas
recente não vira reincidência automaticamente. Múltiplos contratos e acessos
exigem escolha explícita; a referência interna fica somente no backend.

Quando os bloqueadores determinísticos permitem continuar, o playbook classifica
falta total, lentidão, intermitência, cobertura Wi-Fi ou falha isolada e define a
única próxima ação segura. O planejador por IA pode redigir essa ação, mas não
pode escolher outra etapa. O runtime valida o JSON, a compatibilidade da mensagem
e a ausência de CPF/CNPJ;
tools e operações sensíveis não são expostas ao planejador. Abertura de OS,
supressão por incidente, idempotência, timeout e encerramento permanecem sob o
motor governado.

O texto enviado ao cliente não é a pergunta crua do planejador. Um comunicador
determinístico apresenta antes a leitura operacional confirmada e seu limite —
por exemplo, `online` sem tratá-lo como navegação funcional — e só depois faz a
pergunta necessária. O escopo atual considera as respostas anteriores do cliente
para não repetir a pergunta sobre um ou vários aparelhos.

A abertura da conversa também é uma transição governada: a Nete cumprimenta no
horário de São Paulo, apresenta-se e confirma a conexão de forma contextual.
Uma resposta curta como `sim` pertence exclusivamente a essa confirmação; ela
não é reclassificada como uma nova intenção. Sem problema anterior para retomar,
a Nete agradece a confirmação e pergunta como pode ajudar. Se o problema já foi
relatado, o caso técnico continua sem obrigar o cliente a repeti-lo.
As mensagens se referem à conexão do cliente, não à “assinatura”, e separam
acolhimento, evidência, limite e próxima pergunta com uma linha em branco.

Ao escalar, o runtime grava `ai.connectchat.human_handoff.<conversationId>` e
interrompe novas respostas automáticas para o mesmo cliente. A conversa continua
aberta para o operador; limpar o contexto local, trocar ou desvincular cliente
remove esse estado. O canal ainda não possui atribuição de fila na API externa.
Cliente habitual não precisa repetir CPF para a OS: o condutor usa internamente
o `customer_id` do vínculo `ACTIVE/CUSTOMER`, revalida conversa e identidade
imediatamente antes da escrita e nunca inclui esse ID no schema do modelo.

Após confirmação explícita de navegação, a Nete envia a resposta final e chama
o fechamento remoto idempotente do ConnectChat. O evento `conversation.closed`
preserva o histórico e bloqueia novos envios naquele atendimento; falha de canal
é registrada no caso e não apaga a resolução técnica.

### Diagnóstico determinístico contrato→login (`diagnosticar_conexao`)

A tool tira do modelo a lógica de vários passos (ver `isp-diagnosis.service.ts`).
Recebe `cpf` (+ opcionalmente `id_contrato` e `login`, as escolhas do cliente) e
devolve a **próxima etapa**:

1. `cliente_nao_encontrado` — CPF não localiza cadastro.
2. `sem_contrato_ativo` — nenhum contrato com `status='A'` (tratar como venda/cancelado).
3. `escolher_contrato` — >1 contrato ativo: opções rotuladas pelo **plano** (endereço
   só se próprio do contrato). O agente pergunta e re-chama com `id_contrato`.
4. `escolher_login` — >1 login ativo (`ativo='S'`) daquele contrato: opções por
   **login + referência** (endereço só se próprio). Traz `muitos=true` quando passa de
   5 — aí o agente pede um dado para estreitar em vez de listar tudo. Re-chama com `login`.
5. `resolvido` — login definido: `online` + desde quando + situação do contrato
   (`bloqueado` = contrato ativo com `status_internet ≠ 'A'`, heurística refinada na
   Frente Financeiro). O agente apresenta só o que está fora do normal.

**Endereço (DECISÃO A):** contratos/logins quase sempre herdam o endereço do cliente
(`endereco_padrao_cliente='S'`, campos vazios); só a minoria tem endereço próprio. O
endereço efetivo do ponto é: próprio do login → próprio do contrato → do cliente.

## ACL

Grupo **ISP** em `permissions.constants.ts`: incidentes, ferramentas ISP e
relatório mensal de suporte. No relatório: `isp.support-analysis.read` consulta,
`isp.support-analysis.run` coleta/continua, `isp.support-analysis.manage` apaga
registros terminais e `isp.support-analysis.finance` permite consultar/ver
contratos e títulos financeiros do quadro do cliente. Sem essa permissão, o
JSON de suporte continua acessível e substitui o quadro financeiro por um estado
`not_authorized` sem dados financeiros.
Administrador herda tudo e recebe permissões novas no boot; os demais perfis
recebem apenas as permissões explicitamente marcadas.
