# Glossário interno da Nete — base de conhecimento (RAG)

> **O que é:** documento vivo (docs-as-code) que descreve, em linguagem natural, **o
> nosso jeito** de fazer cada coisa na Nete — o caminho, o que depende do quê, o que a
> IA decide e o que vem da config. É a base que a Nete consulta (RAG) para agir com
> **liberdade sem alucinar**: ela raciocina em cima daqui em vez de decorar frases, então
> nunca responde igual, mas sempre certo.
>
> **O que NÃO é:** não é a documentação crua da API do IXC (as funções já estão no nosso
> código, no Provider Registry/`isp-tools`). Aqui descrevemos o comportamento, não a API.
>
> **Regra de manutenção (obrigatória):** toda vez que se programa algo na Nete/ISP
> (nova ferramenta, novo comportamento, mudança de fluxo/diagnóstico), **atualiza-se a
> entrada correspondente aqui, na mesma mudança** — faz parte da Definição de Pronto.
> Ver `CLAUDE.md`.

---

## Coleta mensal de suporte por O.S.

A tela **ISP → Análise de suporte** consulta os dados do IXC de um mês de 2026
e salva a coleta original em JSON v4. O escopo pode incluir todos os assuntos
ou um assunto de uma conexão. A barra também seleciona a conexão de IA, o
modelo e o esforço usados para produzir um relatório Markdown separado. Essa
etapa consome a cota da conexão escolhida, tem checkpoint próprio e não altera
o JSON. A tela serve para acompanhar, continuar, baixar os arquivos e excluir
execuções; os detalhes completos da origem permanecem no JSON.

O coletor lista o catálogo de assuntos e consulta su_oss_chamado por cada campo
de data disponível. Também captura O.S. ainda abertas com status atual A,
inclusive antigas; isso é separado da atividade ocorrida no mês. Os IDs originais
de conexão, O.S., cliente, contrato, login, assunto, equipe e responsáveis são
preservados. As mensagens e demais campos retornados permanecem disponíveis;
somente credenciais são removidas ou mascaradas.

Para cada O.S. principal com ID do cliente e abertura válidos, a coleta consulta
todos os assuntos do cliente desde a janela selecionada (30, 60 ou 90 dias)
antes até o fim da data local da extração. Históricos e vínculos ficam em
seções separadas e não aumentam o total principal. O cadastro de estrutura
id_cliente = 2 é preservado; ao escolher um
assunto, o sistema também busca esse cadastro nos demais assuntos do período.
A coleta não conclui que atendimentos são reincidência, duplicidade ou o mesmo
defeito. A exportação distingue campos presentes, vazios e não retornados,
e declara cobertura parcial e falhas. Para O.S. com referência financeira, e
sempre para o assunto ID 6 da Newnet, a coleta autorizada consulta contratos e
títulos em aberto do cliente. Ela preserva motivos de cancelamento e dados
atuais de pagamento/baixa, sem inferir a situação financeira em datas antigas.
Esses dados ficam somente no JSON e não são enviados à etapa interna de IA.
O IXC define aberto como `liberado = S`, com `status` diferente de `C`
(cancelado) e `R` (recebido/baixado), seguindo a mesma regra de boleto aberto
já usada pelo sistema. Títulos fechados/baixados não são coletados.
Contratos e títulos são consultados em paralelo por cliente; o andamento informa
cliente, tabela, página e quantidade de registros únicos. Como o IXC não fornece
o total de páginas, o percentual financeiro é aproximado e aparece com uma casa
decimal para deixar visíveis atualizações menores.

Limites conhecidos: a fonte consultada fornece a mensagem e resposta atuais,
mas não documenta a sequência integral de interações; também não documenta uma
fonte autorizada de transições de status ou o catálogo de diagnósticos. Esses
limites ficam expressos no JSON. A documentação normativa está no
[Capability Contract](capabilities/ixc-monthly-support-report.md) e no
[dicionário v4](capabilities/ixc-monthly-support-report-data-dictionary.md).

---
## Abertura de chamado / O.S.

### Caminho (como ela abre)
A O.S. é aberta pelo **fluxo NATIVO do IXC (OpaSuite)**: gera um protocolo de atendimento
e insere um `su_ticket` cujo **assunto tem um processo vinculado** ("O.S. OPA SUITE") — o
processo é quem abre a O.S. já com **contrato** e **endereço** no contexto (o insert direto
em `su_oss_chamado` deixava esses campos vazios). Ferramenta: `abrir_os` em
`platform-api/src/modules/isp/isp-tools.ts`; execução do IXC em `ixc.provider.ts`.

### O que a IA decide × o que vem da config
- **A IA decide** o que é dela: o CPF/identificação do cliente, a **descrição** do chamado
  e a escolha do cliente.
- **A IA NUNCA escolhe id de infra** (conexão, setor, assunto, fila). Esses vêm da **config
  curada** ou são **auto-resolvidos em runtime** (configuração local + prioridade/tag),
  sempre lidos do banco — determinístico, não chumbado. O modelo confunde id com texto
  (já passou login como conexão, a palavra "suporte" como setor) e o ERP recusa calado.

### O que vai na DESCRIÇÃO da O.S. (comportamento, não texto fixo)
Um resumo que o técnico entenda, SINTETIZADO (compreensão, não recorte — nada de colar
trechos entre aspas):
- O **motivo do contato de hoje**.
- A **evolução dos atendimentos dos últimos 30 dias**: quantos houve, o que ocorreu em
  cada um e como o último foi resolvido; o que aconteceu entre eles (inclua
  atualizações/ausências do cliente quando houver).
- Havendo **anomalia de conexão**, o resumo das quedas em 24h/48h/7d (ver "Flapping").
- **Datas:** cada O.S./chamado tem data de **abertura** e de **fechamento**, que são
  **diferentes** — citar as duas quando existirem (ex.: "aberta em 03/11, fechada em
  05/11"); nunca tratar uma data só como "o dia do atendimento".
- **Equipe/técnicos:** os **nomes** das equipes/técnicos que fizeram os atendimentos
  anteriores vêm escritos no **texto** do registro (relato/fechamento) — a Nete lê e cita
  esses nomes (podem ser dois); usa os nomes escritos, **nunca o setor genérico**
  ("suporte"). Se o texto não traz nome, não inventa.
- **Formato:** parágrafos curtos, com uma linha em branco entre os blocos (motivo;
  histórico por data; anomalia; pedido) — nunca um bloco corrido.

### O que NUNCA vai ao cliente
Dado interno fica só na O.S.: números/horários de quedas, nome de técnico, código, id,
trechos copiados do sistema. Ao cliente, o mínimo, em linguagem simples e interpretada.

### Flapping (quedas de conexão) — de onde sai o número
`analyzeLinkHistory` (`connectchat-link-history.ts`) conta sessões RADIUS encerradas por
janela (24h/48h/7d) sobre o histórico do login. Os dados vêm de `conexao.historico`, que
busca um **lote amplo dos últimos ~7 dias** (não só as últimas sessões) — senão as três
janelas dão o mesmo número. A análise valida as datas (`parseIxcDate`, fuso do IXC varia)
e reordena. Anomalia quando: quedas24h ≥ 3, ou 48h ≥ 5, ou 7d ≥ 8, ou ≥ 3 sessões de até
10 min em 24h. Os números entram só na O.S.; ao cliente, apenas "verifiquei uma
instabilidade na sua conexão".

### Degradação graciosa
Infra/config quebrada (conexão inativa, setor sem processo, etc.) → encaminha para a fila
/ avisa o operador. **Nunca** erro críptico ao cliente.

---

*Próximas entradas a alimentar conforme programarmos: consulta de cliente/contrato,
financeiro (2ª via/desbloqueio), múltiplos logins, offline/online, reinício de equipamento.*

## Identificação da Nete (primeiro turno)

**Regra:** a **primeira** mensagem da Nete numa conversa **sempre** identifica quem está respondendo. Não é sugestão ao modelo — é regra de **código**. O modelo tem liberdade total pra redigir o corpo (humano, acolhedor, variado); a identificação, não.

**Como é imposto:** no ponto único de saída (`ConnectchatAutoResponderService.sendReply`), antes de enviar, verificamos se já existe uma resposta anterior da Nete nessa conversa (`ai.connectchat.last_answer.<id>` existe em settings). Se **nunca** houve resposta anterior E o texto não menciona "Nete" (case-insensitive), o código **prepende** `Eu sou a Nete, da Newnet.` ao início da resposta. Se o modelo já se apresentou, nada é duplicado.

**Por que:** instrução em prompt falha — o modelo às vezes escolhe "Bom dia, Alan! Como posso ajudar?" sem se apresentar, e a regra vira esperança. Código é determinístico, não vaza.

**Não aplica a:** reenvios (`REOPENING`, `FOLLOW_UP`) nem turnos subsequentes — a identificação é do primeiro contato dela com o cliente, não repetida em cada mensagem.

## Cadastro do cliente no ConnectChat

Quando o cliente informa CPF/CNPJ, a Nete localiza o cadastro único no IXC,
associa-o à conversa pelo inbox existente e informa o nome localizado. Continua
o pedido já feito, inclusive a segunda via do boleto, sem pedir confirmação
textual ou validação adicional. O operador pode trocar ou remover o vínculo
pelos controles do ConnectChat.

## Nome do contato: nunca gravar o nome do business como nome do cliente

**Regra:** o sync do WhatsApp (webhook da WAHA) NÃO pode gravar o nome do próprio business como `contact_name` do cliente. Quando a WAHA devolve `notifyName`/`pushName` igual ao `display_name` da `connection.config` (nome do business), o campo é **descartado** (vira `null`) — o chat fica sem nome em vez de parecer um cliente chamado "Newnet Telecom".

**Por que acontece:** respostas automáticas de template, primeiras saudações do business e certos reenvios fazem a WAHA mandar o `pushName` do nosso lado da conversa como `notifyName` do outro lado. Sem a defesa, dezenas de chats apareciam todos com o mesmo nome do business.

**Onde:** `whatsapp-waha-inbound.service.ts`, comparação case-insensitive e com trim.

## Telefone não é ID: formatPhone com teto de 13 dígitos

**Regra do front:** `formatPhone` só formata BR (55 + 10/11 dígitos) ou E.164 entre 10 e 13 dígitos. Fora disso devolve `null` — e o chamador mostra `ID <valor>` em vez de `+<id>` disfarçado.

**Por que:** a WAHA às vezes entrega o LID do WhatsApp (14-15 dígitos) no campo `phone` quando não consegue resolver pro telefone real. 15 dígitos entra no limite legal do E.164, mas na prática nenhum telefone em uso passa de 13 — o que aparece acima disso é LID. Marcar explicitamente como `ID` expõe o defeito do sync, em vez de disfarçá-lo.

## Exibição do contato: só nome ou telefone; nunca "ID"

**Regra do front:** o cabeçalho e a lista mostram, nesta ordem, `contact_name` → telefone formatado → `"não identificado"`. **Nunca** `"ID <valor>"` ou `"+<id>"`. Código técnico (LID da WAHA) não aparece ao operador.

**Regra do back (defesa em leitura, `WhatsappInboxService.listChats`):** se `contact_name` do chat for literalmente igual ao `display_name` do business da connection (case-insensitive), o back devolve `contact_name = null` na view. Cura o histórico antigo (chats gravados com "Newnet Telecom" como nome do cliente antes da v0.13.1 corrigir a gravação). A linha no banco segue como está; a correção é só visual, na hora de listar.

## Correção de dados, não fallback em leitura

**Regra da casa:** quando um bug sujou o banco, a correção é **apagar a sujeira no banco**, não camuflar na hora de ler. Fallback de leitura esconde o defeito: no dia em que a varredura falha ou o cliente abre o banco direto, o defeito continua lá. Pior: a cada bug novo, a camada de leitura cresce com desvios que ninguém sabe dizer se ainda valem.

**No caso "Newnet Telecom" como nome de cliente** (gravado pelo sync antigo, antes da v0.13.1 fechar a gravação): a varredura é o `WhatsappDataNormalizerService` — roda no `onModuleInit` da API (via `setImmediate`, não bloqueia o boot), lê as connections, e para cada uma executa `UPDATE comm_whatsapp_chats SET contact_name = NULL WHERE connection_id = ? AND lower(trim(contact_name)) = lower(trim(?))`. É idempotente (rodar de novo com o banco já limpo apaga zero linhas) e só toca no que foi defeito claro. A listagem volta a mostrar o banco cru, sem desvio.

## Nome em cima, telefone embaixo — sempre

**Regra de exibição (front):** no cabeçalho e na lista de conversas, o padrão é NOME em cima + TELEFONE embaixo, exatamente como o WhatsApp faz. Se não tem nome, o telefone sobe para título. O `phone` nunca é ocultado: se cabe num telefone BR/E.164, é formatado; se for LID da WAHA (14-15 dígitos), é mostrado cru como `+<dígitos>` para o operador ter como retornar o contato por outro canal. Só "não identificado" quando NÃO há nem nome nem phone no banco.

## Resolução de LID → telefone (back)

**Como é feita (`getWahaPhoneByLid`, `waha.client.ts`):** duas tentativas, nessa ordem:

1. `GET /api/{session}/lids/{address}` — endpoint dedicado da WAHA para mapear LID em telefone. Se devolver `pn` terminando em `@c.us`, pega esse.
2. `GET /api/{session}/contacts/{address}` — mesmo endpoint usado para buscar o nome. Se o payload trouxer `number` ou `id.user` com 10-15 dígitos, pega esse.

Se nenhuma das duas resolver, devolve `null` e a Chamada decide o que fazer (o inbound atual grava o LID normalizado em `phone`; uma refatoração futura vai gravar `phone = null` + guardar o LID em campo próprio, para o front parar de ter que distinguir LID de telefone). Não é fallback: cada uma é uma consulta REAL, diferente, à WAHA.

## Relatório mensal de suporte IXC (uso interno)

O relatório de suporte é uma ferramenta do painel ISP para revisão gerencial,
não é resposta da Nete ao cliente. Ele primeiro lista `su_oss_assunto`, depois
varre `su_oss_chamado` por assunto e pelos campos temporais documentados. Para
cada O.S. principal, também coleta as O.S. dos mesmos clientes abertas nos 60
dias anteriores, entre todos os assuntos, ligadas no JSON pelo ID real da O.S.
principal. O histórico complementar não altera as contagens do assunto.

O registro principal e o histórico contêm `mensagem`, `mensagem_resposta` e
`solucao` quando disponíveis; são evidências textuais e passam por sanitização
antes da análise. A situação atual e os marcos de data da linha não equivalem
ao histórico completo da linha do tempo da O.S. nem provam resolução técnica.
O IXC oferece essa linha do tempo no produto, mas a collection/API usada por
esta integração ainda não documenta sua rota/tabela de leitura; isso é uma
lacuna desta coleta, não uma afirmação de que o dado inexiste no sistema.
`contract_access_match=compatible` só indica que os IDs comparáveis de contrato
e acesso não conflitam; não significa mesma demanda ou defeito. Assunto,
sintoma, resposta e solução devem ser comparados. A mesma O.S. reaberta não pode
ser confirmada sem eventos de status.

Para os clientes identificados na coleta, o relatório consulta `cliente_contrato`
e associa plano/status atuais. Esse snapshot não é histórico de contrato nem
motivo de saída. A proximidade de um atendimento com cancelamento é correlação
para investigar, nunca causalidade confirmada. A exportação JSON operacional
preserva os IDs reais de conexão, cliente, O.S., assunto, contrato e acesso;
`*_ref` de cliente/serviço combina IDs exatos (`connection_id:id`), sem apelidos
pseudonimizados. Textos são sanitizados. Consulte o Capability
Contract e o dicionário em `docs/capabilities/ixc-monthly-support-report.md`.

## Resolução de LID → telefone real: endpoints oficiais + varredura retroativa

**O webhook da WAHA NÃO entrega o telefone real** quando o remetente é `@lid` (`how-to/receive-messages`). O payload só traz o LID; não existe campo escondido com o número. A ÚNICA forma documentada de resolver `@lid` → `@c.us` é consultar a API de **Lids/Contacts** (`how-to/contacts`):

- `GET /api/{session}/lids/{lid}` — mapeamento direto, devolve `{lid, pn}` (pn pode ser null)
- `GET /api/{session}/lids?limit=&offset=` — **lista TODOS os mapeamentos** em lote, paginado
- `GET /api/contacts?contactId=&session=` — contato completo com `number` (NOTA: `session` vai como QUERY, não no path — foi esse detalhe errado no `getWahaContactName` antigo que fazia a segunda tentativa de resolução cair em 404 e nunca pegar nome/telefone)

**Dependência crítica — Store do NOWEB:** no engine NOWEB a WAHA só responde os endpoints de Lids/Contacts quando `config.noweb.store.enabled = true` na sessão. Com Store desligado, nenhuma resolução acontece. `isWahaStoreEnabled(session)` detecta isso.

**Varredura retroativa (`WhatsappDataNormalizerService.resolveLidPhones`):** no boot da API, para cada connection WAHA, verifica se o Store está ON (se não, loga aviso explícito e pula), chama `listWahaLidMappings` para puxar o mapa inteiro de uma vez, monta índice por dígitos do LID, e para cada chat da connection cujo `phone` atual bate com algum LID do mapa, roda `UPDATE comm_whatsapp_chats SET phone = <pn real>`. Dado real da WAHA entra no banco. Zero camuflagem: se a WAHA não devolveu `pn` pro LID, o chat fica como está.
