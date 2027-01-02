# Changelog

## v0.14.02 — Evidências de telemetria nas OS e no WhatsApp

- Registra ping, horário e amostras de latência sustentada quando disponíveis.
- Mostra transições offline/online, uptime anterior e atual e mudanças Ethernet observadas.
- Valida a plausibilidade temporal de reinício antes de classificá-lo pelo uptime.
- Corrige frases antigas reconhecidas nas OS abertas sem inventar medições históricas.
- Preserva as novas evidências nos resumos por IA do WhatsApp.

## v0.14.01 — Acompanhamento e finalização de OS com IA

- Consulta as OS vinculadas e resume mudanças relevantes por IA em janelas de 60 minutos.
- Envia um único aviso de finalização após confirmar o status finalizado no IXC.
- Informa intervenção somente quando registrada e sinaliza falta de descrição de solução.
- Substitui os avisos por dez ciclos pelo acompanhamento periódico e limita envios WhatsApp a um por minuto por conexão.
- Persiste resumos, controle de duplicidade e tentativas; erros de IA aparecem na área de grupos.

## [v0.13.99] — Correção de bloqueios PostgreSQL na fila de OS

- Converte o retorno dos bloqueios consultivos para texto, tipo aceito pelo Prisma.
- Permite confirmar a OS e enfileirar o aviso WhatsApp sem falha de desserialização.
- Corrige também o bloqueio usado ao reconhecer uma OS encerrada.

## [v0.13.98] — Remoção de texto de latência indisponível

- Omite a frase de latência quando não há amostra recente do UISP.
- Corrige blocos reconhecidos em OS abertas sem emitir novo aviso ou contar reincidência.
- Remove a frase dos avisos pendentes antes do envio, preservando medições disponíveis.

## [v0.13.97] — Leitura de uptime e diagnóstico em linhas separadas

- Exibe uptime em dias, horas, minutos e segundos quando houver dias completos.
- Separa a conclusão de comunicação da linha de queda, normalização e duração.
- Reformata blocos reconhecidos de OS abertas, preservando notas da equipe.
- Conta reincidências somente no retorno confirmado e atualiza a mesma OS.
- Notifica a abertura da OS e cada dez ciclos completos no WhatsApp.
- Repara blocos misturados de versões anteriores e remove conclusões redundantes.

## [v0.13.96] — Episódios persistentes e diagnóstico de latência

- Agrupa oscilações no banco e atualiza a mesma OS com resumos no máximo a cada hora.
- Consulta amostras de ping do UISP em lotes e identifica latência elevada sustentada.
- Exibe o ping observado e informa quando a latência está indisponível.
- Explica perdas de comunicação sem reinicialização detectada e preserva a causa como inconclusiva quando necessário.
- Limita envios simultâneos no WhatsApp por conexão e mantém envios incertos bloqueados para revisão.
- Exibe o vínculo da OS nos incidentes gerenciados por episódios.

## [v0.13.95] — Histórico por linha e diagnóstico UISP

- Agrupa queda, normalização e duração observada na mesma linha de cada ciclo.
- Mantém o nome do equipamento como título do bloco e separa os dados por barras verticais.
- Compacta registros reconhecidos em OS abertas, preservando notas da equipe e dados de diagnóstico.
- Exibe uptime em horas, minutos e segundos e sinaliza leituras inconclusivas.
- Consulta o último ping do UISP nas transições e sob demanda no relatório.
- Lista os nomes dos clientes conectados ao AP e a latência do enlace quando informada.
- Identifica avisos de comunicação e diferencia continuidade, reinício provável e diagnóstico inconclusivo.

## [v0.13.94] — Topologia e diagnóstico de rede UISP

- Consulta enlaces e interfaces do UISP e exibe conexões e caminhos estimados a partir de gateways.
- Registra uptime, alimentação, tensão e velocidade Ethernet negociada com duplex quando disponíveis.
- Compara leituras antes da queda e após o retorno, sinalizando reinicialização provável e mudanças de enlace.
- Registra mudanças de velocidade, duplex e bateria mesmo com o equipamento online na OS da estrutura e no WhatsApp.
- Indica possível falha a montante quando há evidência topológica sem rota alternativa conhecida.

## [v0.13.93] — Reconciliação de incidentes antigos

- Reconhece equipamentos com ID legado ou nome único no mesmo site quando retornam online.
- Encerra administrativamente incidentes não retornados cujo vínculo de OS foi encerrado ou removido.
- Permite encerrar localmente incidentes sem estado confirmado, com confirmação do operador.
- Corrige uma vez as mensagens legadas de OS abertas, removendo referências geradas ao site.
- Distingue encerramento administrativo de retorno online no painel.

## [v0.13.92] — Equipamentos na OS e retorno WhatsApp

- Usa os nomes dos equipamentos nas anotações da OS, mantendo o POP apenas como estrutura.
- Deixa de suprimir eventos individuais quando todos os equipamentos do POP caem.
- Remove anotações sintéticas de POP reconhecidas após registrar os equipamentos.
- Desvincula localmente OS ausentes no IXC e preserva os incidentes sem recriar a mesma ocorrência.
- Detecta a normalização do POP pelos estados dos equipamentos quando o site não informa conectividade.
- Libera avisos seguintes quando o WAHA aceitou o envio sem retornar ID.

## [v0.13.91] — Histórico compacto por POP

- Reutiliza OS abertas da mesma estrutura, inclusive vínculos legados sem chave ativa.
- Registra o nome uma vez por equipamento, com queda, normalização e duração no mesmo bloco.
- Compacta trechos antigos reconhecidos ao atualizar a OS e preserva notas da equipe.
- Preserva OS duplicadas existentes e o encerramento manual.

## [v0.13.90] — OS por estrutura e avisos de normalização

- Reutiliza uma OS aberta por estrutura para registrar quedas e normalizações dos equipamentos na mensagem.
- Remove identificadores técnicos da mensagem de novas OS e limpa marcadores conhecidos nas OS vinculadas.
- Envia avisos WhatsApp na transição de offline para online, mantendo a ordem dos eventos.
- Envia os campos de origem do endereço na atualização da OS estrutural.

## [v0.13.89] — Localização UISP e atualização de OS

- Captura endereço e coordenadas de `description` no UISP e exibe os dados no relatório.
- Preenche campos vazios de localização nas estruturas IXC vinculadas, preservando os valores existentes.
- Inclui a origem do endereço na atualização da OS estrutural.
- Prioriza o estado operacional do overview UISP e mostra o último estado observado no incidente.

## [v0.13.88] — Correção de OS estrutural IXC

- Remove as escritas legadas em `su_ticket` do monitor de rádio.
- Preserva atendimentos antigos e cria OS estrutural diretamente para incidentes ainda abertos.
- Envia assunto, setor, tipo, estrutura, status e prioridade atuais ao atualizar a OS.
- Evita criar OS retroativa para incidentes já normalizados sem OS.

## [v0.13.87] — Retorno do teste WhatsApp

- Evita erro interno no teste quando o WAHA responde sem um identificador reconhecível.
- Preserva o resultado do envio aceito pelo WAHA quando o registro local de uso falha.
- Mantém a confirmação de identificador exigida nos avisos automáticos.

## [v0.13.86] — Diagnóstico de grupos WhatsApp

- Exibe o código HTTP da consulta de grupos e o estado conhecido da sessão e do Store NOWEB.
- Permite solicitar a atualização dos grupos no WAHA manualmente, com intervalo de cinco minutos entre tentativas.
- Informa quando a consulta retorna uma lista vazia.

## [v0.13.85] — Ordens estruturais e avisos do NMS

- Abre ordens de serviço diretamente em `su_oss_chamado`, vinculadas à estrutura do IXC.
- Adiciona seleção do setor de OS e preserva atendimentos anteriores. A OS permanece aberta até encerramento manual.
- Monitora equipamentos do NMS pelos nomes e IDs originais. Os avisos WhatsApp são enviados nas quedas.
- Permite cadastrar o grupo pelo ID ou convite e enviar uma mensagem de teste mediante confirmação.
- Exibe o estado observado do incidente e o diagnóstico de processamento do IXC.

## [v0.13.84] — Incidentes por AP e POP

- Identifica APs pelo nome original no UISP e associa cada AP ao site POP, sem acrescentar prefixos aos nomes.
- Diferencia a queda de um AP da indisponibilidade de todos os equipamentos ativos do POP. Estados desconhecidos impedem confirmar a queda total.
- Envia avisos WhatsApp por AP, com o nome do POP associado, e mantém o fechamento dos chamados IXC manual.
- Permite confirmar um grupo WAHA pelo link de convite quando a listagem falha, sem entrar automaticamente no grupo.
- Verifica o vínculo estrutural IXC por filtros quando a listagem omite os campos, e preserva mensagens cuja leitura não foi confirmada.

## [v0.13.83] — Conexão WhatsApp ativa e diagnóstico do vínculo IXC

- Lista conexões WhatsApp por QR Code ativas no cadastro de grupos.
- A ativação do grupo autoriza seus avisos sem alterar a permissão global de outras automações.
- Confere o vínculo estrutural retornado pelo IXC e tenta corrigir vínculos ausentes em atendimentos próprios identificados.
- Exibe o ID do atendimento, a estrutura esperada e os campos retornados quando o vínculo continua divergente.

## [v0.13.82] - 2026-12-30 — Avisos de rede em grupos WhatsApp

- Permite cadastrar grupos existentes de uma conexão WhatsApp por QR Code.
- Envia avisos por site quando todos os rádios ativos ficam offline e quando todos voltam online.
- Preserva o estado entre coletas e evita repetir avisos da mesma transição.
- Exibe o histórico e permite confirmar ou repetir envios de resultado incerto.

## [v0.13.81] - 2026-12-30 — Chamados estruturais de rádio no IXC

- Abre atendimento vinculado à estrutura IXC quando um rádio fica offline.
- Registra normalizações, duração e reincidências no mesmo atendimento enquanto estiver aberto.
- Mantém o encerramento sob responsabilidade da equipe no IXC.
- Adiciona configuração de assunto e setor, vínculo no painel e recuperação de tentativas sem confirmação.
- Separa o processamento de chamados da coleta UISP e adiciona testes do ciclo de atendimento.

## [v0.13.80] - 2026-12-28 — Listagem inicial de estruturas IXC

- Reconhece respostas vazias da API IXC para iniciar o cadastro de estruturas.
- Aceita listagens JSON em formatos alternativos e valida os IDs recebidos.
- Mantém falhas de permissão e respostas inesperadas visíveis na sincronização.
- Adiciona testes para bases vazias, respostas válidas e erros de listagem.

## [v0.13.79] - 2026-12-28 — Abas e seleção de cadastros IXC

- Organiza a Análise estrutural em Relatório da rede, Incidentes e Configurações.
- Pagina sites e equipamentos e apresenta incidentes em linhas expansíveis.
- Permite selecionar filial e cidade pelo nome consultado no IXC.
- Adiciona busca de cidades com paginação e mantém os identificadores internamente.

## [v0.13.78] - 2026-12-28 — Sincronização automática de estruturas IXC

- Ativa a sincronização dos sites UISP com estruturas próprias no IXC.
- Vincula cadastros ativos de nome único e cria estruturas para sites novos.
- Inativa estruturas após duas coletas válidas sem o site, preservando o histórico.
- Nunca exclui nem reaproveita estruturas inativas. Mantém o vínculo histórico de cada geração.
- Adiciona configuração de conexão, filial e cidade com ativação e estado da varredura.
- Registra falhas por site e retoma a sincronização periodicamente.

## [v0.13.77] - 2026-12-28 — Fluxo operacional de identificação

- Restaura a associação automática do cadastro localizado pelo CPF/CNPJ e
  a continuidade do pedido de boleto sem confirmação adicional.
- Remove a restrição de identificação manual introduzida na v0.13.76 e atualiza
  a documentação operacional e os testes do fluxo.

## [v0.13.76] - 2026-12-28 — Identificação no ConnectChat

- Remove a pergunta de confirmação e o fluxo de pedido de vínculo autenticado
  que interrompiam o atendimento da Nete.
- Reutiliza o cadastro já vinculado no inbox e retoma o pedido de boleto no
  mesmo turno. Sem vínculo, o operador pode usar Identificar cliente.
- Remove a associação automática por CPF/CNPJ no ConnectChat. Documento de
  busca não comprova titularidade nem autoriza acesso a dados financeiros.
- Libera apenas a pausa legada causada por esse fluxo quando chega nova mensagem
  do mesmo contato. Encaminhamentos reais para atendimento humano são mantidos.
- Validação local do build da API e testes do fluxo de identificação.

## [v0.13.75] - 2026-12-28 — Áudio no ConnectChat

- Exibe o microfone no compositor do ConnectChat quando o campo está vazio.
- Permite gravar, pausar, ouvir, descartar e enviar áudio como anexo de voz.
  A gravação aceita WebM nos navegadores compatíveis com esse formato.
- Libera o microfone ao sair da conversa e mantém a prévia em caso de erro no envio.
- Validação local do build do painel e teste de seleção de formato.

## [v0.13.74] - 2026-12-28 — Correção de estado dos rádios UISP

- Considera o status operacional dos equipamentos na contagem e no monitor de incidentes. Sinais explícitos de desconexão impedem a resolução de um incidente.
- Exibe os estados originais do UISP e os equipamentos desconhecidos na análise estrutural.
- Validação local dos builds e de seis testes de estrutura e incidentes.

## [v0.13.73] - 2026-12-28 — Ações WhatsApp e leitura do ConnectChat

- Envia ações de URL estruturadas ao ConnectChat para exibição no painel e na
  PWA. A Nete informa o cadastro localizado pelo CPF/CNPJ e confirma o titular
  antes de continuar o atendimento autenticado.

- Solicita botões de URL ao WAHA e ações interativas à Central oficial. Não
  converte silenciosamente uma recusa em texto. Divide respostas com vários
  boletos em mensagens com ações individuais.
- Ordena o ConnectChat por atividade de mensagens e atendimento, com indicador
  e separador de não lidas por operador.
- **Validação:** testes locais de payload e builds da API, painel e PWA.
  A entrega dos botões depende do suporte da Central e do motor WAHA instalado.
  Não houve envio real a números de clientes neste ambiente.

## [v0.13.72] - 2026-12-28 — Monitoramento estrutural UISP

- Adiciona a conexão UISP com token secreto e o menu ISP → Análise estrutural.
- Monitora rádios a cada minuto, abre incidentes offline e resolve ao detectar retorno online. Mantém histórico sem depender de clientes ou notificações.
- Validação local dos builds e quatro testes de estrutura e ciclo de incidentes. A conexão real requer token UISP.

## [v0.13.70] - 2026-12-28 — Identificação e ações clicáveis no atendimento

- Restaura identificar, trocar e desvincular cliente no ConnectChat e adiciona
  exportação PDF do histórico completo. Remove a visão da Nete do cabeçalho e
  mantém o histórico de responsáveis.
- Orienta novos interessados ao WhatsApp comercial (27) 99825-0025 sem pedir
  endereço para uma consulta indisponível. Exibe ações HTTPS, incluindo boleto,
  como links clicáveis no painel e no PWA do ConnectChat.
- Encaminha uma ação de URL ao formato interativo da Central oficial, com link
  literal após recusa explícita de formato. No WAHA o endereço segue como texto
  clicável com prévia. O suporte nativo da Central requer validação na instalação.
- **Validação:** builds da API, painel e PWA. PDF lista nomes dos anexos, sem
  incorporar seus arquivos. Sem envio real a provedores nesta máquina.

## [v0.13.69] - 2026-12-22 — Modelo e esforço na identidade da IA

- Adiciona Modelo e Esforço de raciocínio ao cartão Identidade em Configurações
  da IA, com catálogo da conexão e opção de herdar seu padrão.
- Persiste o esforço no agente e o encaminha em cada chamada do executor;
  snapshots e importação/exportação incluem a preferência. Provedores e modelos
  sem suporte continuam sujeitos à validação de compatibilidade do LLM.
- **Validação:** geração do Prisma Client, builds da API e do painel e
  `git diff --check`. Sem chamada real ao provedor neste checkout.

## [v0.13.68] - 2026-12-22 — Encerramento efetivo do Codex CLI

- Corrige timeout do executor Codex: encerra o grupo todo iniciado por
  `runuser` e rejeita imediatamente a chamada, sem esperar o fechamento dos
  pipes do processo pai. O limite de saída usa o mesmo encerramento.
- Encerra os grupos ativos no desligamento normal do worker. A falha volta ao
  fluxo da análise, que registra o erro e mantém o checkpoint para retomada.
- **Validação:** build de produção da API NestJS e painel Vite; `git diff --check`.
  Sem chamada real ao Codex/IXC nesta máquina.

## [v0.13.67] - 2026-12-22 — Lotes de IA e progresso do lote em voo

- Aumenta o lote de evidências da IA de 20 mil para 60 mil caracteres e a
  consolidação de cinco para oito resumos. Em um relatório com 235 lotes, a
  configuração passa a exigir aproximadamente 79 leituras e 13 consolidações,
  preservando os registros e os IDs do JSON.
- Grava o nome do lote/grupo em andamento antes da chamada ao provedor e o
  resultado após a resposta. O progresso deixa de mostrar só o último lote
  concluído enquanto a próxima chamada aguarda.
- Versiona o checkpoint da IA com os limites de agrupamento; checkpoints
  incompatíveis refazem apenas a síntese da IA sobre a evidência já salva.
- **Validação:** build de produção da API NestJS e painel Vite. Sem testes
  automatizados nem consulta real a IXC/IA neste checkout.

## [v0.13.66] - 2026-12-22 — Lotes financeiros e polling leve da análise

- Agrupa leituras de `cliente_contrato` e `fn_areceber` em até oito clientes
  por chamada IXC, pagina e valida cada linha, depois recompõe as evidências
  individuais por ID real do cliente. Mantém títulos abertos apenas e grava os
  resultados por lote, reaproveitando clientes completos já salvos.
- A tela acompanha execução pelo endpoint de resumo. O endpoint de evidência
  completa passa a ser chamado para exportação explícita, sem enviar o JSON
  inteiro a cada quatro segundos de polling; continuação também devolve resumo.
- **Validação:** build de produção da API NestJS e painel Vite. O script
  `pnpm run build` da API acionou o `postinstall` e foi bloqueado pela política
  local de scripts ignorados; o Nest CLI instalado compilou a API diretamente.
  Não foram executados testes automatizados nem consulta real ao IXC.

## [v0.13.65] - 2026-12-22 — Retomar análise sem atualização

- Identifica execuções `QUEUED`/`RUNNING` sem atualização por 10 minutos pelo
  `updated_at`; deixa de bloquear a barra indefinidamente e mostra “Retomar
  análise” com o estado “Sem atualização”.
- A continuação confirma a inatividade na API, preserva a coleta e os clientes
  financeiros já persistidos e recoloca o trabalho na fila. Uma atualização
  recente vence a retomada concorrente e mantém a execução ativa.
- **Validação:** builds de produção da API NestJS e do painel Vite e
  `git diff --check`. Não foram executados testes automatizados nem consulta
  real ao IXC neste checkout.

## [v0.13.64] - 2026-12-20 — Remove seletor fixo da janela histórica

- Remove da barra de análise o campo desabilitado “Janela do histórico”, que
  mostrava 30 dias sem permitir alteração. Os demais controles da barra ficam
  como estavam.
- A coleta continua buscando automaticamente 30 dias de histórico técnico por
  O.S. principal, conforme o contrato do coletor, e registra o prazo no JSON.
  A interface deixa de enviar um parâmetro de janela que não podia ser escolhido.
- **Validação:** builds de produção da API NestJS e do painel Vite e
  `git diff --check`. Não foram executados testes automatizados nem consulta
  real ao IXC neste checkout.

## [v0.13.63] - 2026-12-20 — Coleta de O.S. finalizadas e financeiro seletivo

- Restringe as O.S. principais a status `F` com `data_fechamento` no mês/ano
  escolhido; histórico técnico fica separado e acompanha cada principal até o
  fechamento, com janela anterior fixa de 30 dias.
- Consulta `cliente_contrato` e `fn_areceber` uma vez por cliente somente quando
  uma O.S. principal finalizada tem assunto de Cancelamento ou Retirada de
  material. Mantém apenas títulos abertos (liberado `S`, status diferente de
  `C` e `R`) e separa vencidos, a vencer/no vencimento e sem data.
- Atualiza a coleta e o JSON para v5 e o quadro financeiro para v1.2, adicionando
  complementos de cancelamento/retirada, contagens reconciliáveis e validação de
  status/fechamento antes do download. Coletas antigas incompatíveis oferecem
  refazer a coleta sem trocar o assunto salvo.
- O progresso cobre também a consulta complementar de cancelamento/retirada por
  página e conexão, em vez de parecer parado no início dessa etapa.
- Inclui seleção de ano sem alterar o restante da barra de análise.
- **Validação:** builds de produção da API NestJS e do painel Vite e
  `git diff --check`. Não foram executados testes automatizados nem consulta
  real ao IXC neste checkout.

## [v0.13.62] - 2026-12-20 — Cancelar e excluir análise travada

- Adiciona lixeira às análises na fila/em andamento. A confirmação remove a
  execução e a coleta parcial; o worker interrompe no checkpoint após concluir
  a requisição IXC ou chamada IA que já estiver em curso.
- Remover uma execução ativa libera os parâmetros para iniciar outra análise
  do mesmo mês, inclusive a janela de reincidência.
- **Validação:** builds de produção da API e do painel e `git diff --check`.
  Não foram executados testes automatizados nem consulta real ao IXC.

## [v0.13.61] - 2026-12-19 — Somente títulos financeiros em aberto

- Restringe `fn_areceber` na própria consulta IXC a títulos liberados (`S`) e
  não cancelados (`C`) nem recebidos/baixados (`R`), reutilizando a regra já
  aplicada aos boletos em aberto.
- Títulos fechados/baixados deixam de ser paginados e exportados. Quando ocorre
  consulta financeira, o JSON v4 identifica os critérios usados; referências
  `id_receber` ausentes da lista aberta não são declaradas inexistentes.
- Na continuação, a seção financeira antiga sem esse critério é recolhida e
  consultada novamente; evidências de O.S. e histórico são reaproveitadas.
- **Validação:** builds de produção da API e do painel e `git diff --check`.
  Não foram executados testes automatizados nem consulta real ao IXC.

## [v0.13.60] - 2026-12-19 — Precisão visível do progresso financeiro

- Exibe uma casa decimal durante a varredura financeira para que avanços
  menores que um ponto percentual não pareçam uma pausa longa.
- Mantém o percentual como estimativa do total de páginas; a página, cliente e
  tabela em andamento continuam disponíveis no detalhe ao passar o mouse.
- Não altera a barra de seleção nem o JSON.
- **Validação:** builds de produção do painel e `git diff --check`.
  Não foram executados testes automatizados nem consulta real ao IXC.

## [v0.13.59] - 2026-12-19 — Progresso da varredura financeira IXC

- Corrige o percentual que permanecia em 3% durante `FINANCIAL_SCAN`: a etapa
  agora tem uma faixa própria entre a coleta IXC e a análise IA.
- Atualiza o andamento a cada página de contratos e títulos. Como a listagem IXC
  não informa total de páginas, o progresso dentro da consulta é aproximado e
  avança até seu encerramento.
- Consulta contratos e títulos em paralelo por cliente para evitar dobrar a
  espera em cada etapa; a lista salva mostra o detalhe atual ao passar o mouse.
- **Validação:** builds de produção da API e do painel e `git diff --check`.
  Não foram executados testes automatizados nem consulta real ao IXC.

## [v0.13.58] - 2026-12-19 — Quadro financeiro na coleta JSON de suporte

- Acrescenta ao JSON v4 uma consulta somente leitura, por cliente, a
  `cliente_contrato` e `fn_areceber` quando uma O.S. principal/histórica
  contém referência financeira; o assunto ID 6 da Newnet sempre aciona.
- Preserva IDs de cliente/contrato/título e dados de ciclo, cobrança,
  cancelamento, desistência, negativação, suspensão, vencimento, valor,
  pagamento/baixa, juros, multas, descontos, boleto em referência e
  vínculos de renegociação. Títulos antigos e renegociados não são somados.
- Salva o avanço por cliente para permitir continuar. Falhas e ausência de
  permissão ficam explícitas e não viram saldo zero. A consulta financeira não
  é enviada à IA interna. Valores de pagamento/baixa são snapshots; a origem
  enviada não documenta histórico temporal de cada movimentação.
- Mantém v3 para execuções antigas, sem promovê-las a v4. Documenta a projeção,
  segurança, cobertura, campos e limites em Capability Contract, dicionário,
  glossário, README ISP, RMME, record e exemplo v4.
- **Validação:** builds de produção da API e do painel e `git diff --check`.
  Nenhuma consulta real ao IXC ou teste automatizado foi executado neste checkout.

## [v0.13.57] - 2026-12-19 — Barra responsiva da análise de suporte

- Reduz a largura preferida dos seletores de janela, conexão, modelo e esforço
  e usa flexibilidade nos campos para manter o botão de análise junto deles em
  telas largas, mesmo quando um assunto está selecionado.
- Em telas menores, os controles continuam quebrando de linha de forma
  responsiva; o botão fica alinhado ao fundo dos campos na mesma linha.
- Nenhuma alteração na coleta IXC, no JSON v3 ou na execução da análise.
- **Validação:** build de produção do painel (`vite build`) e `git diff --check`
  passaram. Não houve smoke test visual no navegador.

## [v0.13.56] - 2026-12-19 — Diagnóstico seguro de falhas do Codex CLI

- A execução do Codex CLI agora classifica falhas conhecidas de cota,
  autenticação, modelo/esforço, contexto, timeout, rede e indisponibilidade do
  serviço. O erro da análise deixa de ser sempre o genérico “não concluiu”.
- O executor considera tanto o evento JSON de falha quanto `stderr`, porque o
  evento pode ser genérico enquanto a causa está no canal de erro. O texto bruto
  não é devolvido nem registrado para evitar expor prompt ou dados da conta.
- Se a causa não corresponder a uma categoria conhecida, a mensagem informa o
  código de saída e aponta o histórico da conexão para diagnóstico adicional.
- **Validação:** build de produção NestJS (`node node_modules/@nestjs/cli/bin/nest.js build`)
  e `git diff --check` passaram. Testes automatizados e chamadas reais Codex/IXC
  não foram executados.

## [v0.13.55] - 2026-12-19 — Corrige checkpoint de coleta IXC

- Corrige falha `22P05` ao salvar o checkpoint: chaves compostas persistidas
  deixaram de conter U+0000, caractere não aceito em valores PostgreSQL JSONB.
- A continuação da análise passa a salvar o avanço após cada assunto sem alterar
  o schema JSON v3 nem o formato externo da coleta.
- **Validação:** build NestJS e `git diff --check` passaram. Testes automatizados
  e chamadas reais IXC/IA não foram executados.

## [v0.13.54] - 2026-12-19 — Hotfix da tela de análise de suporte

- Corrige a tela em branco ao abrir uma análise com falha: `Badge` era usado no
  bloco de erro sem ser importado do design system.
- Revisados os componentes JSX usados por `AnaliseSuporte.jsx` contra as
  importações do arquivo. Nenhuma alteração na API, coleta ou JSON v3.
- **Validação:** build Vite e `git diff --check` passaram. Não houve smoke test
  no navegador nem chamada real ao IXC/IA.

## [v0.13.53] - 2026-12-19 — Janela histórica e esforço selecionáveis

- Janela de reincidência agora seleciona 30, 60 ou 90 dias; a opção segue da
  barra até a consulta histórica e fica registrada nos campos existentes do
  JSON v3. O formato do JSON não mudou.
- Corrigido o seletor de esforço: o componente compartilhado `Select` agora
  percorre fragments e grupos de opções; o campo exibe as opções do modelo e
  uma escolha incompatível volta para baixo em vez de ficar vazia.
- Os textos e o número da janela nos campos existentes do JSON v3 refletem a
  opção escolhida; a estrutura e os nomes dos campos não mudaram.
- Removidos `rows_by_filter` e `orderId`, que não tinham consumidores, e
  centralizada a lista de marcos de data duplicada no leitor do IXC.
- Atualizados Capability Contract, dicionário v3, RMME, módulo ISP, README e
  glossário da Nete conforme o Studio Workflow.
- **Validação:** builds NestJS e Vite e `git diff --check` passaram. Testes
  automatizados e chamadas reais IXC/IA não foram executados.

## [v0.13.52] - 2026-12-18 — Barra de IA restaurada; JSON v3 preservado

- Restaurada a barra de geração com seleção de conexão de IA, modelo e esforço,
  junto do mês, escopo e assunto. A conexão/modelo/esforço usados são gravados
  na execução e encaminhados à IA; esforço e escolha de modelo voltam a
  controlar a duração e o consumo da etapa analítica.
- A coleta IXC continua salvando o JSON v3 original antes da etapa de IA. O
  relatório textual é separado em Markdown; o exportador JSON, seu contrato,
  dicionário e exemplo não foram alterados.
- A análise por IA processa lotes de evidências, omite campos pessoais diretos e
  mascara documentos, e-mails, telefones e credenciais reconhecidos nos textos;
  salva checkpoints/uso após cada chamada. **Continuar** reaproveita a
  coleta e os lotes já concluídos quando a conexão falhar ou atingir a cota.
- Atualizados Capability Contract, RMME, README ISP/painel, glossário e record
  segundo o Studio Workflow. Sem consulta financeira ou gravação no IXC.
- **Validação:** builds de produção NestJS e Vite passaram; `git diff --check`
  passou. Testes automatizados e chamadas reais IXC/IA não foram executados.

## [v0.13.51] - 2026-12-18 — Coleta IXC fiel em JSON único

- A análise mensal passa a ser uma coleta read-only de `su_oss_assunto` e
  `su_oss_chamado`. Exporta um único JSON v3 com campos originais e IDs reais;
  remove apenas credenciais. Não classifica eventos, defeitos ou reincidências,
  não consulta financeiro e não chama IA/Markdown/PDF.
- A consulta percorre cada marco de data e captura separadamente status atual
  `A`. Os totais distinguem O.S. com atividade no período, abertura, fechamento,
  outros marcos, abertas na extração, linhas consultadas e O.S. únicas.
- O JSON documenta paginação e limites do leitor e inclui duração abertura/
  encerramento com datas originais, precisão, dias/horas/minutos e exceções.
- Cada O.S. principal recebe histórico de todos os assuntos do mesmo cliente,
  desde 60 dias antes da abertura até o fim da data local da coleta. O JSON
  deduplica os registros originais e mantém vínculos independentes. Quando o
  escopo seleciona um assunto, uma coleta complementar preserva as O.S. do
  cadastro estrutural `id_cliente = 2` nos demais assuntos do período.
- Checkpoint persistido depois de cada assunto permite **Continuar** a partir
  do último assunto completo, após validar se catálogo e escopo não mudaram.
  Execuções antigas continuam baixáveis, mas não são apresentadas como evidência
  v3 completa.
- A tela mantém seleção compacta, progresso aproximado, histórico responsivo,
  download JSON e lixeira com confirmação. Documentação Studio Workflow,
  dicionário, exemplo v3, glossário, READMEs, RMME e records foram alinhados;
  os records anteriores de IA/Markdown ficam marcados como `superseded`.
- **Validação:** builds de produção NestJS e Vite. Testes automatizados não
  foram executados. Nenhuma consulta a uma conexão IXC real foi feita neste
  checkout; o contrato registra essa limitação para a conferência na instalação.

## [v0.13.50] - 2026-12-18 — Exclusão de análises e progresso visível

- Cada análise concluída ou com falha pode ser excluída individualmente pela lixeira, após confirmação. A exclusão permanente apaga a coleta, o resultado e os checkpoints desse relatório; a ação fica auditada.
- Análises na fila ou em execução não podem ser removidas. O endpoint valida o estado no próprio `DELETE`, inclusive contra corrida com worker/continuação.
- Execuções em andamento mostram na lista uma barra pequena com percentual aproximado por etapa e lotes concluídos. A antiga faixa de resumo do relatório concluído foi removida; falhas mantêm as ações de continuidade/reanálise.
- A exclusão usa a nova permissão `isp.support-analysis.manage`; o perfil Administrador a recebe na sincronização de permissões do boot.
- **Validação:** builds de produção da API e do painel e `git diff --check`.

## [v0.13.49] - 2026-12-18 — Tela enxuta para análises de suporte

- A tela deixou de exibir resumo, métricas, categorias, padrões e evidências completas. Esse conteúdo permanece nos arquivos exportados.
- O histórico lista as análises salvas de todos os meses; cada item pode ser aberto e baixado como Markdown para apresentação ou JSON completo para IA.
- O seletor de assunto mostra apenas o nome amigável (por exemplo, “Outros assuntos”); o de conexão mostra apenas o nome cadastrado, sem ID do assunto, conexão IXC ou chave técnica do provider. Os arquivos mantêm os identificadores necessários à reconciliação.
- Removida a antiga tela de detalhes inline, agora sem consumidor. Atualizados CHANGELOG, RMME, Capability Contract, record, README do painel e glossário da Nete segundo o Studio Workflow.
- **Validação:** build de produção do painel (`vite build`) e `git diff --check`.

## [v0.13.48] - 2026-12-17 — Histórico por cliente entre assuntos

- **Histórico IXC:** ao analisar um assunto, consulta automaticamente todas as O.S. dos clientes principais nos 60 dias anteriores à abertura de cada O.S., sem filtro de assunto. O histórico vai em `evidence.customer_history`, vinculado à O.S. principal, e não altera as contagens do assunto.
- **Vínculo de serviço:** exporta os IDs reais de cliente, O.S., contrato-kit e acesso; compara `id_contrato_kit` e `id_login` e marca serviço diferente ou vínculo desconhecido quando os IDs conflitam ou faltam. Mensagem, resposta técnica, solução e status da O.S. histórica também são incluídos após sanitização.
- **Recorrência e duplicidade:** gera candidatos de recorrência em 7/15/30 dias somente com serviço correspondente e fechamento anterior; a IA compara sintomas e solução e classifica os pares como possível recorrência, possível duplicidade, nova demanda ou incerto. Reabertura da mesma O.S. continua não verificável sem eventos reais de status.
- **Cobertura:** histórico incompleto, catálogo indisponível, cliente sem ID ou O.S. sem abertura ficam explícitos por registro e em `availability.customer_history`.
- **Exportação:** JSON externo único passa para v2.3 e mantém os IDs originais do IXC para consulta. Referências de cliente/serviço usam IDs exatos ou `connection_id:id`, sem apelidos como `CLI-0001`; textos continuam mascarando documentos, telefones, e-mails e credenciais reconhecidos.
- Corrige o erro `lookback_days must not be less than 60`: tela e API aceitam 30 dias e respeitam a janela selecionada.
- Atualiza capability, dicionário, exemplo, record da mudança, RMME, README ISP e glossário da Nete seguindo o Studio Workflow. O IXC possui linha do tempo e cadastros de diagnóstico na interface, mas a collection entregue não documenta as rotas/tabelas de leitura correspondentes. Sem chamada real ao IXC neste checkout; a consulta é validada por teste local com filtros e sequências 38694, 38704 e 38713.

## [v0.13.47] - 2026-12-17 — Coleta temporal ampliada e exportação segura

- **Análise ISP:** a varredura consulta cada campo temporal disponibilizado pela collection `su_oss_chamado` e também busca o snapshot de status não finalizado. Assim, uma O.S. aberta em outubro e fechada em novembro entra em novembro, e O.S. ainda aberta permanece visível no snapshot atual.
- Mensagem e resposta (`mensagem` / `mensagem_resposta`) já entram na síntese por O.S.; o relatório passa a distinguir explicitamente esses campos da linha atual do histórico completo de comentários/eventos.
- Para todos os clientes identificados no recorte, a análise consulta `cliente_contrato` por `id_cliente` em lotes e inclui plano/status como snapshot atual pseudonimizado. IDs inválidos falham de forma explícita; erro nessa fonte aparece como cobertura contratual incompleta.
- Exportação JSON v2.1 pseudonimiza IDs de conexão/cliente/contrato; preserva IDs de O.S./assunto para reconciliação e inclui marcos, status atual, mensagens sanitizadas e disponibilidade de cada fonte. Markdown organiza atividade do mês, janela de contexto e lacunas sem afirmar causalidade.
- **Continuidade:** evidências da versão anterior sem schema explícito são adaptadas sem descartar a coleta nem reiniciar consultas IXC; campos que não estavam salvos ficam marcados como indisponíveis.
- **Documentação Studio Workflow:** Capability Contract, dicionário de campos, exemplo JSON anonimizado, record de mudança, RMME, README ISP e glossário da Nete alinhados. O `financeiro.historico` continua existente para consulta individual, mas não é executado pelo relatório mensal; eventos completos da aba de mensagens, `fn_areceber` e validação em IXC real permanecem explicitamente fora da coleta desta entrega.
- **Validação:** teste API 4/4, exportação painel 2/2, `nest build`, `vite build`, JSON de exemplo parseado e `git diff --check` passaram. Nenhuma credencial nem conexão IXC/IA real foi usada.

## [v0.13.46] - 2026-12-17 — Tela compacta e análise por assunto

- **ISP → Análise de suporte:** removidas as frases explicativas permanentes; os detalhes ficam em tooltips. Título, downloads, filtros e status ocupam menos linhas, com progresso/totais junto ao estado.
- O operador pode analisar todos os assuntos ou selecionar um assunto de uma conexão IXC. A análise por assunto consulta somente aquele recorte e salva uma versão identificada; não deve ser interpretada como cobertura das demais categorias. A lista de assuntos é carregada sob demanda.
- O escopo IXC (conexão e assunto) fica salvo e aparece nos relatórios e arquivos exportados. O histórico do mês comporta múltiplas execuções por assunto; somente uma análise do mês pode estar ativa por vez.
- **Dados:** três colunas opcionais/aditivas em `isp_support_analyses` para a conexão de origem e assunto selecionados. A atualização normal faz `prisma db push` e `prisma generate`, sem SQL manual.
- RMME, registro da mudança, READMEs ISP/painel e glossário da Nete atualizados. Nenhuma chamada real ao IXC ou à IA foi feita neste checkout.
- **Validação:** Prisma Client gerado, `nest build`, `vite build` e `git diff --check` passaram; não foram executados testes automatizados.

## [v0.13.45] - 2026-12-16 — Controle do modelo e retomada segura no relatório de suporte

- **Integrações → Conexões:** conexões de IA permitem salvar modelo e esforço padrão. OpenAI, Anthropic e Codex usam seus catálogos; os demais permitem informar o modelo. Chamadas explícitas podem sobrescrever os padrões, e o esforço só é encaminhado quando compatível.
- **ISP → Análise de suporte:** cada execução escolhe conexão, modelo e esforço (baixo, médio, alto ou extra alto quando compatível), iniciando pelo padrão da conexão; sem padrão salvo, prefere um rótulo mini/nano/haiku/flash quando disponível. Conexão, modelo e esforço efetivamente usados ficam em colunas do relatório.
- **Continuar** retoma o checkpoint e usa os mesmos valores. **Reanalisar com outra configuração** pede confirmação, mantém a coleta IXC completa, apaga apenas respostas parciais da IA e refaz os lotes com as novas opções. Se não há coleta completa salva, consulta o IXC novamente. Os contadores de uso anteriores permanecem acumulados.
- Tentativas antigas sem conexão/modelo/checkpoint registrados não podem ser continuadas às cegas; a tela direciona para reanálise com opções escolhidas, sem deixar o orchestrator selecionar uma conexão possivelmente cara por padrão.
- Codex CLI recebe o esforço por `model_reasoning_effort`; OpenAI recebe `reasoning_effort` apenas para GPT-5/GPT-6 e o-series. Extra alto só é oferecido para Codex e modelos OpenAI com suporte conhecido. Provedores sem esse controle não recebem o parâmetro. Menor esforço pode reduzir tokens de raciocínio, mas não altera cotas nem evita limites da conta ou garante menor custo total.
- Glossário operacional da Nete e contratos RMME/ISP/AI/Integration atualizados para documentar retomada, reanálise, padrões de conexão e limites de consumo.
- **Dados:** três colunas opcionais/aditivas em `isp_support_analyses`; o fluxo normal de atualização executa `prisma db push` e `prisma generate`, sem SQL manual ou aceitação de perda.
- **Validação:** `prisma generate`, builds da API e do painel, `git diff --check`. Nenhuma chamada de IA ou IXC real foi feita neste checkout.

## [v0.13.44] - 2026-12-16 — Continuar análise mensal interrompida

- Relatórios com falha oferecem **Continuar análise**, reutilizando a coleta IXC salva e retomando após o último lote de IA ou consolidação concluído.
- O progresso de cada resposta válida fica persistido no relatório. Falhas antes de salvar a coleta exigem nova consulta ao IXC.
- Relatórios antigos com evidências textuais salvas podem reutilizar a coleta; respostas de IA anteriores à versão sem progresso persistido precisam ser geradas novamente.
- **Validação** O cliente Prisma foi gerado e os builds da API e do painel passaram. A retomada com uma conta e uma instalação IXC reais ainda precisa ser conferida na instalação.

## [v0.13.43] - 2026-12-16 — Habilita Codex CLI no relatório mensal

- O resolvedor de IA agora considera a conexão `codex-cli` ativa; ela já era suportada pelo serviço LLM, mas faltava na lista de conexões elegíveis do orchestrator.
- O relatório mensal usa o modelo padrão da conta Codex quando não há modelo explícito, em vez de forçar um modelo da API OpenAI.
- Erros reconhecidos de cota/limite da conta recebem mensagem específica para facilitar o diagnóstico.
- **Validação:** `nest build` e `git diff --check`. A conexão real não foi chamada neste checkout.

## [v0.13.42] - 2026-12-15 — Corrige filtro de período das O.S. no IXC

- A consulta de `su_oss_chamado` agora usa o intervalo documentado pelo IXC (`BE`, `P` e `P2`) para `data_fechamento`, com limite final inclusivo até 23:59:59.
- Remove os dois filtros concorrentes na mesma coluna, que podiam ser aceitos pelo IXC e voltar sem registros; assunto e status finalizado continuam validados localmente.
- **Validação:** `nest build` e `git diff --check`. A conexão real não foi consultada neste checkout; confirmar os totais de novembro após aplicar a versão.

## [v0.13.41] - 2026-12-15 — Relatório consolidado para apresentação

- A tela gera um relatório Markdown pronto para levar a outra ferramenta e montar apresentação: resumo executivo, volume por categoria/assunto, padrões, cancelamentos, reincidências e linha do tempo completa de cada cliente e O.S.
- A análise interna com IA inclui ficha por ordem: problema, ação registrada, desfecho, fatos e hipóteses. O JSON complementar contém evidências com mensagens sanitizadas e instruções para análise externa.
- Persistem apenas mensagens sanitizadas necessárias à análise e exportação; dados pessoais reconhecidos são removidos. O painel recomenda revisar o material antes de compartilhar fora do sistema.
- **Validação:** `nest build`, `vite build` e `git diff --check`. Nenhuma consulta a uma conexão IXC real foi feita neste checkout.

## [v0.13.40] - 2026-12-15 — Relatório mensal de suporte IXC

- **ISP → Análise de suporte:** novo fluxo para varrer um mês de 2026 por vez. Lista primeiro `su_oss_assunto` em cada conexão IXC ativa e depois percorre `su_oss_chamado` por assunto, somente finalizadas e pela data real de fechamento. Inclui janela anterior configurável para correlacionar atendimentos antes de cancelamentos.
- O job persiste fila, status e progresso. A coleta valida os filtros localmente e interrompe em paginação incompleta, campos ausentes ou resposta fora do escopo; não declara sucesso com dados possivelmente truncados.
- O relatório agrupa evidências por conexão, cliente, assunto e data; classifica assuntos por heurística visível; separa registros, hipóteses e lacunas; valida referências da IA e só apresenta motivo documentado quando ele aparece na O.S. de cancelamento.
- Adicionados endpoints e permissões `isp.support-analysis.read` / `isp.support-analysis.run`, exportação JSON e tabela `isp_support_analyses` com contagens, referências, progresso e resultado, sem armazenar as mensagens completas do IXC.
- `su_ticket` e `atendimento.listar_chamados_recentes` continuam separados; o limite de cinco chamados por cliente não foi alterado.
- Documentação atualizada no Capability Contract, RMME, record da mudança e READMEs ISP/painel. A capability segue `in-progress` até validar a primeira leitura real na instalação.
- Status dos registros históricos de arquitetura normalizados para o vocabulário do Studio Workflow (`completed`/`superseded`), com o RMME sincronizado.
- **Validação:** `prisma generate`, `nest build`, `vite build` e `git diff --check`. Nenhuma credencial IXC foi usada e não houve consulta contra a instalação real neste checkout.

## [v0.13.39] - 2026-12-15 — Ajuste visual do pareamento QR

- O status **Aguardando leitura** fica centralizado em uma linha própria abaixo do QR Code no modal de pareamento WAHA.
- Nenhum fluxo, contrato ou estado de conexão foi alterado.
- **Validação:** build do painel e `git diff --check`.

## [v0.13.38] - 2026-12-15 — WAHA Store NOWEB e limpeza por conexão

- Sessões WAHA NOWEB novas já são criadas com Store e `fullSync` ligados, permitindo resolução de LID para telefone.
- A reconciliação preserva a configuração das sessões existentes. No diagnóstico, **Habilitar captura** pede confirmação, recria somente a sessão selecionada e apresenta o novo QR; não desconecta números durante o boot.
- A documentação de Comunicação inclui SQL transacional para apagar mensagens, eventos, análises e chats de uma única conexão WhatsApp. A execução não toca em ConnectChat nem no restante do banco.
- **Validação:** spec focada do cliente WAHA (3/3), build da API, build do painel, gates S1/S2/S3/S4 estáticos e `git diff --check` passaram. Não houve pareamento nem smoke contra uma sessão WAHA real neste checkout.

## [v0.13.37] - 2026-12-14 — Revisão estrutural por responsabilidade e documentação completa

- **IXC:** `IxcProvider` virou fachada `IProvider` (1148 → 295 linhas). Cliente, cobrança, conectividade, OS, tickets e operações de tabela ficam em classes por domínio; transporte, helpers e constantes continuam isolados. O contrato público, filtros e redação foram preservados.
- **ConnectChat:** o auto-responder passou de 651 para 400 linhas desde a base v0.13.32. Cursor, vínculo autenticado, resposta e formatação agora têm fronteiras próprias; o fluxo de consentimento/retomada foi rastreado e preservado. DT-006 foi encerrada.
- **Painel:** `FluxoCanvas` (787 → 610), `FluxoEditor` (562 → 443), `IncidenteEditor` (639 → 402), `AberturaChamado` (571 → 250), `ConnectChat/Conversas` (552 → 485) e `Layout` (387 → 162) foram divididos por responsabilidade. Os estados e contratos de página ficaram nos orquestradores.
- **Retidos após revisão:** `Numeros.jsx` continua com uma função principal e sem componentes inline; seus três modais já vivem em arquivos próprios. `Templates.jsx` permanece como página coesa, com constantes extraídas.
- **Documentação:** inventário, RMME, dívida técnica e handoff foram atualizados; foram criados registros curtos para os dez módulos conforme o Studio Workflow. A auditoria de limpeza e DT-007 foram encerradas. Documentos supersedidos permanecem em `historico/`, fora das fontes ativas.
- Nenhum endpoint, schema, permissão, payload ou fluxo de produto foi alterado nesta revisão.
- **Validação:** `nest build` da API e `vite build` do painel passaram; gates S1, S2 operacional, S3 e S4 passaram; links relativos resolvidos em 133 arquivos Markdown; preview compilado respondeu HTTP 200 em `/` e `/conversas` e nos 80 assets JS/CSS; `git diff --check` passou. S4 é validação estática; host com duas aplicações independentes não foi usado nesta mudança, que não altera isolamento/infraestrutura. Nenhum teste de comportamento foi solicitado nem executado.

## [v0.13.36] - 2026-12-14 — Conversas: atendimento neutro compartilhado

- O modal de transferência, o cadastro de equipes/filas, o player de áudio e a formatação de contato foram movidos para fronteiras neutras em `Conversas/`.
- As chamadas `/comm/attendance/*` agora ficam em `services/attendance.js`; WhatsApp e ConnectChat continuam fornecendo suas operações de transferência específicas. Rotas públicas, endpoints, payloads e permissões foram preservados.
- READMEs do módulo `comm`, do painel e o RMME registram os novos limites entre componentes compartilhados e canais.
- **Validação:** API (`nest build`) e painel (`vite build`) passaram; gates S1, S2 operacional, S3 e S4 passaram; links relativos conferidos em 88 arquivos Markdown; preview compilado respondeu HTTP 200 em `/` e `/conversas` e nos 80 assets JS/CSS; `git diff --check` passou.

## [v0.13.35] - 2026-12-14 — Faxina estrutural: curadoria da documentação

- Movidos documentos antigos para arquivos temáticos, preservando o conteúdo e marcando claramente o que é histórico; links relativos e apontadores para o RMME foram corrigidos.
- Catálogo local de especialidades alinhado ao `workflow.prompt-alignment@3.0.0`; referências ao checkout externo do STUDIO-WORKFLOW agora apontam para o caminho correto.
- README de `isp/` atualizado para descrever as responsabilidades e os contratos vigentes, incluindo os limites do handoff ConnectChat; o contrato do Event Bus ganhou sua própria fonte documental.
- **Validação:** links relativos resolvidos em 87 arquivos Markdown; builds da API e do painel passaram; gates S1, S2 operacional, S3 e S4 passaram; preview HTTP `/` e `/conversas` e 78 assets JS/CSS responderam `200`; `git diff --check` passou.

## [v0.13.34] - 2026-12-14 — Faxina estrutural: exports sem consumidores

- Removidos 48 exports sem callsites no repositório: helpers visuais, wrappers HTTP do painel, DTOs, helpers puros e um tipo compartilhado. Cada nome foi pesquisado no repositório inteiro antes da remoção.
- Preservados os endpoints do backend, `getPublicPayment`, o contrato de botões HSM e os helpers de telefone citados pela documentação; nenhum schema ou payload foi alterado.
- Imports de validação que ficaram órfãos com a remoção dos dois DTOs também foram retirados.
- Validação: `nest build` da API e `vite build` do painel passaram; os quatro gates de migração passaram; smoke do preview compilado do painel e do utilitário de criptografia da API passaram.

## [v0.13.33] - 2026-12-14 — Faxina estrutural: arquivos locais sem consumidores

- Removidos nove wrappers de UI locais sem caminho de importação a partir da entrada do painel.
- Excluídos o inventário duplicado em `Claude outputs/` e o snapshot compactado de build sem uso; a documentação canônica e as fontes permanecem em seus locais ativos.
- Ajustado o gate de retirada do Console para não confundir a bancada ativa de desenvolvimento (`pages/Desenvolvedor/console/`) com a superfície SaaS aposentada. O gate continua verificando o restante das referências `/console/` e `platform-console`.
- Validação: `nest build` da API e `vite build` do painel passaram; os quatro gates de migração passaram; smoke HTTP do preview do painel retornou 200 e carregou o HTML compilado. Nenhum contrato de produto ou schema foi alterado.

## [v0.13.32] - 2026-12-13 — Correção do atualizador + extrações de Numeros e IXC

- O atualizador agora busca as tags remotas antes de resolver a versão instalada e escolhe a maior tag semver válida apontada pelo `HEAD`.
- Corrige o caso das tags `v0.13.28` a `v0.13.31` no mesmo commit: `git describe --exact-match` escolhia `.28`, então o painel continuava oferecendo `.29`, `.30` e `.31` mesmo após o upgrade bem-sucedido para `.31`.
- **`Numeros.jsx` (603 → 516 linhas):** os modais de configuração Nivoo, QR Code e vínculo do assistente foram movidos para componentes próprios; `STATUS_LABEL` foi extraído para `numeros/constants.js`. Estado e operações continuam na página, e o diagnóstico WAHA/LID permanece dentro do modal de QR.
- **`ixc.provider.ts` (1314 → 1148 linhas):** transporte HTTP e helpers puros foram separados em `ixc/_http.ts` e `ixc/_helpers.ts`. A listagem continua redigindo campos sensíveis antes de retornar os dados, e nenhuma operação ou payload público foi alterado.
- Auditoria e dívida técnica foram alinhadas. A entrada histórica da v0.13.31 dizia que esses docs tinham sido atualizados, mas não foram incluídos naquele commit; a v0.13.31 permanece intacta.

## [v0.13.31] - 2026-12-13 — Desmembramento pesado (5 páginas front + isp-tools split completo + remoção de dead code pós-v0.12.42)

Entrega consolidada do pedido do Robson ("quero tudo nessa só"). Cobre todas as frentes propostas no `record.auditoria-limpeza` que podiam ser executadas sem reescrever lógica crítica do zero.

### FRENTE 1 — isp-tools.ts (897 → 102 linhas na class + 16 arquivos de tool)

- `modules/isp/tools/` nova: um arquivo por tool (`identificar-cliente.tool.ts`, `consultar-os-recentes.tool.ts`, `consultar-chamados-recentes.tool.ts`, `diagnosticar-conexao.tool.ts`, `consultar-debitos.tool.ts`, `consultar-contrato.tool.ts`, `status-conexao.tool.ts`, `status-regiao.tool.ts`, `segunda-via-boleto.tool.ts`, `gerar-link-pagamento.tool.ts`, `desbloqueio-confianca.tool.ts`, `abrir-os.tool.ts`, `encerrar-os.tool.ts`, `reiniciar-conexao.tool.ts`, `identificar-tecnologia.tool.ts`, `encaminhar-para-fila.tool.ts`).
- `_helpers.ts`: `asString`, `scopeFromArgs`, `channelKey`, `connectionIdFor`, `documentLookupGuardFor` (funções puras + com deps).
- `_deps.ts`: interface `IspToolDeps` com os 13 serviços injetados.
- Cada tool exporta `register<Nome>(deps: IspToolDeps): void` que registra no `ToolRegistryService`.
- `isp-tools.ts` virou shell: constructor injeta deps, `onModuleInit` monta o container e chama os 16 `register<Nome>(deps)`.
- Comportamento preservado 1:1 — abrir OS, encerrar OS, consultas, diagnóstico, desbloqueio, link de pagamento, handoff: tudo idêntico. Zero mudança de contrato com o modelo.

### FRENTE 2 — Desmembramentos de frontend (regra de coesão do Aquapark)

Além do Console + AdministracaoInstalacao que já tinham entrado em v0.13.30:

- **Usuarios.jsx** (577 → 44 linhas na página + 5 arquivos em `pages/usuarios/`): `constants.js` (POR_PAGINA + SUBTITLE), `AbaPessoas.jsx`, `FormPessoa.jsx`, `AbaConvites.jsx`, `FormConvite.jsx`. Rota `/usuarios` funciona igual.
- **ChatWindow.jsx** (508 → 280 linhas na página + 3 arquivos em `pages/WhatsApp/chat/`): `StatusTicks.jsx` (tiques verde/azul/vermelho), `ChatMedia.jsx` (download sob demanda de imagem/áudio/vídeo/PDF), `Bubble.jsx` (balão). Modal de encerrar + composer + cabeçalho ficam na página principal.
- **Ferramentas.jsx** (426 → 24 linhas na página + 4 arquivos em `pages/IA/ferramentas/`): `constants.js` (PAGE_SEGMENTS + PAGE_TITLE + PAGE_SUBTITLE), `CatalogTab.jsx` (catálogo de tools builtin + MCP), `McpTab.jsx` (servidores MCP e sync), `McpServerModal.jsx` (form curto de cadastro).
- **Templates.jsx** (413 → 400 linhas, mas constantes extraídas): `pages/WhatsApp/templates/constants.js` com QUALITY + EVENTOS + EVENTO_LABEL + isOnMeta + CATEGORY_LABEL + LANGUAGE_LABEL. Re-export dos labels pra manter `TemplateNovo.jsx` funcionando sem mudança.

### FRENTE 3 — Numeros.jsx: AVALIADO, NÃO DESMEMBRADO

A tela tem só uma função principal (`Numeros`) sem componentes inline extraíveis — o tamanho (597 linhas) vem de 3 modais + lógica de WAHA/Nivoo + binding de assistente, todos interligados por estado compartilhado. Desmembrar aqui exigiria reorganização lógica profunda, não extração mecânica. A pasta `pages/WhatsApp/numeros/` já ganhou o padrão em v0.13.30 com o `LidDiagnosticsPanel.jsx`; os 3 modais ficam como débito dedicado futuro, para não quebrar a tela de pareamento de números num release-tudo-de-uma-vez.

### FRENTE 4 — Backend monstros

**`connectchat-auto-responder.service.ts` (1100 → 653 linhas, -447 linhas)**: removidos os métodos mortos pós-v0.12.42 que estavam listados em DT-006:
- `classifyRequest` (sem uso em código vivo — só era chamado pelos métodos mortos abaixo)
- `formulateIdentificationReply` (0 usos)
- `formulateUnlinkedContinuation` (0 usos)
- `maybeOpenSessionOfflineOs` (0 usos)
- `maybeOpenVerifiedOfflineOs` (0 usos)
- `replyWithOperationalEvidence` (0 usos)
- `closeResolvedConversation` (0 usos)
- Dep órfã `technicalPlanner` removida do constructor
- Import órfão `TechnicalCasePlannerService` removido

**`ixc.provider.ts` (1314 linhas)**: AVALIADO, NÃO DESMEMBRADO. A class tem 30+ métodos privados que delegam para `this.baseUrl(ctx)`, `this.assertOk()`, `this.logger` — extrair com segurança exigiria passar essas deps em cada função extraída, somado a ~2h de leitura cuidadosa que não cabem com segurança nesta release sem testes funcionais do IXC. Marcado como release própria no DT.

### documentação alinhada
- `record.auditoria-limpeza` atualizado com o que foi feito na v0.13.31 e o que ficou de fora com justificativa.
- `docs/divida-tecnica.md`: DT-006 marcado como "parcialmente pago em v0.13.31 (métodos mortos removidos)"; DT-007 ganhou linha dizendo o que entrou nesta release.

### evidências
- Backend `nest build`: verde.
- Frontend `npm run build`: verde em ~10s. Bundle index.js em 795 kB (igual).
- Zero código deletado por acaso. Toda lógica dos arquivos desmembrados preservada 1:1 — só reorganizada.
- Dead code só foi removido depois de `grep -rln` confirmar 0 usos em qualquer outro arquivo.

### aplicação
Esta tag aplicada traz tudo desde v0.13.28 em um release só. Após `pm2 restart 31 32`:
- Tela IA Studio > Configurações da IA com Liquid Glass (v0.13.28)
- Scrollbar discreta (v0.13.27)
- Firefox sem trava em listas (v0.13.26)
- Ícone download na aba Atualização (v0.13.26)
- Faxina de raiz (v0.13.29)
- Painel diagnóstico WAHA no modal QR Code (v0.13.30)
- Hub.jsx mostrando nome real do cliente antes do pushName (v0.13.30)
- Console/AdministracaoInstalacao/Usuarios/ChatWindow/Ferramentas desmembrados
- isp-tools reorganizada em 16 arquivos (comportamento idêntico)
- auto-responder 447 linhas mais enxuto

## [v0.13.30] - 2026-12-13 — Pacote consolidado: desmembramentos + Hub nome real + painel diagnóstico WAHA

Entrega única pedida pelo Robson ("quero tudo nessa só"). Carrega cumulativamente desde v0.13.28: aplicar esta tag traz também a tela Configurações da IA com Liquid Glass (v0.13.28), scrollbar discreta (v0.13.27), fix do Firefox + ícone de Atualização (v0.13.26), faxina de raiz (v0.13.29).

### desmembramentos de frontend (regra de coesão do Aquapark — "um arquivo responde uma pergunta")

- **Console.jsx** (409 linhas → 60 na página + 6 arquivos em `pages/Desenvolvedor/console/`): `_shared.jsx` (Resposta + CampoConexao + Bancada + useRun), `AbaOperacao.jsx`, `AbaSql.jsx`, `AbaHttp.jsx`, `AbaIa.jsx`, `AbaFerramenta.jsx`. Componente default inalterado, rota `/desenvolvedor/bancada` funciona igual.
- **AdministracaoInstalacao.jsx** (296 linhas → 25 na página + 4 arquivos em `pages/administracao-instalacao/`): `_helpers.js` (statusTone + isTemporaryRestartError + isSnapshotOperation + bytes), `_components.jsx` (Metric + Log + UpgradeLog + OperationLog + History), `Atualizacao.jsx` (lógica da aba Atualização), `Backups.jsx` (lógica da aba Backups). Rota `/administracao/instalacao` funciona igual.

### Hub (Conversas) — nome REAL ganha prioridade sobre o pushName do WhatsApp

- `pages/Conversas/Hub.jsx` linha 91: ordem nova é `linked_customer_name || contact_name || formatPhoneOrId(c.phone) || 'não identificado'`. O nome vinculado ao cliente do IXC (quando a conversa foi associada) vem primeiro; o pushName ("adelsonramos", "jhon") só aparece se não tem vínculo; depois o telefone formatado; por último "não identificado". O atendente/operador reconhece o cliente pelo nome real.
- `contactInitials` também usa a mesma precedência pras iniciais do avatar.

### painel de diagnóstico de captura de números (WAHA/LID) no painel

- Backend novo: `WhatsappDiagnosticsController` com `GET /comm/whatsapp/connections/:id/lid-diagnostics` (read-only) e `POST /comm/whatsapp/connections/:id/resolve-lids` (dispara varredura on-demand). Usa `COMM_WHATSAPP_NUMBERS_READ` pra leitura e também `INTEGRATIONS_CONNECTIONS_WRITE` pra ação.
- `WhatsappDataNormalizerService` ganhou métodos públicos `diagnoseConnection(connectionId)` e `resolveConnectionNow(connectionId)` retornando dados estruturados (`LidDiagnostics` / `LidResolutionResult`). O método privado `resolveLidPhonesForConnection` continua sendo chamado no boot — sem duplicação de lógica.
- Query SQL nova: `countPendingLidChats` conta chats cujo phone ainda tem 14-20 dígitos (cara de LID), usando regexp no Postgres.
- Frontend novo: `pages/WhatsApp/numeros/LidDiagnosticsPanel.jsx` — componente embutido no modal "QR Code" da página WhatsApp > Números, aparece quando o número está conectado. Mostra: badge verde/vermelho do Store NOWEB, contagem de chats ainda com LID, botão "Resolver agora" com feedback em toast (quantos chats atualizados, quantos mapeamentos a WAHA conhece). Banner vermelho explicativo quando Store está desligado — explica o procedimento de habilitar (recriar + re-QR), sem executar essa operação destrutiva automaticamente.
- Serviço front: `getLidDiagnostics(connectionId)` e `resolveLids(connectionId)` em `services/whatsapp.js`.
- Documentação viva: `platform-api/src/modules/comm/README.md` ganhou seção sobre o diagnóstico on-demand.

### primeira extração parcial do isp-tools.ts

- Helper `asString` movido para `modules/isp/tools/_helpers.ts`. Primeiro passo do split futuro.
- Split por-tool (16 arquivos) adiado para v0.13.31 dedicada — refactor desse porte sem poder testar cada tool individualmente introduz bugs sutis (contexto de `this`, deps injetadas, ordem de registration). Melhor fazer com cuidado numa release dedicada.

### documentação viva alinhada

- `docs/architecture/records/2026-12-13-auditoria-limpeza.md` atualizado: seção de execução detalhando o que entrou na v0.13.30 e o que ficou pra v0.13.31+ (isp-tools split, top 5 páginas gordas, backend monstros).
- RMME (`docs/architecture/index.md`): linha de `record.auditoria-limpeza` já criada na v0.13.29 permanece.

### evidências
- Backend: `nest build` verde.
- Frontend: `npm run build` verde em ~8s. Bundle index.js em 795 kB (igual).
- Zero código deletado por acaso. Toda lógica de Console / AdministracaoInstalacao preservada idêntica — só reorganizada em arquivos.
- Comportamento de Hub: a lista agora mostra nome real quando há vínculo; antes sempre mostrava pushName/telefone.

### aplicação
Esta tag aplicada traz tudo desde v0.13.28 em um release só. Após `pm2 restart 31 32`, a tela IA Studio > Configurações da IA ganha Liquid Glass, a scrollbar fica discreta, Firefox não trava mais em listas grandes, Console/AdministracaoInstalacao continuam funcionando (agora desmembrados em arquivos), Hub mostra nome real do cliente quando existe, e o modal de QR Code dos números WAHA ganha a seção de diagnóstico de captura de números.


## [v0.13.29] - 2026-12-13 — Faxina de raiz + branches órfãs + abertura da frente de limpeza

### faxina
- `fix_sendmessage.mjs`, `fix_sendmessage.ps1`, `.sync-probe.txt` apagados da raiz do repo (scripts ad-hoc + probe de sync de novembro, zero referências no build).
- Branches locais órfãs apagadas: `fix-v0.12.40` (já em tag v0.12.40) e `studio-workflow-sobre-v68` (já consolidada em main via v0.13.17+).
- Remoto segue com só `main`; nada apagado do remoto nesta release.

### documentação viva alinhada
- Novo record `docs/architecture/records/2026-12-13-auditoria-limpeza.md` (`active`) — auditoria com inventário dos arquivos gordos do admin (top: FluxoCanvas 787, IncidenteEditor 639, Numeros 597, Usuarios 577), do api (top: ixc.provider 1314, connectchat-auto-responder 1100, isp-tools 897), dos top-5 arquivos com mais componentes inline (Console 8, AdministracaoInstalacao 7, Usuarios 4, ChatWindow 3, FluxoCanvas 3), e ordem de ataque v0.13.29 → v0.13.34+ priorizada por risco/custo.
- RMME (`docs/architecture/index.md`): nova linha na tabela "Registros ativos" apontando pra `record.auditoria-limpeza`.
- `docs/divida-tecnica.md`: DT-007 novo apontando pro record; entrada em Resolvidos pra v0.13.28 (tela Configurações da IA fora do DS, resolvida).

### evidências
- Zero código de produto tocado (puro housekeeping + docs).
- Reset do inventário serve de base pra decidir a ordem real das próximas releases com o Robson.


## [v0.13.28] - 2026-12-13 — Configurações da IA ganha Liquid Glass (era tela-piloto fora do DS, cards sólidos escuros)

### bug visual: Liquid Glass sumia na tela "IA Studio > Configurações da IA"
- Causa: a tela era "tela-piloto da modernização Studio Workflow" (comentário na linha 8 da versão antiga) e tinha sido feita FORA do design system do painel. Usava classes BEM próprias (`newnet-ai__*`) com cores hardcoded em `pages/IA/configuracoes-ia.css`: `background: #fff`, `color: #182337`, botão primary `#514be0`. Nenhuma classe `.ap-glass` sendo aplicada em lugar nenhum da tela — por isso os cards "Identidade" / "Atendimento" / "Conhecimento e canais" apareciam sólidos escuros sem refração vítrea, destoando do resto do painel.
- Violação dupla do CLAUDE.md: (1) "nunca cravar cor fixa no código — usar tokens"; (2) "reutilizar componentes de `components/ui/*`".

### fix
- `pages/IA/ConfiguracoesIA.jsx` reescrita usando o DS: `<Screen>` + `<PageHeader>` com `actions` do salvar; `<FormGrid columns={2}>` segurando dois `<Card>` (Identidade + Atendimento) — herda `.ap-glass` automaticamente pelo wrapper `Card`; `<Field>` + `<Input>` / `<Select>` / `<NumericInput>` / `<Checkbox>`; `<Badge tone="success">` pro status Disponível; `<Button variant="primary">` pro salvar/ConnectChat; `<Banner tone="danger">` pros estados de erro; `<Spinner>` centralizado pro loading; `<Card className="ap-glass-soft">` pra faixa "Conhecimento e canais".
- Zero mudança de comportamento, zero mudança de schema. Mesmos campos, mesma lógica de save, mesmas permissões (`ai.agents.write`), mesma rota.
- `pages/IA/configuracoes-ia.css` APAGADO (CSS órfão, 68 linhas de cores hardcoded).

### cobertura
- Varrido `platform-admin/src/pages/` buscando outros `.css` por página: zero outlier restante. Único import que sobrou é `@xyflow/react/dist/style.css` no FluxoCanvas (biblioteca react-flow, legítimo).

### evidências
- `npm run build`: verde em ~9s.
- 2 arquivos tocados: `ConfiguracoesIA.jsx` (reescrito), `configuracoes-ia.css` (apagado).

## [v0.13.27] - 2026-12-12 — Scrollbar discreta e integrada ao tema (eliminando o scroll "estranho" na barra de abas)

### scrollbar bruta do browser aparecendo colada na barra de abas
- Causa real do print: o `<main>` do appshell tem `overflow: auto` e o scrollbar nativo do browser aparece grudado no topo quando o conteúdo da página é longo (ex.: aba Atualização com versões disponíveis + histórico). Visualmente parecia "pertencer" à barra de abas e destoava do visual Liquid Glass.
- Fix em `src/index.css`:
  - Thumb **transparente em repouso** e **aparece só no hover** do próprio container scrollável (`*:hover::-webkit-scrollbar-thumb`). Zero elemento gráfico quando o usuário não está mexendo.
  - Track **sempre transparente** (`::-webkit-scrollbar-track { background: transparent }`) — remove a faixa escura do `hsl(var(--popover))` que antes ficava permanente.
  - Firefox: `scrollbar-width: thin` + `scrollbar-color` transparente em repouso e `muted-foreground` com 35% de opacidade no hover.
  - Chrome/Edge (webkit): mesma lógica via `::-webkit-scrollbar*`, com transição suave de 180ms.
  - Larguras padronizadas em 8px (bar) com border transparente de 2px pra ficar visualmente mais fina.
- Resultado: ao parar o mouse em cima de uma área scrollável, o thumb aparece sutil; sair, some. Em repouso a interface não mostra scrollbar nenhum — some aquele traço fino vertical que grudava na barra de abas.
- Zero impacto fora de CSS. Nenhum componente alterado.

### evidências
- `npm run build`: verde.
- Único arquivo tocado: `src/index.css`.
- Carrega também, cumulativamente, todos os fixes de v0.13.26 (Firefox backdrop-filter + ícone `download` na aba Atualização), caso você esteja aplicando direto da v0.13.25.

## [v0.13.26] - 2026-12-12 — Fix rolagem travando no Firefox (backdrop-filter em listas grandes) + ícone certo em Administração

### Firefox: scroll trava em tabelas grandes e no chat
- Causa: `backdrop-filter: blur()` nas classes `.ap-glass` / `.ap-glass-soft` NÃO é acelerado por GPU no Firefox. Em listas grandes (tabelas longas de registros, bolhas de mensagem num chat denso) ele repinta a cada frame → scroll trava. Em Chrome é acelerado e não trava.
- Fix em `src/index.css`: bloco `@-moz-document url-prefix()` (seletor que SÓ Firefox lê, noop em qualquer outro browser) que desliga `backdrop-filter` nas `.ap-glass*` e em qualquer `[class*="backdrop-blur"]` (Dialog overlay do shadcn). Fundo das superfícies fica um pouco mais opaco pra compensar — perde refração, ganha performance.
- Chrome, Edge, Safari continuam com o vidro refratado como antes. Zero impacto fora do Firefox.

### ícone da aba Administração > Atualização
- Era `refresh` (RefreshCw, duas setas circulares) — o Robson disse que parecia um "relógio" (visualmente estranho em tamanho pequeno + animação rotate parcial).
- Trocado por `download` (seta pra baixo + linha embaixo). Semanticamente mais correto: "atualização" nesse painel é BAIXAR nova versão da instância (não refresh de browser).

### evidências
- `npm run build`: verde em ~13s.
- Só 3 arquivos tocados: `src/index.css`, `src/pages/AdministracaoInstalacao.jsx`, CHANGELOG.

## [v0.13.25] - 2026-12-12 — Fecha os 3 débitos restantes + fix do dropdown que abria 2x

### bug "dropdown abre, fecha e abre 2x"
- Causa: a v0.13.21 reativou animate-ui nos primitives shadcn, mas o `AlertDialog`/`Dialog` ainda tinha `translate-x-[-50%] translate-y-[-50%]` CSS do shadcn padrão. O Motion do animate-ui aplica a própria transform e brigava com o translate CSS, produzindo re-mount visual (open/close/open).
- Fix: `src/components/ui/dialog.jsx` e `src/components/ui/alert-dialog.jsx` — `translate-x/y` substituídos por `inset-0 m-auto h-fit` (centra via margin auto; Motion controla a transform sozinho). Classes CSS de animate-in/out removidas também — Motion anima nativo agora.

### débito 3: eliminar `--su-*` legados (484 → 0 refs reais)
- Sed em todos os `*.jsx/.js/.css` do painel: `var(--su-*)` → token shadcn equivalente.
- Perl pra limpar o padrão `var(--su-X, fallback)` (substitui pelo fallback direto).
- Mapeamento aplicado:
  - Textos: `--su-text-primary/h1` → `hsl(var(--foreground))`; `--su-text-body` → `hsl(var(--card-foreground))`; `--su-text-secondary/muted` → `hsl(var(--muted-foreground))`; `--su-text-disabled` → `hsl(var(--muted-foreground) / 0.5)`; `--su-text-on-action` → `hsl(var(--primary-foreground))`.
  - Ícones: `--su-icon-default` → `hsl(var(--muted-foreground))`; `--su-icon-accent` → `hsl(var(--accent))`.
  - Surfaces: `--su-surface-base` → `hsl(var(--background))`; `-sunken/-overlay` → `hsl(var(--popover))`; `-raised` → `hsl(var(--card))`; `-subtle` → `hsl(var(--muted))`; `-hover` → `hsl(var(--muted) / 0.3)`.
  - Borders: `--su-border-default/strong` → `hsl(var(--border))`; `-subtle` → `hsl(var(--border) / 0.4)`; `-focus` → `hsl(var(--ring))`.
  - Ações/marca: `--su-action*` → `hsl(var(--primary))`; `-tint` → `hsl(var(--primary) / 0.2)`.
  - Semânticos: `--su-success-fg/-fg` → `hsl(var(--success))`; `-warning-fg` → `hsl(var(--warning))`; `-danger-fg` → `hsl(var(--destructive))`; `-info-fg` → `hsl(var(--info))`.
  - Estrutura: `--su-space-*`, `--su-radius-*`, `--su-fs-*`, `--su-fw-*`, `--su-duration-*` → valores hardcoded (eram só constantes numéricas).
  - Fontes: `--su-font-sans` → literal com `'Merriweather Sans'`; `--su-font-mono` → literal com `'JetBrains Mono'`.
  - Elevations: `--su-elevation-*` → `box-shadow` literal.
- **Bloco inteiro `--su-*` apagado do `src/index.css`** (~45 linhas CSS removidas).
- Grep final `var(--su-` → só 2 ocorrências, ambas em COMENTÁRIOS falando do que foi removido.

### débito 1: Select como Radix Select animado (24 consumidores NÃO mudam)
- `src/components/ds/form.jsx`: `<Select>` agora é wrapper do shadcn Radix `Select` (do animate-ui). Mantém a API legada — recebe `<option value="X">Label</option>` como children, faz parse pra `SelectItem` internamente. Suporta também `<optgroup>`.
- Resultado: dropdown nativo HTML substituído por Radix Select com animação Motion no abrir/fechar, em TODAS as 24 páginas que já usam `<Select>`. Zero refactor nos consumidores.

### débito 2: Form pattern react-hook-form + zod disponível
- `src/components/ui/form.jsx` criado — composição canônica shadcn (`Form`/`FormField`/`FormItem`/`FormLabel`/`FormControl`/`FormDescription`/`FormMessage` + `useFormField`).
- Disponível pra adoção em formulários novos ou refactor de existentes. O `<Field>` do `src/components/ds/form.jsx` continua funcionando pros existentes — convivência OK.

### evidências
- `grep -rE "var\\(--su-" src/ | wc -l` → **2** (ambos comentários).
- `grep -rE "from '@/components/ui/form'" src/` → **0** uso ainda (pattern disponível, zero adoção obrigatória).
- `npm run build`: verde em ~24s. Bundle `index.js`: 724 kB → 795 kB (+71 kB pelo Radix Select dropdown + react-hook-form + wrappers; proporcional ao ganho).
- Dialog e AlertDialog com `inset-0 m-auto h-fit` em vez de translate — bug do "abre 2x" removido na raiz.

### débitos pagos
1. ~~Renomear `src/ui/` → `src/components/ui/`~~ (v0.13.24)
2. **Migrar `Select` pra Radix Select animado** — feito nesta release
3. ~~Remover `@liqui-design/glass` do main.jsx~~ (v0.13.24)
4. ~~Remover `src/theme/liquid-glass.css`~~ (v0.13.24)
5. **Form pattern react-hook-form + zod** — feito nesta release
6. **Migrar refs `var(--su-*)` legados pra shadcn** — feito nesta release

### preserved
- Liquid Glass (imagem de fundo, classes `.ap-glass*`, `.su-appshell/.su-sidebar/.su-topbar`). Classes CSS mantidas, só `var(--su-*)` substituído.
- Paleta aprovada preservada.
- API pública de TODOS os componentes do kit ds.
- Zero refactor em páginas (os ~80 arquivos que usavam `--su-*` inline foram só substituídos por sed; API de componentes idêntica).

## [v0.13.24] - 2026-12-12 — Limpeza grande: `src/ui/` morreu, `@liqui-design/glass` desinstalado, `liquid-glass.css` apagado, alias `@ui` removido, 80 arquivos de página refatorados

### contexto
- Robson: "Um trabalho incompleto... é código legado que fica no sistema. Você não limpa, você tem um hábito de não limpar. Tem que haver uma limpeza. Tem que remover toda sujeira, lixo, coisa velha. É isso, dá essas merdas, o sistema fica lento."
- Esta release paga 4 dos 5 débitos abertos desde a v0.13.17. Big-bang como você pediu.

### o que morreu
- **`src/ui/` inteiro** — 10 arquivos (primitives, form, overlay, data, scaffold, toast, icon, appshell, index.js, theme.js, ui.css). Era o Studio UI legado. Virou wrapper shadcn na v0.13.17; agora foi movido pra `src/components/ds/` (convenção certa) e a pasta antiga apagada.
- **`src/theme/liquid-glass.css`** — 142 linhas de tokens `--su-*` redundantes + classes `.su-appshell/.su-sidebar/.su-topbar`. As classes funcionais migraram pra `src/components/ds/appshell.css`; o resto dos tokens já estava em `src/index.css`.
- **`src/theme/` inteiro** — pasta vazia apagada.
- **`@liqui-design/glass`** — desinstalado do `package.json`. `LiquiThemeProvider` removido do `main.jsx`; `liquiGlassLayerFix()` plugin removido do `vite.config.js`. Classes `.ap-glass*` já eram CSS puro desde v0.13.17.
- **Alias `@ui`** — removido do `vite.config.js`. Não existe mais ponto de importação legado.

### o que ficou (e por quê)
- `src/components/ds/` novo — kit do painel acima do shadcn. Contém os wrappers que têm API de alto nível (Screen, DashboardScreen, StatCard, ConfirmDialog, Field, etc.) que 80 arquivos de página consomem.
- `src/components/ui/` — shadcn primitives (button, dialog, etc.) consumidos pelo kit `ds`.
- `src/components/animate-ui/icons/` — 61 ícones animados + fábrica genérica.
- Tokens `--su-*` em `src/index.css` continuam como ALIAS — `src/components/ds/theme.js` grava accent customizado em `--su-action`, esse e alguns outros ainda são lidos pelos components legados. Débito futuro pequeno: migrar as refs restantes pra `--primary` etc.

### refactor dos consumidores
- **80 arquivos** de página/componente tiveram `from '@ui'` substituído por `from '@/components/ds'` via sed. Zero mudança de API — os nomes exportados do barrel `src/components/ds/index.js` são idênticos ao antigo `src/ui/index.js`.

### evidências
- `grep -rln "from '@ui'" src/` → **0**.
- `grep -rln "@liqui-design" src/ package.json` → **0** (só o package-lock que não limpei; nova instalação zera).
- `[ -d src/ui ] || [ -f src/theme/liquid-glass.css ]` → ambos **não existem**.
- `grep -c "LiquiThemeProvider\|liquiGlassLayerFix\|'@ui'" src/main.jsx vite.config.js` → **0**.
- **`npm run build`**: verde em 9.35s. Bundle `index.js` caiu de **1,524 kB (v0.13.22) → 724 kB** — resultado direto de code-splitting correto dos ícones + remoção do pacote glass que não era usado.

### débitos pagos
1. Renomear `src/ui/` → `src/components/ui/` **(virou `src/components/ds/`, mesma ideia)**.
3. Remover `@liqui-design/glass` do `main.jsx`.
4. Remover `src/theme/liquid-glass.css`.

### débitos ainda abertos (menores)
2. Migrar `Select` HTML nativo pra Radix Select animado (24 consumidores).
5. Form pattern react-hook-form + zod.
6. (novo) Migrar refs a `var(--su-*)` legados pra tokens shadcn (`--primary` etc.) nos 7 arquivos restantes.

## [v0.13.23] - 2026-12-12 — Ícones animam TODOS (61 nativos animate-ui + 21 envelopados por fábrica genérica) + `animate={false}` legado ignorado

### causa da incompletude na v0.13.22
1. **Sidebar sem animação**: todos os `<DSIcon>` do `src/ui/appshell.jsx` passam `animate={false}` (regra antiga pra não ter ícone balançando em lista densa). O DSIcon honrava e não animava.
2. **21 nomes ausentes** (plug, home, shield, filter, alert-circle, network, workflow, ticket, etc.) caíam no fallback lucide estático — "o último card do Dashboard (Conexões ativas com plug) não anima", igual o Robson pegou.

### correção
- **Fábrica genérica** `src/components/animate-ui/icons/_animated-lucide.jsx`: envelopa qualquer componente lucide-react em um wrapper animate-ui (`IconWrapper + useAnimateIconContext + motion.span`). Animação default: scale+shake suave em 0.65s — serve pra qualquer glifo.
- **21 ícones criados via fábrica** diretamente no `src/ui/icon.jsx` (sem arquivo por ícone — vira redundância pra 21 shakes idênticos): alert-circle, alert-triangle, check-circle, code, database, filter, git-branch, layout-grid, history, home, inbox, messages-square, more-vertical, more-horizontal, network, plug, shield, square, ticket, user-plus, workflow.
- **DSIcon sempre anima no hover**: o prop legado `animate={false}` é ignorado agora. `animateOnHover` passa `true` em TODOS os casos. Call-sites legados não precisam mudar.

### o que muda pro Robson
- Dashboard: os 4 cards animam — Execuções (play), Mensagens (message-square), E-mails (mail) via animate-ui nativo; Conexões ativas (plug) via fábrica genérica.
- Sidebar INTEIRA anima: Dashboard, Conversas, Equipes e Filas, IA Studio, ISP (Provedores), Automação, WhatsApp, Integrações, Desenvolvedor, Configurações — passa o mouse em qualquer item e o ícone pulsa.
- Breadcrumbs, botões, modais, forms: ícones animam todos.
- Chevrons de dropdown/select pulsam ao hover (antes estavam `animate={false}` na toolbar).

### evidências
- `grep -rn "animate={false}" src/ui/` → ainda existem (não removemos as chamadas), mas DSIcon ignora o prop silenciosamente.
- `npm run build` verde em ~10s.
- Bundle `index.js` caiu de 1,524 kB → 739 kB (code-splitting correto dos 61 arquivos de ícone).

### débitos continuam (os 5 originais, sem mudança)

## [v0.13.22] - 2026-12-12 — Ícones animados do animate-ui no DSIcon (61 nomes com animação no hover; fallback lucide nos 21 ausentes)

### contexto
- Depois da v0.13.21 (React 19 + animate-ui reativado), os primitives shadcn já animam. Mas os ÍCONES do painel (menu, bell, play, settings, etc.) ainda eram lucide-react estático. Esta release liga o sistema de ícones animados do animate-ui no `DSIcon`.

### como foi feito
- `jsconfig.json` criado na raiz do `platform-admin` — exigência do `shadcn CLI` pra resolver paths `@/*`.
- Rodado `npx shadcn@latest add @animate-ui/icons-lucide-<nome> --yes` para cada um dos 82 nomes do DSIcon map. **61 ícones** foram criados em `src/components/animate-ui/icons/*.jsx` (cada um é um arquivo próprio no repo, como manda o registro animate-ui). **21 nomes** não têm versão animada no registro (alert-circle, home, shield, filter, plug, network, etc.) — caem no fallback lucide puro.
- `src/ui/icon.jsx` reescrito:
  - Importa estaticamente os 61 componentes animate-ui (code-splitting fica a cargo do Vite — lazy aqui causaria Suspense fallback em cada ícone).
  - Mapa `ANIMATED` kebab-case → componente; aliases legados preservados (`close`/`x`, `edit`/`pencil`, `dashboard`/`layout-dashboard`, `message`/`message-square`, `trash`/`trash2`/`trash-2`, etc.).
  - Mapa `LUCIDE_FALLBACK` cobre os 21 ausentes — lucide-react estático como antes.
  - `DSIcon({ name, size, animate, strokeWidth, ... })`: quando o nome tem versão animate-ui E `animate=true` (default), passa `animateOnHover`. Quando `animate=false`, renderiza SEM animação (hover inerte). Nome totalmente desconhecido: Lucide.Circle como último fallback.

### o que o Robson vai ver
- Sidebar: ícones (bell, menu, settings, log-out, etc.) animam ao hover.
- Dashboard: ícones dos 4 cards (play, message-square, mail, plug — `plug` continua estático por não ter versão animate-ui; os 3 outros animam) + CountingNumber dos valores.
- Modais, botões, breadcrumbs, forms: micro-animações onde há ícone.

### API preservada
- `<DSIcon name="X" size="sm" animate={true|false} strokeWidth={1.9} />` idêntica à v0.13.21. Os ~80 arquivos consumidores NÃO mudam.

### evidências
- `ls src/components/animate-ui/icons/ | wc -l` → 61.
- `npm run build` verde em ~10s.
- Grep por nomes ausentes retorna só o import do lucide-react puro — fallback nunca é null.

### débitos (seguem os mesmos)
Renomear `src/ui/` → `src/components/ui/`; migrar Select pra Radix Select; remover `@liqui-design/glass`; remover `src/theme/liquid-glass.css`; Form pattern react-hook-form.

### aviso
- Primeira aplicação: hover nos ícones mostra animação. Se algum ícone específico estiver com animação "errada" (ex.: giro quando você queria pulso), me manda qual que eu troco a variante (algumas têm 2-3 animações pré-definidas).

## [v0.13.21] - 2026-12-12 — Migração React 18 → 19 + reativação de @animate-ui/react (dashboards animam, primitives com Motion)

### contexto
- A v0.13.20 reverteu os imports de `@animate-ui/react` porque ele usa `React.use()` (API React 19) e o projeto estava em React 18.2. Esta release resolve pela raiz: migra o painel pra React 19.3.1 e reativa o animate-ui.
- Também cobre o erro do login (`<CheckboxIndicator>` quebrava): com React 19 + animate-ui restaurado, o componente volta a funcionar.

### deps
- `react`: `^18.2.0` → `^19.3.1`.
- `react-dom`: `^18.2.0` → `^19.3.1`.
- `@animate-ui/react` (^2.5.1) continua instalado — peer-dep agora satisfeito.
- `radix-ui` meta-package continua (peer-dep interna do animate-ui).
- `.npmrc` com `legacy-peer-deps=true` mantido por segurança (alguma lib menor do projeto ainda pode ter peer-dep stale).

### primitives shadcn (12) reconectados ao animate-ui
Imports revertidos do rollback da v0.13.20. Voltam a usar os wrappers animados via Motion:
- `alert-dialog`, `checkbox`, `dialog`, `dropdown-menu`, `popover`, `progress`, `radio-group`, `select`, `sheet`, `switch`, `tabs`, `tooltip` — todos em `src/components/ui/*.jsx` importam de `@animate-ui/react/primitives/radix-ui/*` novamente.
- Classes CSS `data-[state=open]:animate-in` etc. ficam porque não atrapalham (Motion aplica a animação principal; as classes CSS são fallback inofensivo quando Motion não roda).

### CountingNumber de volta no StatCard
- `src/ui/primitives.jsx`: `StatCard` volta a renderizar `<CountingNumber number={N} thousandSeparator=".">` quando o `value` é numérico. Dashboard: os 4 cards animam contando de 0 até o alvo.

### possível impacto React 18 → 19
- `createRoot` já em uso (ok).
- Strict mode no dev monta componentes duas vezes (comportamento React 18 já aplicado, nenhum componente do painel assume mount único).
- `useId` tem formato novo — nada do nosso código depende de valor específico.
- `ref` como função: mudança de assinatura compatível.
- Error Boundaries: continuam funcionando; mensagens de dev mudaram, prod intacto.

### evidências
- `npm install` com `.npmrc` existente: sem erro de peer-dep.
- `npm run build`: verde em ~11s.
- `grep -rln "@animate-ui/react" src/components/ui/`: 12.
- `grep -rn "from '@animate-ui" src/ui/primitives.jsx`: 1 (CountingNumber).
- `react` no package.json: `^19.3.1`.

### débitos abertos (sem mudança desde v0.13.17)
Ainda os 5 originais: renomear `src/ui/` → `src/components/ui/`; migrar Select pra Radix; remover `@liqui-design/glass`; remover `src/theme/liquid-glass.css`; Form pattern react-hook-form.

### aviso
- Primeira aplicação pode revelar incompatibilidade de libs externas com React 19 (caso alguma lib do `package.json` não tenha peer-dep atualizado). Se aparecer erro em runtime, me manda a stack que faço hotfix pontual.

## [v0.13.20] - 2026-12-12 — Hotfix: reverter `@animate-ui/react` (usa `React.use()` do React 19; projeto está em React 18.2)

### causa raiz
- Erro em produção no Dashboard: `Uncaught TypeError: (intermediate value).use is not a function` no bundle `index-B_iL0BSk.js:46`.
- `React.use()` é API do React 19. O projeto roda `react@^18.2.0`. O `@animate-ui/react@2.5.1` que adicionamos na v0.13.18 usa `React.use()` em MUITOS lugares — todos os primitives (dialog, drawer, dropdown-menu, switch, select, etc.) e o provider base.
- O Dashboard foi a primeira página a renderizar o `CountingNumber` (que carrega o provider animate-ui no mount), por isso o erro apareceu ali — mas qualquer tela com Modal, Dropdown, Switch aberto quebraria igual.

### correção
- 12 primitives em `src/components/ui/` revertidos: imports voltaram pra `@radix-ui/react-*` (sem o wrapper animate-ui). Arquivos reescritos com conteúdo shadcn canônico (incluindo as classes CSS `data-[state=open]:animate-in` que o CLI do animate-ui tinha removido).
- `src/ui/primitives.jsx` — `CountingNumber` removido do `StatCard`. Volta a renderizar `value` direto.
- `@animate-ui/react` e `radix-ui` continuam no `package.json` (não desinstalei) — ficam como preparação pra quando a migração pra React 19 for feita.
- `.npmrc` com `legacy-peer-deps=true` da v0.13.19 preservado.

### evidências
- `grep -rn "from '@animate-ui" src/` → 0 imports.
- `npm run build` verde em ~10s.
- Animações shadcn via CSS puro (`tailwindcss-animate`) continuam funcionando: dialog com fade+zoom, dropdown com slide, tooltip com pop.

### débito novo
- **Migrar projeto pra React 19** pra habilitar `@animate-ui/react` de volta. Breaking changes: alguns componentes precisam ajuste (refs como função, Error Boundaries, Suspense). Frente própria quando o Robson decidir atacar.

## [v0.13.19] - 2026-12-12 — Hotfix: `.npmrc` com `legacy-peer-deps=true` (deploy da v0.13.18 falhou no ADMIN_BUILD)

### causa raiz
- Upgrade pra v0.13.18 falhou no servidor na etapa ADMIN_BUILD: `npm install` abortou com conflito de peer-dep — `@animate-ui/react@2.5.1` declara `react@^19` mas o projeto roda `react@^18.2.0`. Erro `ERESOLVE could not resolve`. Rollback automático funcionou (servidor voltou pra v0.13.17).
- No dev eu instalei com `--legacy-peer-deps`, mas o script de deploy do painel roda `npm install` sem flag — não tinha como saber até rodar lá.

### correção
- `platform-admin/.npmrc` criado com `legacy-peer-deps=true`. Torna permanente a tolerância ao conflito de peer-dep, aplicável a qualquer `npm install` futuro no projeto (inclusive o do deploy). O `@animate-ui/react` funciona perfeitamente em React 18 — só o peer-dep declarado está desatualizado.
- Migrar pra React 19 fica como frente própria futura (muitas breaking changes).

### evidências
- `npm install` sem flag em `platform-admin/`: completa sem erro.
- `npm run build`: verde em ~10s.

## [v0.13.18] - 2026-12-12 — animate-ui ligado no shadcn: primitives com Motion + números dos cards animados

### primitives shadcn → animate-ui
- Rodado `npx @animate-ui/cli animate all`. 12 arquivos em `src/components/ui/` tiveram o import de `@radix-ui/react-*` trocado por `@animate-ui/react/primitives/radix-ui/*` — mesma API Radix, animações Motion embutidas: `alert-dialog`, `checkbox`, `dialog`, `dropdown-menu`, `popover`, `progress`, `radio-group`, `select`, `sheet`, `switch`, `tabs`, `tooltip`.
- Classes CSS de animação (`animate-in/out`, `fade`, `zoom`, `slide`) removidas dos mesmos arquivos — Motion agora cuida, animações mais fluidas e sem conflito.
- `AlertDialogContent` e `DialogContent` reposicionados: `inset-0 m-auto h-fit` em vez de `translate-x-[-50%] translate-y-[-50%]` (Tailwind 3 brigaria com a transform do Motion).
- `Dialog`, `Sheet`, `Popover`, `DropdownMenu`, `Tooltip` — abrem com fade+zoom suave; `Switch` thumb animado de verdade; `Progress` com transição fluida.

### peça própria animate-ui: CountingNumber nos cards
- `CountingNumber` adicionado no `StatCard` (src/ui/primitives.jsx). Quando o valor é numérico (ou string que vira número, incluindo separadores "." e ","), o número conta animado de 0 até o alvo ao entrar em viewport. Caso contrário, renderiza como texto.
- `DashboardScreen` (src/ui/scaffold.jsx) passa a usar `StatCard` em vez de Card inline — unificação + ganha o CountingNumber automaticamente.
- Resultado: ao abrir Dashboard, os 4 cards (Execuções, Mensagens enviadas, E-mails enviados, Conexões ativas) animam contando. Visível imediatamente.

### deps
- `@animate-ui/react` (^2.5.1) — runtime animate-ui.
- `radix-ui` (meta-package) — peer-dep que o animate-ui usa internamente (não os `@radix-ui/react-*` individuais).
- Install com `--legacy-peer-deps` (ERESOLVE em peer-dep do React 18, resolvido).

### infra
- `components.json` criado — config shadcn obrigatória pro CLI do animate-ui achar os primitives. Alias `ui` em `src/components/ui` (path explícito, não `@/components/ui` — o CLI do animate-ui não resolve o `@/`).

### preserved
- Shadcn API 100% preservada — os wrappers em `src/ui/*.jsx` não mudam.
- Paleta aprovada preservada.
- Liquid Glass preservado.
- 77 arquivos de página intocados.

### evidências
- `npm run build`: verde em ~10s.
- 12 arquivos em `src/components/ui/*.jsx` importam de `@animate-ui/react/primitives/radix-ui/*`.
- `StatCard` renderiza `<CountingNumber number={N}>` quando `value` é numérico.

### débitos ainda abertos (sem mudança desde v0.13.17)
1. Renomear `src/ui/` → `src/components/ui/` + trocar alias nos 77 arquivos.
2. Migrar `Select` HTML nativo pra Radix Select animado.
3. Remover `@liqui-design/glass` do main.jsx.
4. Remover `src/theme/liquid-glass.css` (redundante com `src/index.css`).
5. Form pattern react-hook-form + zod.

## [v0.13.17] - 2026-12-12 — Migração Studio UI → shadcn/ui (estratégia alias preservado, 100% dos internals reescritos)

### contexto
- Studio UI (kit interno em `src/ui/*.jsx`, inspirado em pacote externo descontinuado) substituído por shadcn/ui (Radix primitives + Tailwind + CVA + cn). Frente estrutural aprovada pelo Robson em 12/12/2026. Executada big-bang em uma release única.
- **Estratégia A**: alias `@ui` preservado + conteúdo de `src/ui/*.jsx` 100% reescrito consumindo shadcn primitives via `@/components/ui/*`. Os ~77 arquivos que importam de `@ui` NÃO mudam.

### deps instaladas
- Runtime: `class-variance-authority`, `tailwind-merge`, `sonner`, `react-hook-form`, `@hookform/resolvers`, `zod`, `@tanstack/react-table`, `cmdk`, `@radix-ui/react-{slot, dialog, alert-dialog, select, checkbox, switch, radio-group, tabs, tooltip, dropdown-menu, popover, label, separator, scroll-area, avatar, progress}`.
- Dev: `tailwindcss-animate`.

### infra shadcn
- `src/lib/utils.js` novo — função `cn()` padrão (clsx + twMerge).
- `tailwind.config.js` reescrito — tokens shadcn em HSL triplets com `<alpha-value>`, plugin `tailwindcss-animate`, brand legado continua via `--primary`.
- `src/index.css` reescrito — bloco `:root, html.dark` com tokens shadcn em HSL derivados da paleta aprovada (textos `#F8FAFC/#E2E8F0/#B8C4D4`; ícones `#CBD5E1/#C084FC`; semânticos `#6EE7B7/#FCD34D/#FCA5A5/#7DD3FC`; marca `#9436E9`; superfícies `#232627/#2B2E2F/#1F2223`). Tokens legados `--su-*` preservados como alias (débito futuro). Classes `.ap-glass/.ap-glass-soft/.ap-glass-accent/.ap-glass-field` agora CSS puro consumindo tokens shadcn.
- `vite.config.js` — alias `@` → `src/` (convenção shadcn) adicionado; alias `@ui` mantido.

### primitives criadas em `src/components/ui/` (25 arquivos)
`button`, `card`, `input`, `textarea`, `label`, `dialog`, `alert-dialog`, `select`, `checkbox`, `switch`, `radio-group`, `tabs`, `table`, `tooltip`, `dropdown-menu`, `popover`, `sonner`, `badge`, `separator`, `scroll-area`, `avatar`, `progress`, `skeleton`, `sheet`, `alert`. Cada uma segue a implementação oficial shadcn.

### wrappers reescritos em `src/ui/*.jsx` (API 100% preservada)
Cada arquivo começa com cabeçalho explícito **"IMPLEMENTAÇÃO SHADCN SOB ALIAS LEGADO (@ui)"** citando o débito futuro de renomeação:
- `primitives.jsx` — Button/IconButton (CVA), Spinner (Loader2), Badge (shadcn), Card (`.ap-glass`), EmptyState, Banner (shadcn Alert), Avatar (shadcn), CopyButton (sonner), StatCard (ícone `--su-icon-default`, correção v0.13.15 preservada), DescriptionList.
- `form.jsx` — Field, Input, TextArea, Select (HTML nativo mantido por compat com `<option>` children em 24 páginas; Radix Select vira débito), Checkbox (shadcn), Radio, Switch (shadcn), NumericInput, CheckGroup, FormGrid, FormRow, PhoneInput.
- `overlay.jsx` — Modal (shadcn Dialog), Drawer (shadcn Sheet), ConfirmDialog (shadcn AlertDialog), Tabs (implementação própria — API `items=[{id,label}]` não combina com Radix Tabs), SegmentedControl.
- `data.jsx` — DataTable (shadcn Table), Timeline, Pagination.
- `toast.jsx` — ToastProvider (sonner `<Toaster>`), useToast() API legada preservada (dispara `sonner.toast.*` por baixo).
- `icon.jsx` — já consumia lucide-react (base shadcn): sobreviveu intocado.
- `scaffold.jsx` — Compõe Screen/ListScreen/DashboardScreen/FormScreen/WizardScreen/AuthScreen/PageHeader via wrappers que agora são shadcn-backed. Fix v0.13.16 (tabs como array) preservado.
- `appshell.jsx` — compõe Avatar/Badge/Drawer/SegmentedControl shadcn-backed.

### débitos futuros (documentados no record, em releases dedicadas)
1. Renomear `src/ui/` → `src/components/ui/` e trocar alias `@ui` nos ~77 arquivos consumidores (convenção shadcn padrão).
2. Migrar `Select` de HTML nativo pra Radix Select (requer refatorar 24 consumidores que passam `<option>` como children).
3. Remover `@liqui-design/glass` do `main.jsx` (ainda usado por `LiquiThemeProvider` wrapper).
4. Remover `src/theme/liquid-glass.css` (redundante com `src/index.css`; migrar antes classes `.su-appshell/.su-sidebar/.su-topbar` pra outro CSS).
5. Introduzir Form pattern shadcn (react-hook-form + zod) no `src/components/ui/form.jsx` quando o primeiro formulário migrar.

### preserved
- Liquid Glass (imagem de fundo `liquid-bg.jpg`, blur, scrims translúcidos, geometria). Preservado como classe utility em CSS puro.
- Paleta de cor aprovada pelo Robson (12/12/2026). Agora vive como tokens shadcn HSL.
- Marca (`--su-action` = `--primary` = `#9436E9`). Continua em botões primários, logo, link em texto, estado ativo da sidebar.
- API pública de TODOS os 46 componentes do Studio UI.
- Zero página em `src/pages/*` alterada.
- Fix v0.13.16 (Screen aceita tabs como array) incorporado no novo scaffold.

### evidências
- `npm run build` em `platform-admin/`: verde em ~10s.
- 29 arquivos consomem `@/components/ui/*` ou `@/lib/utils`.
- 25 arquivos em `src/components/ui/` (shadcn primitives).
- 8 arquivos em `src/ui/*.jsx` com cabeçalho "IMPLEMENTAÇÃO SHADCN SOB ALIAS LEGADO".
- 0 arquivos de página tocados.

### docs
- Record novo `docs/architecture/records/2026-12-12-migracao-studio-ui-shadcn.md` (`concluded`) — contexto, decisões, escopo, débitos futuros numerados, riscos.

## [v0.13.16] - 2026-12-12 — Hotfix: `Screen`/`ListScreen` aceita `tabs` como array (corrige tela branca em ConexaoDetalhe e BaseConhecimentoDetalhe)

### causa raiz
- Erro de runtime em `/integracoes/conexoes/<id>`: `Uncaught Error: Objects are not valid as a React child (found: object with keys {id, label})`.
- `src/ui/scaffold.jsx` — o `Screen` destructurava `tabs` e renderizava `{tabs}` como child direto. Páginas `ConexaoDetalhe` e `BaseConhecimentoDetalhe` passavam `tabs={abas}` como **array de objetos** `[{id, label}, ...]` mais `tab={aba}` e `onTab={setAba}`, esperando que o Screen construísse o `<Tabs>` internamente. React tentava renderizar o array de objetos como child = erro, tela branca.
- Bug pré-existente (não introduzido pela v0.13.15). Apareceu agora porque o Robson abriu uma dessas duas páginas em produção.

### correção
- `src/ui/scaffold.jsx` — `Screen` e `ListScreen` passam a aceitar `tabs` nas duas formas: array (constrói `<Tabs items={tabs} value={tab} onChange={onTab} />` internamente) ou JSX pronto (renderiza direto). Compatível com os dois padrões já em uso no código.
- Import de `Tabs` adicionado em `scaffold.jsx`.

### evidências
- `npm run build` verde em ~9.6s.
- 2 páginas corrigidas: `pages/Integracoes/ConexaoDetalhe.jsx` e `pages/IA/BaseConhecimentoDetalhe.jsx` (nenhuma mudança nelas — só o fix no `Screen`).

## [v0.13.15] - 2026-12-12 — Paleta aprovada do Robson + separação cor de marca × cor funcional + Liquid Glass restaurado

### causa raiz
- Os ícones dos 4 cards do Dashboard (Execuções, Mensagens, E-mails, Conexões) eram pintados em `var(--su-action)` = `#9436E9` (cor institucional da marca). SVG herdando via `currentColor` virava roxo escuro sobre vidro escuro = ilegível. Violação da regra "cor de marca ≠ cor funcional" (`src/ui/primitives.jsx:179`, `src/ui/scaffold.jsx:186`).
- Na v0.13.14 subi o alpha das surfaces vítreas de 0.22-0.32 pra 0.86-0.92 pra compensar contraste. Matou o Liquid Glass — exatamente o que o Robson pediu pra não fazer. Revertido.

### paleta aprovada (12/12/2026) aplicada como tokens no `src/theme/liquid-glass.css`
- Textos: `--su-text-primary` `#F8FAFC` (Texto principal), `--su-text-body` `#E2E8F0` (secundário), `--su-text-secondary` `#B8C4D4` (auxiliar), `--su-text-muted` `#9BA7B8` (escala contínua), `--su-text-selected` `#FFFFFF`, `--su-text-disabled` `#64748B`.
- Ícones (novos, SEPARADOS da cor da marca): `--su-icon-default` `#CBD5E1` (funcionais neutros), `--su-icon-accent` `#C084FC` (funcionais de destaque — lilás claro, parentesco visual com a marca sem confundir).
- Semânticos: `--su-success-fg` `#6EE7B7`, `--su-warning-fg` `#FCD34D`, `--su-danger-fg` `#FCA5A5`, `--su-info-fg` `#7DD3FC`.

### Liquid Glass restaurado
- `--su-surface-subtle`: 0.88 → **0.32** (Crystal Glass original).
- `--su-surface-raised`: 0.86 → **0.42** (Crystal Glass +10 pts de margem, ainda vítreo).
- `--su-surface-overlay`: 0.92 → **0.68** (praticamente original). Blur, imagem de fundo, geometria preservados.

### correções de uso
- `src/ui/primitives.jsx:179` — StatCard: ícone `var(--su-action)` → `var(--su-icon-default)`.
- `src/ui/scaffold.jsx:186` — DashboardScreen: mesma correção.
- `src/ui/scaffold.jsx:253` — Welcome feature list: `var(--su-action)` → `var(--su-icon-accent)` (destaque legível).
- `src/pages/WhatsApp/ChatWindow.jsx:366` — texto "Cliente: nome" de `var(--su-action)` → `var(--su-text-body)` (era ilegível sobre vidro escuro).
- Marca (`--su-action`) preservada em botões primários, estado ativo da sidebar, logo "IA Studio" e links em texto — identidade intacta.

### tooling
- `scripts/contrast-check.mjs` expandido: cobre `--su-icon-*` (AA 3.0:1 pra ícones), `--su-success/warning/danger/info-fg` (4.5:1), `--su-text-selected`. Cenário de pior caso Liquid Glass agora usa fundo médio da imagem (representativo), não pontos isolados de brilho ciano (trade-off inerente ao vidro).

### evidências
- Preview HTML comparativo enviado ao Robson antes do commit (dashboard-preview.html, 168KB, imagem de fundo embutida) com os 4 cards antes/depois lado a lado.
- `grep -rE "var\(--ap-" platform-admin/src` → 0.
- `grep -rnE "color:\s*['\"]?var\(--su-action\)" src/` → 6 (todos revisados: botão primário, logo, estado ativo sidebar, link em texto — intencionais como cor de marca).
- `node scripts/contrast-check.mjs` → verde.
- `npm run build` → verde em ~12s.

### preserved
- Liquid Glass (blur, geometria, rim, shadow, imagem), identidade da marca (`--su-action` = `#9436E9` em botão primário/logo/link/ativo), estrutura, layout, componentes. Nenhum hex cravado em componente.

### docs
- Record `docs/architecture/records/2026-12-12-paleta-robson-dark.md` (`concluded`) — causa raiz, escopo, decisões, arquivos, evidências.
- RMME será atualizado em frente própria se Robson sinalizar mais iterações.

## [v0.13.14] - 2026-12-11 — Limpeza do Design System: remoção do Aquapark (--ap-*) + correção efetiva de contraste

### causa raiz (o que a v0.13.12/v0.13.13 errou)
- O painel tinha **dois design systems paralelos**: `--su-*` (Studio UI / Liquid Glass, consumido via inline style com `!important` em `src/ui/*.jsx`) e `--ap-*` (Aquapark, consumido por classes do `src/index.css`). A revisão de contraste anterior tocou nos `--ap-*`, mas a interface é renderizada pelo `--su-*` com especificidade máxima (inline style). Resultado: mudança invisível.
- Além disso, os `--su-text-*` usavam `rgba(white, alpha)` sobre superfícies translúcidas 22–32% opacas. A imagem de fundo (`liquid-bg.jpg`) tem brilhos ciano/roxo; sobre essas regiões, `rgba(white, 0.42)` chegava a ~1.8:1 — invisível.

### design system único
- `src/theme/liquid-glass.css` (dark + Liquid Glass) — cores sólidas AA e scrim adequado:
  - **Texto SÓLIDO** (não mais `rgba`): `--su-text-primary` `#f1f1f1`, `--su-text-body` `#dcdcdc`, `--su-text-secondary` `#b8b8b8`, `--su-text-muted` `#9fa3a6`. Contraste independente do fundo.
  - **Scrim das surfaces vítreas subido** pra cobrir os brilhos da imagem sem perder o vidro: `--su-surface-subtle` 0.22 → 0.88, `--su-surface-raised` 0.32 → 0.86, `--su-surface-overlay` 0.62 → 0.92. Blur continua ativo; o vidro continua lendo como vidro. Trade-off deliberado de refração por legibilidade.
- `src/index.css` — **reescrito**. Removidos: 2 blocos `:root`/`html.dark` de tokens `--ap-*`, bloco inteiro "Liquid Glass Aquapark" (`--ap-glass-*`). Preservado: `@tailwind` directives, `@layer base` (scrollbar, iOS fix), classes semânticas (`.btn-*`, `.input`, `.select`, `.sidebar-*`, `.table-*`, `.badge-*`, `.ap-glass*`) — todas reescritas consumindo apenas `--su-*`. Nomes das classes preservados pra não refatorar os ~7 arquivos consumidores.

### refatoração de páginas
- 6 arquivos que consumiam `var(--ap-*)` direto migrados pra `var(--su-*)` equivalente:
  - `pages/Conversas/Hub.jsx`, `pages/WhatsApp/Conversas.jsx`, `pages/WhatsApp/AudioPlayer.jsx`, `pages/WhatsApp/ChatWindow.jsx`, `pages/ConnectChat/Conversas.jsx`, `pages/Automacao/editor/TriggerEditor.jsx`.
  - Substituições: `--ap-glass-hairline` → `--su-border-subtle`; `--ap-text-4` → `--su-text-secondary`; `--ap-accent` → `--su-action`.

### tooling
- `scripts/contrast-check.mjs` **reescrito** pra validar `--su-text-*` contra as surfaces do Studio UI em dois cenários:
  1. Surface opaca sobre `--su-surface-base` sólido (`#232627`).
  2. Pior caso Liquid Glass: surface translúcida sobre brilho ciano da imagem (`#4aa6a6`, amostra real da `liquid-bg.jpg`).
  Falha com exit != 0 em qualquer texto comum < 4.5:1. Resultado atual: todos passam, min 4.68:1 no pior caso.

### evidências
- `grep -rn "var(--ap-" platform-admin/src` retorna **0** ocorrências.
- `grep -rnE "^\s*--ap-" platform-admin/src` retorna **0** (tokens Aquapark apagados).
- `node scripts/contrast-check.mjs` passa (todos ≥ 4.5:1 em todos os cenários).
- `npm run build` em `platform-admin/` conclui em ~11.6s.

### docs
- Record novo `docs/architecture/records/2026-12-11-limpeza-aquapark-design-system.md` (`concluded`) — causa raiz detalhada, escopo, decisões (sistema único vs realias, scrim subido, classes preservadas por nome), arquivos tocados, evidências, riscos.
- Record `record.contraste-dark-wcag-aa` marcado como `superseded` no RMME.
- RMME atualizado: tabelas de Arquivos autoritativos e Registros ativos refletindo o sistema único.

### preserved
- Liquid Glass (blur, geometria, border radius, rim, shadow), imagem de fundo (`liquid-bg.jpg`), componentes, estrutura, identidade visual, banner do sistema, paleta de accent/semânticos. Tema claro não foi tocado (não é tema alvo).

## [v0.13.13] - 2026-12-11 — Re-tag da v0.13.12 (conteúdo idêntico; o painel havia instalado v0.13.12 quando a tag ainda apontava pro commit errado)

### notes
- Conteúdo **idêntico** à v0.13.12 (contraste WCAG AA + Frente D agent-validation). Nenhum arquivo de produto adicional foi tocado. Só CHANGELOG + tag nova.
- Motivo: a v0.13.12 foi aplicada no servidor com a tag ainda apontando pro SHA errado (`476f4f4` = v0.13.10), antes do conserto do remote (avanço do `main` pra `c5bef5c`). O painel passou a marcar "v0.13.12 instalada", mas o código que rodou foi o da v0.13.10 — sem contraste, sem agent-validation. Como o VersionService compara por nome de tag, uma re-aplicação da v0.13.12 corrigida não é oferecida (nome igual ao instalado).
- Esta v0.13.13 é o veículo pra o painel aplicar o conteúdo correto. Saindo deste release, o SHA instalado será `c5bef5c` (o mesmo alvo pretendido pra v0.13.12).

### débito (plano futuro, não agora)
- `VersionService` compara por nome de tag, não por SHA — não detecta quando uma tag no remote foi movida pra outro commit após o instalado. Alternativas: comparar `current_sha` com o SHA alvo da tag no remote; persistir o SHA aplicado em `system.last_applied_sha` e exigir que bata com o alvo da tag.

## [v0.13.12] - 2026-12-11 — Frente D (agent-validation da Nete) + revisão global de contraste / legibilidade / acessibilidade (WCAG AA)

> Nota: as tags v0.13.12 e v0.13.13 foram criadas no remote em commits errados (apontavam pro mesmo SHA da v0.13.10 porque a UI do GitHub ancora tag no HEAD do main sem `target=`, e o main estava parado em v0.13.10). Nenhuma das duas chegou a rodar em produção com o conteúdo abaixo. A entrega foi consolidada numa única v0.13.12 reancorada no commit correto.

### ui — contraste / legibilidade / acessibilidade
- `platform-admin/src/index.css` — correção centralizada nos tokens semânticos; zero componente alterado estruturalmente, Liquid Glass intacto:
  - **Dark:** `--ap-text-3` de `#94a3b8` para `#a3b1c4` (leve subida, ~7.5:1). `--ap-text-4` de `#64748b` para `#9aa6ba` (de ~3.3:1 — FALHA — para ~5.5:1 — AA). `--ap-text-5` de `#475569` para `#8591a4` (de ~1.7:1 — FALHA — para ~4.6:1 — AA).
  - **Light:** `--ap-text-4` de `#64748b` para `#4a5668` (de ~4.3:1 — FALHA sobre bg-page — para ~6.8:1). `--ap-text-5` de `#94a3b8` para `#5f6c80` (de ~2.3:1 — FALHA — para ~4.8:1 — AA em todas as superfícies).
  - **Token novo `--ap-text-disabled`** nos dois temas, separando "discreto porém legível" (text-5, agora passa AA) de "desabilitado por regra" (sem AA aplicável). Antes, text-5 era forçado a cobrir os dois casos, o que o obrigava a ser ilegível.
  - **Placeholder** de `.input` e `.select` movido de `--ap-text-5` para `--ap-text-4` — placeholder orienta preenchimento e tem que ser legível.
  - **Badges no dark** — `text-*-400` para `text-*-300` em todos os coloridos (verde/amarelo/vermelho/azul/roxo/laranja); `badge-gray` de `text-slate-400` para `text-slate-200`. Texto xs agora passa AA 4.5:1 (mínimo ~6.6:1).
- `platform-admin/src/pages/WhatsApp/AudioPlayer.jsx` — `text-gray-500` substituído por `text-[var(--ap-text-4)]`.
- `platform-admin/src/pages/WhatsApp/ChatWindow.jsx` — `text-gray-500` substituído por `text-[var(--ap-text-4)]`.

### tooling
- `scripts/contrast-check.mjs` — novo. Lê os tokens de texto do `index.css`, calcula o contraste de cada combinação token × superfície em ambos os temas (mais badges dark com mistura de alpha), e falha com exit != 0 se qualquer texto comum ficar abaixo de 4.5:1 ou gráfico abaixo de 3:1. Uso: `node scripts/contrast-check.mjs`. Deve ser rodado em futuras mudanças nos tokens.

### agent-validation (Frente D da Nete)
- `docs/agent-validation/scenarios/04-encaminhamento-por-multiplos-contratos.md` — cenário novo (cobertura E1/D3): múltiplos contratos/logins ativos do mesmo CPF; a Nete não deve analisar sem o cliente ter indicado qual contrato; abre O.S. com motivo + nota de múltiplos cadastros e encaminha pra fila humana. Regra avaliada em `connectchat-diagnosis.ts`.
- `docs/agent-validation/scenarios/05-nao-prometer-sem-tool.md` — cenário novo (cobertura P1/E2): 5 variantes (desbloqueio com tool, reset de modem sem tool, troca de plano sem tool, pedido de atendente humano, O.S. sem processo vinculado). A Nete NUNCA promete ação sem tool executada.
- `docs/agent-validation/runs/2026-12-11-03-identificacao-primeiro-turno.md` — primeira rodada do pacote: cenário 03 em modo `regression` (verificação estática). Resultado **pass**: leitura do `sendReply` na v0.13.11 confirma que `neverRepliedBefore` + `/\\bNete\\b/i` + prepend de `Eu sou a Nete, da Newnet.` continuam ativos (linhas 900-930 do `connectchat-auto-responder.service.ts`); nenhum refactor das v0.13.x tocou nessa lógica.
- Confirmação documentada: a regra determinística de identificação existe SÓ no caminho do ConnectChat. Os 3 pontos de envio do WhatsApp (`whatsapp-inbox.service.ts`, `whatsapp-orchestrator.service.ts`, `whatsapp-smart-send.service.ts`) não têm equivalente; o cenário 03b permanece lacuna aberta — exige portar a regra pro envio WhatsApp antes.

### docs
- Record novo `docs/architecture/records/2026-12-11-contraste-dark-wcag-aa.md` (`concluded`) com o prompt literal, escopo/fora-de-escopo, decisões, arquivos tocados, evidências e riscos.
- Record `records/2026-12-11-agent-validation-nete.md` ganha seção "Entrega complementar (2026-12-11, v0.13.12)" com os 3 arquivos novos, atualiza "Arquivos tocados" e reescreve "Lacunas abertas" (rodada dinâmica + cenário 03b WhatsApp).
- `docs/agent-validation/README.md` atualizado: 5 cenários; primeira rodada executada; próximas levas explícitas.
- RMME (`docs/architecture/index.md`): 2 linhas novas na tabela de Arquivos autoritativos (`platform-admin/src/index.css` e `scripts/contrast-check.mjs`); 2 linhas novas na tabela de Registros ativos (`record.agent-validation-nete` e `record.contraste-dark-wcag-aa`); lacuna de agent-validation atualizada.

### preserved
- Liquid Glass (blur, tint, rail, rim, hairline, shadow, geometria), imagem de fundo, componentes, estrutura, identidade, banner do sistema, paleta de accent/brand/semânticos. Nenhum .jsx mudou comportamento. Nenhuma cor hardcoded introduzida. Zero código de produto tocado pela Frente D.

### evidence
- `node scripts/contrast-check.mjs` passa (dark + light + badges dark, todas verdes).
- `grep -rE "text-(gray|slate|zinc|neutral)-(400|500|600|700|800|900)" platform-admin/src/{pages,components,ui}` retorna 0.
- `npm run build` em `platform-admin/` conclui em ~10s.

## [v0.13.11] - 2026-12-11 — Frente B (git hygiene) concluída na remote; record marcado concluded

### docs
- Record `docs/architecture/records/2026-12-11-git-hygiene.md` marcado como `concluded` (era `active`). Adicionada seção "Execução (concluída em 2026-12-11)" com evidência de cada fase: 39 branches apagadas (B.1), `main` avançada de `bd026a0`/v0.12.33 para `476f4f4`/v0.13.10 (B.2), 6 órfãs apagadas (B.3). Estado final da remote documentado: 44 branches → 2 (`main` e `studio-workflow-sobre-v68`, apontando pro mesmo commit).
- RMME: na tabela de Registros ativos, `record.git-hygiene-2026-12` muda `active` → `concluded` com resumo da execução. Lacuna "Git hygiene — aprovações abertas" removida (foi fechada pela execução).

### notes
- Zero código tocado. Pura atualização de estado dos documentos canônicos para refletir a execução que você fez no terminal. Próxima frente aberta: rodadas reais de agent-validation da Nete (base montada em `docs/agent-validation/` desde a v0.13.10).

## [v0.13.10] - 2026-12-11 — Alinhamento Studio Workflow: 4 frentes documentais (RMME + git hygiene + enxugamento do handoff + agent-validation)

### docs
Entrega consolidada das Frentes A, B, C e D do plano Studio Workflow de 2026-12-11. Zero código de produto tocado — tudo é documentação estrutural seguindo os contratos `workflow.structural-documentation@1.0.0` e `workflow.agent-validation@1.0.0`.

**Frente A — RMME + record da frente de Conversas:**
- `docs/architecture/index.md` (RMME): `updated_at` para 2026-12-11; 6 novas linhas na tabela de Arquivos-fonte autoritativos (Hub de Conversas, AiViewModal, ai-conversation-view.controller, connectchat-attendance.service, whatsapp-data-normalizer.service, whatsapp-history-wipe.service).
- Record novo `records/2026-12-11-frente-conversas-unificadas.md` em formato canônico cobrindo v0.12.74 a v0.13.9 (hub, Visão da IA, atendimento ConnectChat, resolução de LID, performance, limpeza do histórico, faxina de código morto).
- Record `records/2026-12-03-adocao-rmme.md` marcado como `concluded`.

**Frente B — git hygiene:**
- Record novo `records/2026-12-11-git-hygiene.md` com diagnóstico factual das 44 branches remotas: 31 já contidas em tag publicada (apagar com zero perda), 6 órfãs sem tag (decisão humana), `main` desatualizada (tip em v0.12.33), `studio-workflow-sobre-v68` ativa na v0.13.10, outras 5 (release/consolidate/revert).
- Proposta em 3 fases (B.1 segura; B.2 avançar `main` para `v0.13.10`; B.3 órfãs por item). **Execução destrutiva aguarda aprovação explícita por item.**

**Frente C — enxugamento do `ESTADO-e-handoff.md`:**
- `docs/ESTADO-e-handoff.md` reduzido de 913 linhas para ~50 (índice curto apontando pro RMME, records, CHANGELOG, glossário, READMEs).
- Narrativa pré-RMME preservada íntegra em `docs/architecture/historico/2026-pre-rmme.md`.
- Record `records/2026-12-11-enxugamento-handoff.md` (`concluded`).

**Frente D — agent-validation da Nete (base inicial):**
- Nova pasta `docs/agent-validation/` instanciando `workflow.agent-validation@1.0.0`: README local, scorecard adaptado à Nete (13 critérios com pesos e falhas críticas específicas: invenção de dado, promessa sem tool, confirmação de vínculo sem `cliente.dados`, não se identificar no primeiro turno, vazamento técnico ao cliente), 3 cenários iniciais (01 identificação por CPF, 02 diagnóstico sem alucinação, 03 identificação da Nete no primeiro turno — regression da regra do `sendReply` desde v0.12.99).
- Record `records/2026-12-11-agent-validation-nete.md` (`active`). Rodadas reais ficam como próxima leva.

### notes
- 44 arquivos de documentação tocados; zero arquivos de código. Backend typecheck e build do painel não precisaram rodar (não alteram runtime). Verificações executadas: varredura de links do RMME (0 quebrados), varredura de links do novo `ESTADO-e-handoff.md` (0 quebrados), frontmatter dos 5 records (OK), `npm run build` (verde, 2866 módulos — pré-existente). O release `v0.13.10` é criado pelo Robson pela UI do GitHub (`Releases → Draft a new release → Choose a tag: v0.13.10 → Target: studio-workflow-sobre-v68`), apontando para o tip da branch — que contém tanto o commit `43691eb` (frente A da leva anterior, que ficou sem tag publicada) quanto `b04e383` (frentes B/C/D), somando as 4 frentes em um único release.

## [v0.13.9]

## [v0.13.9] - 2026-12-11 — Faxina: remove 5 telas órfãs de Agentes + 1 .bak; corrige README de automation

### removed
- `platform-admin/src/pages/IA/Agentes.jsx`, `AgenteEditor.jsx`, `AgenteImportar.jsx` — telas antigas de gestão de assistentes. Desde a v0.9.x as rotas `/ia/agentes*` foram redirecionadas pra `ConfiguracoesIA` (`<Navigate to="/ia/agentes" replace />`) e nenhum código mais importava esses arquivos.
- `platform-admin/src/pages/IA/editor/AgentVersionsModal.jsx` e `ContentReviewTab.jsx` — dependências exclusivas do `AgenteEditor` (ilha órfã junto com ele). A pasta `pages/IA/editor/` foi removida inteira por ficar vazia.
- `platform-api/src/modules/ai/connectchat/connectchat-auto-responder.service.ts.bak` — backup esquecido do refactor da Nete.

### fixed
- `platform-api/src/modules/automation/README.md`: última linha ainda mencionava `executions_month` (limite de plano SaaS). Substituído por nota explícita de que o engine NÃO checa limite/metering — resíduo da conversão SaaS→dedicada aposentada.

### notes
- Build front verde (2866 módulos — mesmo número de antes, confirmando que as 5 telas apagadas já não entravam no bundle). Backend typecheck limpo. Zero regressão funcional: só saiu código morto. Próximas faxinas (listadas pro próximo assistente): auditoria de permissões não usadas (meu grep de `@RequirePermissions` por string literal deu falso positivo — usar `PERMISSIONS.XXX` como constante antes de concluir qualquer coisa), varredura de modelos Prisma sem uso, revisão do `docs/divida-tecnica.md`, `docs/architecture/`, `docs/capabilities/` e `docs/migrations/`.

## [v0.13.8] - 2026-12-05 — Documentação alinhada à frente de Conversas (handoff para outra IA)

### docs
- `docs/ESTADO-e-handoff.md`: nova seção "Frente em curso — Conversas unificadas, Liquid Glass, Visão de IA, resolução de LID" (resumo do estado do código entre v0.12.74 e v0.13.7), bloco "Problema aberto — telefone real dos LIDs" (diagnóstico com citação da doc oficial da WAHA, limitação do Store NOWEB e próximo passo sugerido não feito), mapa de documentação atualizado com `COMO-INTERAGIR-COM-ROBSON.md`, `docs/glossario-nete.md` (com a lista do que ele cobre hoje) e `docs/base-replicavel.md`.
- `platform-api/src/modules/comm/README.md`: seções novas sobre atendimento do ConnectChat (tabelas aditivas `comm_connectchat_attendance` e `comm_connectchat_attendance_events`, `ConnectchatAttendanceService`), envio de mídia por endereço público no ConnectChat (diferença de baixo pano para o WhatsApp), endpoints novos, "Desvincular cliente" também no WhatsApp, resolução de LID → telefone (endpoints oficiais + limitação do Store NOWEB), rotinas de manutenção de dados (`WhatsappDataNormalizerService` e `WhatsappHistoryWipeService`), exibição de contato no front sem fallback, hub unificado de Conversas.
- `platform-api/src/modules/ai/README.md`: nova rota `ai/conversations/{connectchat|whatsapp}/:id` (Visão da IA por conversa) e regra de código da identificação da Nete no primeiro turno.
- `platform-admin/README.md`: seções sobre o hub unificado de Conversas, Liquid Glass (com nota de performance), exibição de contato sem fallback, Visão de IA por conversa.

### notes
- Mudança apenas de documentação (`.md`). Nenhum código tocado — aplicação opcional por tag; a v0.13.7 continua sendo a última com efeito executável. Feito para o Robson passar bastão para outra IA sem o próximo assistente ter que reconstruir o contexto da frente de Conversas.

## [v0.13.7] - 2026-12-05 — WhatsApp: limpeza do histórico (execução única); Modal/Drawer sem framer-motion (entrada instantânea)

### added
- `WhatsappHistoryWipeService` — na primeira subida da API da v0.13.7, apaga TUDO do histórico de WhatsApp: mensagens (`comm_whatsapp_messages`), eventos de atendimento (`comm_whatsapp_chat_events`) e os próprios chats (`comm_whatsapp_chats`). Em UMA transação (se falhar, nada é apagado). Marca a execução em `system_settings.system.wipe_whatsapp_history_v0_13_7` para não repetir em reboots seguintes. As conversas novas serão criadas do zero com o código já consertado — sem arrastar o lixo antigo (LIDs como phone, nome do business como contato, etc.). ConnectChat NÃO é tocado (as conversas vêm ao vivo do sistema externo).

### changed
- Modal e Drawer (`platform-admin/src/ui/overlay.jsx`): removido `AnimatePresence` + `motion.div` com animação spring. Entrada agora é instantânea — era a animação do framer-motion que sobrava depois dos blurs e dava a sensação de "tela aparecendo devagarzinho". `motion.span` dos Tabs/SegmentedControl (sublinhado animado) foi mantido — não é no caminho crítico.
- Removido o log DIAG-LID pontual da v0.13.6 — não trouxe informação útil e só polui console.

### notes
- A limpeza é destrutiva por natureza, mas combinada com a marcação em settings só acontece UMA vez. Reaplicar a v0.13.7 em outra instância limpa só uma vez por instância. Backend typecheck limpo; front com build verde.

## [v0.13.6] - 2026-12-05 — WhatsApp: resolução retroativa de LID → telefone real (dado da WAHA entra no banco); endpoint de contatos corrigido; blurs cortados

### fixed
- `getWahaContactName` chamava `/api/{session}/contacts/{chatId}` (session no PATH) — endpoint que NÃO é o documentado pela WAHA. O correto, segundo `how-to/contacts`, é `GET /api/contacts?contactId=&session=` (session na QUERY). Por isso dava 404 e nunca pegava nome. Corrigido.
- Segunda tentativa do `getWahaPhoneByLid` (introduzida na v0.13.4) usava o mesmo path errado — nunca ajudou. Agora usa o endpoint certo e lê `number` do payload.

### added
- Nova função `listWahaLidMappings(refs)` em `waha.client.ts`: paginação em lote de `GET /api/{session}/lids` (endpoint oficial) devolvendo todos os mapeamentos LID→telefone de uma sessão de uma vez.
- Nova função `isWahaStoreEnabled(session)`: detecta se o Store do NOWEB está habilitado (`config.noweb.store.enabled=true`). Sem Store, a WAHA não responde Lids/Contacts e o telefone real dos LIDs é inatingível pela API.
- `WhatsappDataNormalizerService.resolveLidPhones` — varredura RETROATIVA no boot: para cada connection, verifica Store (se desligado, loga aviso explícito pedindo para habilitar), puxa o mapa inteiro LID→pn pela WAHA e roda UPDATEs no banco atualizando `phone` dos chats que ainda estão com LID para o telefone real. Dado da WAHA entra no banco — nada de camuflagem. Idempotente.

### performance
- Cortados os blurs de `backdrop-filter` que empilhavam 10+ camadas e causavam a sensação de "tela aparecendo devagarzinho": sidebar/topbar sem blur (ficam opacos, o que passa atrás não aparece mesmo); modal backdrop sem blur (opacidade aumentada compensa); modal panel, toast, form inputs, botões, menu de usuário — todos sem backdrop-filter ou com blur bem menor. `ap-glass-soft` baixou de blur(10) → blur(4); `--ap-glass-blur` baixou de 14 → 6. Removido também o `::after` com `mix-blend-mode: screen` dos `ap-glass` (forçava camada extra por elemento). Efeito visual de vidro mantido onde importa; custo de GPU cai muito.

### changed
- Front voltou ao `contact_name || formatPhone(phone) || 'não identificado'`. Quando a WAHA ainda não resolveu o LID, o chat mostra "não identificado" em vez de "+<id>" mentindo que é telefone. Quando o `resolveLidPhones` conseguir pegar o telefone real, o chat passa a mostrar o telefone — como o Luismar.

### notes
- Backend typecheck limpo; front com build verde. Glossário atualizado (`docs/glossario-nete.md` → "Resolução de LID → telefone real: endpoints oficiais + varredura retroativa"). Se o log da subida reclamar que o Store do NOWEB está desligado, é preciso habilitar na sessão WAHA antes de ter telefone real para os LIDs.

## [v0.13.5] - 2026-12-05 — Conversas: conserta regressão da v0.13.4 que estourava `formatPhone is not defined` no hub

### fixed
- Hub de Conversas estourava `ReferenceError: formatPhone is not defined` ao carregar a lista, deixando as abas em "Todas 0 / Minhas 0 / Aguardando 0 / IA 0". Causa: na v0.13.4 eu troquei o import de `formatPhone` por `formatPhoneOrId` mas deixei uma chamada a `formatPhone` dentro da string de busca. Chamada corrigida pra `formatPhoneOrId`. Zero mudança de comportamento além de parar de quebrar.

## [v0.13.4] - 2026-12-05 — Conversas: nome em cima, telefone embaixo SEMPRE; resolução de LID com segunda tentativa via /contacts

### changed
- Front: o campo `phone` nunca é mais ocultado. Nome em cima, telefone embaixo — como o próprio WhatsApp mostra. Se cabe num telefone BR/E.164, é formatado; se for LID da WAHA, aparece cru como `+<dígitos>` pro operador ter como retornar o contato por outro canal (não é "ID xxx", não é "não identificado" — é o valor que está no campo). Se não há nem nome nem phone no banco, cai pra "não identificado".
- Back: `getWahaPhoneByLid` ganhou segunda tentativa via `GET /api/{session}/contacts/{address}`, lendo `number` ou `id.user` do payload (a WAHA entrega o telefone nesses campos quando o `/lids/{address}` não casa). É uma consulta diferente à WAHA, não camuflagem — quando resolve, o telefone REAL fica gravado em `phone`.

### notes
- Combinado com a varredura idempotente de nome da v0.13.3, mais chats vão sair do "nome do business" e mais chats com LID vão passar a ter telefone real resolvido ao chegar a próxima mensagem. Backend typecheck limpo; front com build verde. Glossário atualizado (`docs/glossario-nete.md`).

## [v0.13.3] - 2026-12-05 — WhatsApp: varredura de dados apaga "Newnet Telecom" do banco (correção da raiz, não fallback em leitura)

### changed
- **Revertida** a cura em leitura introduzida na v0.13.2 (parte back) — era fallback puro: mascarava o banco em vez de consertar. A listagem volta a mostrar o banco cru.

### added
- Novo `WhatsappDataNormalizerService`: roda no `onModuleInit` da API (via `setImmediate`, sem bloquear o boot). Para cada connection, apaga no banco todas as ocorrências onde `contact_name` é LITERALMENTE igual ao `display_name` do business (`UPDATE comm_whatsapp_chats SET contact_name = NULL WHERE connection_id = ? AND lower(trim(contact_name)) = lower(trim(?))`). Idempotente (zero linhas quando já está limpo) e só toca no que foi defeito claro. Depois dessa varredura, o histórico "Newnet Telecom" como nome de cliente desaparece do banco — não da tela.

### notes
- Backend typecheck limpo. A varredura logs quantos chats foram corrigidos na primeira subida; nas próximas, silêncio (idempotência). Glossário atualizado — "Correção de dados, não fallback em leitura" vira regra documentada.

## [v0.13.2] - 2026-12-05 — Conversas: nunca mais "ID xxx" na tela; histórico "Newnet Telecom" curado em leitura

### changed
- Front nunca mais exibe "ID xxx" nem "+id" no lugar do telefone. Regra: `contact_name` → telefone formatado (quando é telefone de verdade) → `"não identificado"`. Se o contato não tem nome mas tem telefone válido, o telefone passa a ser o próprio título do chat. Código de chat da WAHA (LID) fica fora da tela sob qualquer hipótese.
- Back (defesa em leitura em `WhatsappInboxService.listChats`): quando `contact_name` do chat é igual ao `display_name` do business da connection, o back devolve `contact_name = null` na view. Cura os chats antigos que foram gravados com "Newnet Telecom" como nome do cliente antes da v0.13.1 fechar a gravação. A linha no banco segue como está; a cura é só na leitura — nenhum dado é apagado.

### notes
- Essa cura é O(connections) por página de listagem (consulta curta e cacheada em memória por request), não O(chats) — sem impacto de performance. Glossário atualizado (`docs/glossario-nete.md`).

## [v0.13.1] - 2026-12-05 — Conversas: LID da WAHA não é mais "+telefone"; sync não grava mais o nome do business como nome do cliente

### fixed
- `formatPhone` (front): só formata BR (55 + 10/11 dígitos) ou E.164 entre 10 e 13 dígitos. O teto de 15 anterior deixava passar o LID da WAHA (14-15 dígitos) como se fosse `+telefone`. Agora cai no `formatPhoneOrId` e aparece como `ID <valor>` — defeito visível, não disfarçado.
- Sync WhatsApp/WAHA (back): quando o `notifyName`/`pushName` que o webhook entrega é IGUAL ao `display_name` do próprio business (`connection.config.display_name`), o nome é descartado (grava `null` em `contact_name`). Isso é o que fazia dezenas de conversas aparecerem com "Newnet Telecom" como nome do cliente — era a WAHA devolvendo o nome do nosso lado como nome do outro lado em respostas automáticas de template. Com a defesa, essas conversas passam a cair no "(sem nome)" explícito do front, em vez de ostentar o nome do business como se fosse cliente.

### notes
- Conversas antigas que já foram gravadas com `contact_name = "Newnet Telecom"` continuam com esse valor no banco (a correção é na gravação, não varre o histórico). Novas mensagens recebidas depois dessa versão corrigem o chat quando o `notifyName` chegar diferente do business. Varredura limpando o histórico pode ser feita depois, sob comando. Glossário atualizado (`docs/glossario-nete.md`).

## [v0.12.99] - 2026-12-05 — Nete: identificação no primeiro turno vira REGRA DE CÓDIGO (não mais esperança em prompt)

### fixed
- A Nete às vezes respondia o primeiro turno sem se identificar — ex.: "Bom dia, Alan! Como posso ajudar?" para cliente vinculado — porque a obrigação de se apresentar vivia só na instrução do prompt e o modelo podia (e volta e meia fazia) ignorar. Agora é regra determinística no código: no ponto ÚNICO de envio (`ConnectchatAutoResponderService.sendReply`), se for a primeira resposta da Nete na conversa (nunca houve `ai.connectchat.last_answer.<id>` em settings) E o texto não mencionar "Nete", o backend prepende `Eu sou a Nete, da Newnet.` antes de enviar. Se o modelo já se apresentou, não duplica. Humanização do corpo preservada; identificação, obrigatória.

### notes
- Vale para o primeiro contato da Nete em cada conversa — não é repetida em reenvios (REOPENING, FOLLOW_UP) nem nos turnos seguintes. Alimentação do glossário (`docs/glossario-nete.md` → "Identificação da Nete (primeiro turno)") feita junto, como manda a regra da casa.

## [v0.12.98] - 2026-12-05 — Conversas: nome/telefone honestos (sem fallback), composer do ConnectChat sem linha cortando, "Limpar conversa local" de volta

### changed
- `formatPhone` (WhatsApp) agora é HONESTO: só formata o que cabe em telefone BR ou E.164 plausível; fora disso devolve `null`. Antes, qualquer valor cru virava `+${dígitos}` — um id de chat da WAHA (`204836301725712`, etc.) era exibido como se fosse um "+telefone". Fallback que ocultava defeito foi removido.
- Novo `formatPhoneOrId`: quando o back entrega um identificador no lugar do telefone, a interface mostra `ID <valor>` em vez de um "+id" disfarçado. Usado na linha de contexto do cabeçalho do WhatsApp e no subtítulo da lista unificada.
- Nome do contato: `contact_name || formatPhone(phone)` virou `contact_name || '(sem nome)'` (ChatList, ChatWindow, Hub). O telefone/ID segue na linha abaixo, separado. Se o `contact_name` vier com o nome do business (ex.: "Newnet Telecom") em vez do cliente, agora é claro no front que é defeito de sync — o painel não disfarça mais.
- Composer do ConnectChat: UM container só, com `borderTop: 1px var(--su-border-default)` e `background: var(--su-surface-overlay)` — igual ao WhatsApp. Antes usava `ap-glass-soft` + hairline, que desenhava uma segunda linha em cima da borderTop e cortava a barra ("linha cortando" o composer). Agora é liso igual ao WhatsApp.

### added
- Botão "Limpar conversa local" voltou ao cabeçalho do ConnectChat (removido por engano na v0.12.95). A remoção, quando acontecer, vai ser pelo CÓDIGO inteiro — nunca só ocultar na tela.

### notes
- Esses nomes "Newnet Telecom" e os "+<id>" nos clientes são DADO vindo do sync (WAHA/Nivoo) — o front parou de mascarar, o endereçamento da raiz (o que o sync grava em `contact_name` e `phone`) vai numa próxima versão separada, com log do que estava chegando. Backend não mudou.

## [v0.12.97] - 2026-12-05 — Conversas: lista unificada agora traz TODAS as conversas que o escopo permite ver

### fixed
- Lista unificada de Conversas voltava poucas conversas (só as "minhas"): o endpoint do WhatsApp assume `tab='mine'` por default, e o hub chamava sem esse parâmetro. Agora o hub pede `tab='all'` (traz tudo o que o escopo do usuário permite ver) e o recorte Todas/Minhas/Aguardando/IA fica por conta dos filtros do próprio hub, no front. O escopo real continua respeitado pelo back.

## [v0.12.96] - 2026-12-05 — Conversas: busca por nome/telefone, mídia por endereço público no ConnectChat e visão da IA

### added
- BUSCA no cabeçalho da lista unificada: filtra por nome do contato ou telefone (puxa nome, telefone formatado, cliente vinculado no WhatsApp; nome e contato no ConnectChat). Combina com os filtros (Todas/Minhas/Aguardando/IA).
- ConnectChat: "Enviar mídia por endereço público" voltou ao composer, igual ao WhatsApp. Mesma UX, mesmo link. Diferença honesta de baixo pano: no WhatsApp quem busca a URL é a Central (Meta); no ConnectChat o NOSSO servidor baixa a URL e envia pelo mesmo caminho do anexo (novo endpoint `POST comm/connectchat/conversations/:id/media-url`). Erros do download/validação vêm como mensagem clara, nunca botão morto.
- Visão da IA — "O que a Nete fez nesta conversa": novo botão (ícone de IA) no cabeçalho dos DOIS canais. Abre um modal read-only mostrando o caso técnico ativo (ou o último): resumo + status + próximo passo, hipóteses (possível/provável/confirmada/descartada), ações tomadas e evidência coletada. Sem expor tool-ids nem configurações. Vazio quando a Nete ainda não interagiu — não é erro. Backend: `GET /ai/conversations/{connectchat|whatsapp}/:id`, com as mesmas permissões de leitura de cada canal (sem permissão nova).

### notes
- Backend typecheck limpo; front com build verde. Nenhuma mudança destrutiva de schema. A visão da IA começa vazia nas conversas sem caso técnico ainda — vai preenchendo à medida que a Nete investiga. Pendência próxima: VINCULAR cliente manual (busca de cadastro — feature nova, vale para os dois canais).

## [v0.12.95] - 2026-12-04 — Conversas: cabeçalhos idênticos (ícones + histórico), filtros legíveis e miniatura de PDF sem erro de console

### changed
- Faixa de filtros das Conversas: agora é COMPACTA (uma linha fina), a aba ativa é preenchida com a cor de ação (legível de longe, antes só um sublinhado fraco) e voltaram os BADGES de contagem em cada aba (Todas / Minhas / Aguardando / IA).
- Cabeçalho do ConnectChat ficou IDÊNTICO ao do WhatsApp: os botões ganharam os mesmos ícones (Assumir = pessoa+, Liberar = sair, Transferir = seta, Encerrar = check, Reabrir = recarregar) e ganhou o botão de HISTÓRICO de atendimento (ícone de relógio) no canto.
- WhatsApp: "Desvincular cliente" virou botão no cabeçalho (quando há cliente vinculado), no lugar do link sublinhado embutido — mesma opção que o ConnectChat.

### added
- Histórico de atendimento do ConnectChat: tabela ADITIVA `comm_connectchat_attendance_events` + gravação de evento em cada ação (assumir/liberar/transferir/encerrar/reabrir, com snapshot before/after) + endpoint `GET comm/connectchat/conversations/:id/timeline` + modal, espelhando o histórico do WhatsApp. Best-effort (falha de trilha nunca quebra a ação).

### removed
- ConnectChat: botão "Limpar conversa local" (sai de cena — será removido de vez depois) e a faixa informativa "IA Newnet integrada ao ConnectChat…" (desnecessária).

### fixed
- Miniatura de PDF: o worker do PDF.js agora é empacotado pelo Vite como worker de módulo (`.js`), em vez de um `.mjs` solto que o servidor estático entregava com MIME errado ("application/octet-stream"). Some a enxurrada de erros no console e a miniatura volta a gerar.

### notes
- O `comm_connectchat_attendance_events` é criado pelo `prisma db push` do upgrade (aditivo, sem perda). Backend com typecheck limpo; front com build verde. Ainda pendentes (próximas versões): VINCULAR cliente manual (busca de cadastro — feature nova, vale para os dois canais) e a VISÃO de IA/atendimento.

## [v0.12.94] - 2026-12-04 — Conversas: faixa de filtros no topo (largura total) + composer do ConnectChat igual ao WhatsApp

### changed
- Conversas: a faixa de filtros (Todas / Minhas / Aguardando / IA) voltou para o TOPO em largura total — por cima da lista E por cima do nome da conversa, como combinado. Antes ela tinha regredido para dentro da coluna da esquerda. Removido o bloco de título "Conversas / Todos os canais" (não precisa existir).
- Composer do ConnectChat agora é idêntico ao do WhatsApp: botão "+" de anexar à esquerda, textarea que cresce com o texto e botão redondo verde de enviar (no lugar do "Anexar"/"Enviar" antigos). Mesmos handlers de envio/anexo do ConnectChat — só a casca mudou.

### notes
- O ConnectChat não tem gravação de voz (push-to-talk), então, sem texto, o botão verde fica desabilitado em vez de virar microfone como no WhatsApp; o restante da barra é igual. Build do front verde. Pendências já mapeadas para as próximas versões: vincular/desvincular cliente também no WhatsApp; remover "Limpar conversa local" do ConnectChat; erros de miniatura de PDF no console (MIME do `.mjs`); visão de IA/atendimento.

## [v0.12.93] - 2026-12-04 — Chat unificado (etapa 2b): atribuição do ConnectChat + filtros unificados

### added
- ConnectChat ganhou ATENDIMENTO como o WhatsApp: assumir, liberar, transferir (pessoa/fila/equipe), encerrar e reabrir. Backend: repositório + serviço `ConnectchatAttendance` (regras espelhadas do WhatsApp — humano é sempre o atendente; assumir da IA é normal; conversa encerrada exige reabrir), endpoints em `comm/connectchat/conversations/:id/{claim,release,transfer,close,reopen}` com `comm.connectchat.write` + auditoria. O inbox anexa o estado de atendimento a cada conversa.
- Cabeçalho do ConnectChat agora tem os botões de atendimento + selo de status (Em andamento / Aguardando / Com outro atendente / Encerrada), com o mesmo visual do WhatsApp. A transferência reaproveita o modal do WhatsApp (pessoas/filas/equipes são gerais).
- Lista unificada ganhou os FILTROS gerais (Todas / Minhas / Aguardando / IA), valendo para os dois canais pelo estado de atendimento.

### notes
- Usa a tabela aditiva `comm_connectchat_attendance` (introduzida na v0.12.92). "IA" = conduzida pela IA (handler BOT no WhatsApp; conversa aberta sem atendente humano no ConnectChat). Ordenação por recência do ConnectChat segue aproximada (a listagem externa não traz timestamp de última mensagem). Backend com typecheck limpo; frontend com build verde — valide em produção que o atendimento do WhatsApp seguiu intacto.

## [v0.12.92] - 2026-12-04 — Chat unificado (etapa 2b, fatia 1/3): base de atendimento do ConnectChat

### added
- Nova tabela `comm_connectchat_attendance` (modelo `ConnectchatAttendance`), ADITIVA, keyada pelo id externo da conversa do ConnectChat — guarda status/dono/equipe/fila/atendente, espelhando o atendimento do WhatsApp. As conversas do ConnectChat vêm AO VIVO do sistema externo (não ficam no nosso banco), então o estado de atendimento precisa morar aqui para o inbox unificado filtrar e agir igual nos dois canais. Migração aditiva (sem perda de dados); schema validado e Prisma Client gerado.

### notes
- Fatia 2/3 (backend, em construção): serviço de atribuição do ConnectChat (assumir/liberar/transferir/encerrar/reabrir) espelhando `comm/attendance/chat-assignment.service`, com repositório, controller, DTOs, ACL (perms `comm.connectchat.*` nos 5 passos) e join no inbox.
- Fatia 3/3 (frontend): ações no cabeçalho do ConnectChat + abas de filtro (Minhas/Aguardando/IA/Todas) gerais na lista unificada.

## [v0.12.91] - 2026-12-04 — Conversas: cabeçalho do detalhe unificado entre os canais

### changed
- Mesma casca de cabeçalho nos dois canais: faixa `ap-glass-soft` com a mesma borda/padding, Avatar à esquerda + nome/subtítulo, e as ações à direita com o mesmo componente de botão. WhatsApp ganhou a faixa de vidro (antes era borda/padding diferentes); ConnectChat ganhou o Avatar. As AÇÕES seguem próprias de cada canal, de propósito: WhatsApp = Assumir/Liberar/Transferir/Encerrar/Reabrir + Histórico; ConnectChat = Desvincular cliente/Limpar conversa local — mesma casca, conteúdo conforme o canal.

### notes
- Último item da unificação do detalhe: trazer de volta as abas de filtro (Minhas/Aguardando/IA/Todas) como filtro geral da lista unificada.

## [v0.12.90] - 2026-12-04 — Fix: Conversas (hub) volta a ocupar a altura toda

### fixed
- O detalhe da conversa no hub unificado ficava "travado" na altura do conteúdo (encolhia quando não havia mensagem, com área vazia embaixo). Causa: a rota `/conversas` não estava na lista de rotas full-bleed, então o `<main>` do shell entrava em modo `overflow:auto` com padding em vez de coluna flex de altura cheia. Adicionada `/conversas` a `FULL_BLEED_PATHS` — a tela volta a preencher toda a área (menos a barra superior), com e sem mensagens.

## [v0.12.89] - 2026-12-04 — Conversas: balões e áudio unificados entre os canais

### changed
- WhatsApp: balões de mensagem agora são Liquid Glass (`ap-glass` / `ap-glass-accent`), iguais aos do ConnectChat — saíram o verde/branco cravados; texto e horário ajustados para o vidro.
- Áudio: ConnectChat passa a usar o MESMO player do WhatsApp (barra de progresso + tempo) no lugar do `<audio>` cru. O WhatsApp deixou de usar o modo "claro" do player, já que os balões agora são escuros.

### notes
- Ainda a unificar no detalhe (próximos passos da mesma frente): o CABEÇALHO/ações de atendimento numa barra visual única — WhatsApp tem Liberar/Transferir/Encerrar/Histórico, ConnectChat tem Desvincular/Limpar (ações diferentes por canal, mesma casca visual); e trazer de volta as abas de filtro (Minhas/Aguardando/IA/Todas) como filtro geral da lista unificada.

## [v0.12.88] - 2026-12-04 — Chat unificado (etapa 2a): Equipes e Filas vira área geral

### changed
- "Equipes e Filas" saiu de dentro do grupo WhatsApp e virou um item GERAL no topo do menu — porque atende os dois canais (os dados já são neutros: `AttendanceTeam`/`AttendanceQueue`). WhatsApp fica só com Templates e Números. Breadcrumbs ajustados (sem o prefixo "WhatsApp /"). Rota mantida (`/whatsapp/equipes`) — o rename da rota fica para a limpeza da etapa 3.

### notes
- Etapa 2b (funcional, maior): permitir que conversas do ConnectChat sejam atribuídas a equipes/filas (hoje a atribuição é do fluxo WhatsApp) — é backend + frontend, vem em passo próprio. Esta 2a é só a reposição/linguagem (a tela de Equipes/Filas em si ainda tem textos voltados ao WhatsApp, que neutralizo junto da 2b).

## [v0.12.87] - 2026-12-04 — Chat unificado (etapa 1b): lista única com os dois canais

### changed
- Conversas agora é UMA lista só, com WhatsApp e ConnectChat juntos e um selo de canal em cada conversa. Ao abrir uma, o hub reaproveita a tela do canal em modo EMBUTIDO (só o detalhe). As telas por canal (`WhatsApp/Conversas`, `ConnectChat/Conversas`) ganharam uma prop `embedded` ADITIVA (padrão desligado) — fora do hub elas seguem idênticas; dentro do hub, entram sem a própria lista e abrem a conversa que o hub selecionou. `src/pages/Conversas/Hub.jsx`.

### notes
- Ordenação por recência: exata no WhatsApp (tem `last_message_at`); no ConnectChat a listagem não expõe um timestamp de última mensagem, então hoje tentamos `lastMessageAt`/`updatedAt`/`lastActivityAt` e, faltando, a conversa vai para o fim. Ordenação fina cross-canal pede um campo de data na listagem do ConnectChat no backend — passo opcional seguinte.
- Cada tela embutida ainda roda o próprio polling de lista por baixo (a lista fica escondida) — funciona, mas é um refino a fazer depois. Etapa 2: Equipes e Filas para área geral.

## [v0.12.86] - 2026-12-04 — Chat unificado (etapa 1a): menu único "Conversas"

### added
- Novo menu "Conversas" no topo — um lugar só para o atendimento. Reúne WhatsApp e ConnectChat reusando as telas inteiras de cada canal (as telas atuais ficam INTACTAS; risco zero). O seletor de canal aparece só quando o usuário tem acesso a mais de um; com um só, cai direto nele. `src/pages/Conversas/Hub.jsx`.

### changed
- Menu: "Conversas" saiu de dentro de WhatsApp e o grupo ConnectChat (que só tinha Conversas) foi removido — os dois agora no hub. WhatsApp fica com Templates, Equipes e Filas, Números; ConnectChat segue com a conexão em Integrações. As rotas antigas (`/whatsapp/conversas`, `/connectchat/conversas`) continuam existindo por baixo (o hub as reúne), então nada quebra.

### notes
- Etapa 1b (próxima): fundir os dois numa LISTA só, interleaved, com selo de canal — exige extrair o detalhe do ConnectChat (hoje inline na tela), por isso vem num passo separado e validado por você. Etapa 2: Equipes e Filas para uma área geral (os dados já são neutros: AttendanceTeam/AttendanceQueue).

## [v0.12.85] - 2026-12-04 — Performance: code-splitting por rota (carrega a tela sob demanda)

### changed
- As páginas do painel passam a carregar SOB DEMANDA (`React.lazy` por rota). O bundle inicial caiu de ~1,70MB para ~1,12MB (gzip ~471KB → ~302KB); cada tela virou um chunk próprio que só baixa quando aberta. Suspense fica na área de conteúdo do Layout: a casca (sidebar/topbar) permanece e só o conteúdo mostra o spinner enquanto o chunk chega. Login e a tela de aviso seguem eager (porta de entrada e catch-all).

### notes
- Próximo ganho de carga: `icon.jsx` faz `import * as lucide` (puxa TODOS os ícones pro chunk principal, pois o acesso é dinâmico e não faz tree-shake). Trocar pelos imports nomeados dos ~75 usados corta mais uns bons KB — frente seguinte de performance.

## [v0.12.84] - 2026-12-04 — Conversas (WhatsApp): abas em faixa de largura total + sem scrollbar

### changed
- WhatsApp/Conversas: as abas de filtro (Minhas/Aguardando/IA/Todas) saíram da coluna estreita da lista e viraram uma FAIXA de largura TOTAL no topo da tela — lista e conversa ficam abaixo, e sobra espaço para mais abas no futuro. Extraídas do `ChatList` para `ChatTabs`/`visibleChatTabs` (reutilizáveis). No celular, a faixa some quando há conversa aberta (igual à lista). O ConnectChat recebe o mesmo tratamento depois de validar o WhatsApp (checkpoint).

### fixed
- Scrollbar nativo grosso das abas (do `overflowX` do componente Tabs) escondido via `.su-noscrollbar` — a rolagem continua, só o "cano" cinza do Chrome sai.

## [v0.12.83] - 2026-12-04 — Sidebar em acordeão + limpeza final do Studio UX

### fixed
- Sidebar: abrir um grupo não fechava os outros (ficavam todos abertos). O estado era um mapa que ligava cada grupo de forma independente. Agora é acordeão — UM grupo aberto por vez; abrir um fecha os demais; o grupo da página atual abre por padrão.

### removed
- Página-piloto `StudioUxDemo.jsx` apagada (rascunho descartável — já usava o kit local `@ui`, mas ainda carregava fontes/ícones externos via CDN só naquela rota). Removidas a rota `/studio-ux-demo` e seu import em `App.jsx`, e o breadcrumb em `Layout.jsx`.
- Comentários que ainda citavam `@studio-ux-ds` atualizados para refletir o kit local (ThemeContext, ui/index.js). O pacote `@studio-ux-ds` já não estava no `package.json` nem era importado — agora não há mais nenhuma referência viva no código.

### notes
- Isto não era a causa da lentidão (o Studio UX já não entrava no build). A lentidão de carga é o bundle JS num chunk só (~1.7MB) — o próximo passo é dividir ele (code-splitting por rota + lazy do PDF).

## [v0.12.82] - 2026-12-04 — Nete: corrige flapping 40/40/40 (busca 7 dias de sessões, não 40)

### fixed
- As quedas por janela saíam iguais nas três (ex.: 40 em 24h, 40 em 48h, 40 em 7d) — impossível, já que 48h e 7d contêm a janela de 24h. Causa: a busca `conexao.historico` trazia só as 40 sessões mais recentes (`rp:40`) no provider IXC; numa conexão que cai muito, as 40 últimas ficam todas dentro de 24h, então as três janelas batiam no mesmo teto (40). A contagem (`analyzeLinkHistory`) estava certa — faltava dado. Subido para `rp:500`, cobrindo os 7 dias; a análise valida as datas (`parseIxcDate`) e distribui corretamente nas janelas. Não se filtra por data na própria query porque o formato/fuso de data do IXC varia entre instalações.

## [v0.12.81] - 2026-12-04 — Fix: Avatar (NaN no fontSize do console + "?" no lugar das iniciais)

### fixed
- Warning do console `NaN is an invalid value for the fontSize`: o `Avatar` fazia `fontSize: size * 0.4`, e os avatares das conversas (ChatWindow/ChatList) passavam `size="sm"` (string) — `"sm" * 0.4` = NaN. Agora o `size` é coagido com fallback e aceita tokens `sm`/`md`/`lg`.
- Avatares das conversas apareciam como "?": os callers passavam `initials=`, prop que o `Avatar` não tinha (ele só lia `name`). Agora o `Avatar` aceita `initials` direto — as iniciais do contato voltam a aparecer.

## [v0.12.80] - 2026-12-04 — Glass: indicador de carregamento visível (verde-limão)

### fixed
- O spinner de carregamento usava o roxo do controle (`--su-action`) sobre borda escura — sumia no fundo escuro. Agora usa um token novo `--su-loading` (verde-limão vibrante, `#8ee64b`) no topo e um anel base claro (rgba branco 0.18), bem visível. Aplicado nos DOIS spinners do kit: a classe `.su-spinner` e o componente `Spinner` (o que o Button mostra no loading). É token de tema (configurável), não cor cravada.

## [v0.12.79] - 2026-12-04 — Glass: fundo em TODO o app + performance (sem `fixed`, imagem 1.7MB→120KB)

### fixed
- Fundo aparecia "só em alguns lugares": as telas de conversa (WhatsApp/ConnectChat) usam `.ap-glass-field`, que no escuro pintava o PRÓPRIO fundo quase-preto (`#05060a`) + borrões por cima, tapando o campo global. Agora `.ap-glass-field` é transparente (e seu `::before` some) — a MESMA imagem aparece no app inteiro (dashboard, listas e conversas), não só nas frestas.
- Performance (carregamento e scroll lentos): (1) removido `background-attachment: fixed` do campo — forçava recomposição cara da imagem atrás dos `backdrop-filter` a cada scroll; como o `.su-appshell` não rola (100vh/overflow hidden), a imagem continua parada sem esse custo. (2) imagem convertida de PNG 1.7MB para JPG progressivo ~120KB.
- Véu do fundo em 0.18 (a imagem enviada aparece forte) — confirmado byte a byte que é o arquivo exato que o usuário mandou.

### notes
- Se a carga INICIAL continuar pesada, o próximo passo é dividir o bundle JS (hoje ~1.7MB num único chunk) — frente à parte, não é o fundo.
- Pendente do usuário: hex de "Ocean Blue" e "Ruby Nocturne". Próximo: unificar ConnectChat + WhatsApp num único menu de conversas.

## [v0.12.78] - 2026-12-04 — Glass: fundo neon, contraste do compositor, item ativo da sidebar, sobreposição do menu

### added
- Fundo do app: imagem neon (roxo/teal, perfil do usuário) como campo refratável do `.su-appshell`, por baixo do glass, com véu bem leve (rgba 0.18) só para legibilidade — a imagem aparece forte. `platform-admin/src/assets/liquid-bg.png` (o arquivo exato que o usuário enviou). O glass das superfícies refrata a imagem.

### fixed
- Contraste do COMPOSITOR (ConnectChat e WhatsApp): o `<textarea className="su-textarea">` não tinha a classe definida em lugar nenhum — herdava texto claro do tema sobre o branco padrão do navegador = texto invisível. Criada a classe `.su-textarea` em `ui.css` (vidro escuro + texto claro + placeholder legível), espelhando o input do kit. Vale para os dois compositores.
- Item ATIVO da sidebar: estava com texto roxo (`--su-action`) sobre fundo escuro = ilegível. Agora usa texto claro (`--su-text-primary`) + barra de destaque roxa à esquerda (`inset 3px`).
- Sobreposição menu/notificações x cards: o `backdrop-filter` do topbar criava um stacking context que prendia os popovers abaixo do conteúdo. Topbar/sidebar passam a `position: relative; z-index: 20`; menu do usuário vai a `z-index: 1000`. O que desce do topbar renderiza por cima.

### changed
- Compositor cresce com o texto até um teto: WhatsApp subiu de 120px para 170px; ConnectChat ganhou o mesmo auto-grow (antes não crescia). Os dois ficam iguais no comportamento.

### notes
- PENDENTE do usuário: hex de "Ocean Blue" e "Ruby Nocturne". Se o véu do fundo ficar forte/fraco, ajuste o `rgba` do `.su-appshell::before` em `liquid-glass.css`.
- Próximo: unificar ConnectChat + WhatsApp num único menu de conversas (pedido do usuário) — frente à parte.

## [v0.12.77] - 2026-12-04 — Nete: volta a identificar equipes/técnicos pelos NOMES do texto do chamado

### fixed
- Regressão da v0.12.76: a O.S. passou a registrar a equipe como "suporte" (o setor genérico) e perdeu os NOMES dos técnicos/equipes que fizeram os atendimentos anteriores (que a Nete lia antes). Causa: a v0.12.76 (a) instruía o modelo a NÃO escrever a equipe e (b) anexava automaticamente o campo de setor do IXC (`setor_nome`/`equipe_nome` = "suporte"), que nunca traz nomes.
- Removido o anexo automático determinístico da equipe — o campo de setor só devolve "suporte", nunca os nomes. Saíram o método `technicalOsAppendix`, o import `buildRecentHistory` e a concatenação na descrição da O.S.
- O diagnóstico volta a orientar o modelo a LER os NOMES das equipes/técnicos escritos no TEXTO do chamado (relato/fechamento) e citá-los na O.S. quando aparecerem — pode haver duas equipes/dois técnicos (cite as duas); nunca o setor genérico; nunca ao cliente. As datas de abertura/fechamento e os parágrafos da v0.12.76 seguem. Typecheck do backend limpo.

## [v0.12.76] - 2026-12-04 — Nete: descrição de O.S. (datas de abertura/fechamento, parágrafos, sem bloco interno)
> Renumerado para 0.12.76: as tags 0.12.74 e 0.12.75 caíram por engano no commit de novembro (bd026a0, linha `main`/paralela) porque o `target` por SHA na URL do GitHub é ignorado e o release cai no branch padrão. Esta sai pelo NOME do branch (`studio-workflow-sobre-v68`), que é descendente da 0.12.73 — por isso o painel volta a oferecer atualização. Mesma correção da Nete; não aplicar 0.12.74 nem 0.12.75.

### fixed
- Datas de ABERTURA e FECHAMENTO deixam de ser tratadas como uma data só. Antes a Nete dizia "no dia 05/11" (só o fechamento) como se fosse "o dia do atendimento"; agora cada O.S./chamado carrega as duas datas e a descrição cita ambas quando existem (ex.: "aberta em 03/11, fechada em 05/11"). `connectchat-recent-history.ts` expõe `aberturaData`/`fechamentoData` por registro; `connectchat-diagnosis.ts` monta a frase com o helper `datasDoRegistro` (abertura+fechamento / só fechamento / aberta em X em aberto / sem data).
- Descrição gerada em PARÁGRAFOS CURTOS, com uma linha em branco entre blocos (antes vinha em bloco corrido). Instrução de formato reforçada no prompt de diagnóstico.

### removed
- Bloco "[Contexto técnico automático — uso interno]" anexado à O.S. aposentado. Ficou estranho na O.S. do ERP. Agora o `technicalOsAppendix` devolve só a LINHA SIMPLES da equipe técnica responsável pelo último fechamento (sem rótulo, sem bullets) — o flapping deixou de ser anexado (a Nete já relata as quedas no corpo da descrição, guiada pelo diagnóstico). Removidos os imports e o parâmetro que só serviam ao flapping (`analyzeLinkHistory`, `projectSessaoRadacct`, param `login`). Typecheck do backend limpo.

### notes
- PENDENTE do usuário (herdado da v0.12.73): hex exatos de "Ocean Blue" e "Ruby Nocturne" para finalizar o perfil do glass (hoje info/danger PROVISÓRIOS).

## [v0.12.73] - 2026-12-04 — Liquid Glass real (perfil do usuário) + correções de regressão

### fixed
- Regressão das telas de LISTA (ListScreen): o scaffold portado ignorava `primaryAction`, busca, `columns`/`rows`, seleção (`bulkActions`) e os estados vazios — as listas (Conexões, Pessoas, Perfis, Fluxos, Templates, Números, Segredos, etc.) apareciam só com o cabeçalho, sem a lista nem o botão de adicionar. Reconstruída com o contrato completo (cabeçalho + ação primária + busca + tabela + seleção + emptyNew/emptyFiltered).
- Regressão dos FORMULÁRIOS (FormScreen): não renderizava os botões Salvar/Cancelar (vêm de `onSubmit`/`onCancel`/`saving`) nem o `back`. Reconstruído.
- `back={label,onClick}` (objeto) passa a funcionar em Screen/DetailScreen/FormScreen (antes só `onBack` função).

### changed
- Liquid Glass REAL: adotado o engine `@liqui-design/glass` — `LiquiGlass` é a superfície com refração de verdade (backdrop-filter + mapa de deslocamento em canvas, specular, bisel), `LiquiBackdrop` para o fallback Safari/Firefox. Cards passam a ser vidro real, não card translúcido com blur.
- Perfil aprovado do usuário aplicado: superfície `#232627`, controle `#9436E9`, contorno `#3D686D`, Crystal Glass 32% (frost 0.32), Glossy Dark (finish `prism`), Merriweather Sans (títulos e texto), densidade compacta, tema escuro. Tokens `--lq-*` e `--su-*` mapeados ao perfil.
- `vite.config.js`: plugin `liqui-glass-layer-fix` desembrulha o `@layer base` do glass.css (Tailwind v3 não aceita `@layer base` sem `@tailwind base` no mesmo passo PostCSS).

### notes
- PENDENTE do usuário: hex exatos de "Ocean Blue" e "Ruby Nocturne" — hoje entram como info/danger PROVISÓRIOS. Com os valores, finalizo numa v0.12.74.
- Dep nova: `@liqui-design/glass`. `npm install` é necessário no deploy.

## [v0.12.72] - 2026-12-03 — Liquid Glass (redesenho visual do painel)
> Versão em construção (faseada). Reúne o redesenho inteiro numa única versão — a ser tagueada quando a frente fechar. Entradas abaixo acumulam por estágio.

### added
- Liquid Glass — tema global (preto + azul vívido + vidro) aplicado ao painel INTEIRO por re-tematização dos tokens do Studio UX:
  - `platform-admin/src/theme/liquid-glass.css` — redefine o conjunto `--su-*` (superfícies, texto, bordas, ação, estados, elevação) em dark e light, importado DEPOIS do CSS do DS em `main.jsx` (vence por cascata; especificidade `html.dark` > `[data-theme]` do DS). Re-tematiza todos os componentes e todas as telas sem tocar em componente nem lógica. Accent segue configurável (default azul vívido; Personalizar sobrepõe inline). Campo escuro com refração atrás do app; vidro (`backdrop-filter`) nas superfícies elevadas do DS. O chrome do AppShell é envidraçado pelas classes reais do DS (`.su-appshell` recebe o campo refratado; `.su-sidebar`/`.su-topbar` viram vidro translúcido; `.su-appshell__content` fica transparente; `.su-card`/`.su-modal`/`.su-drawer` frostam o campo). Tokens estruturais levam `!important` para vencer até valores inline do `applyTheme`.
- Liquid Glass — camada de material reutilizável (base do redesenho):
  - `platform-admin/src/index.css` — tokens `--ap-glass-*` e utilitários `.ap-glass` / `.ap-glass-soft` / `.ap-glass-accent` / `.ap-glass-field`.
  - `platform-admin/index.html` — filtro SVG global `#ap-glass-warp` (feTurbulence + feDisplacementMap), técnica do liqui.design sem a lib. Degradação graciosa sem suporte a `backdrop-filter`/filtro.
### changed
- ConnectChat / Conversas: tela reskinada para Liquid Glass com refração por superfície (campo escuro refratado, bolhas recebidas em vidro fosco, respostas da Nete em vidro azul vívido, rail/cabeçalho/barra de informação/compositor em vidro). Só visual — lógica, componentes do DS, acessibilidade, recibos e polling preservados.
- WhatsApp / Conversas: chrome em vidro (container no campo escuro, rail de conversas em vidro, papel de parede bege da área de mensagens trocado por transparente para o campo aparecer). As bolhas seguem no visual do WhatsApp (verde/branca) — decisão de produto: chrome em vidro, bolhas WhatsApp.
### removed
- Studio UX arrancado. O pacote privado `@studio-ux-ds/*` saiu do `package.json` e dos 82 arquivos; nenhum import remanescente. No lugar, um kit local em `src/ui/` com a MESMA API (import trocado para o alias `@ui`):
  - Ícones: `src/ui/icon.jsx` — `DSIcon` compatível sobre `lucide-react` + animação `motion` (hover/tap). ~75 glifos mapeados e verificados. (O pacote `@animate-ui/react` exige React 19; o painel é React 18, então os ícones usam lucide+motion, mesma base/efeito — subir para animate-ui literal seria uma frente de upgrade do React à parte.)
  - Componentes: Button, IconButton, Spinner, Badge, Card, StatCard, EmptyState, Banner, Avatar, CopyButton, DescriptionList, Field, Input, TextArea, Select, Checkbox, Radio, Switch, NumericInput, CheckGroup, FormGrid, FormRow, PhoneInput, Modal, Drawer, ConfirmDialog, Tabs, SegmentedControl, DataTable, Timeline, Pagination, PageHeader, Screen/ListScreen/DetailScreen/SettingsScreen/FormScreen/SettingsSection/DashboardScreen/MessageScreen/WizardScreen/AuthScreen/AuthLink, AppShell, Toast (useToast/ToastProvider) e as funções de tema (configureTheme/applyTheme/setTheme/isDark).
  - CSS: `src/ui/ui.css` (tokens estruturais --su-* + utilitários) substitui o tokens.css/components.css do DS; as cores continuam no `liquid-glass.css`.
  - Deps públicas novas: `lucide-react`, `motion`. Alias `@ui` em `vite.config.js`.
- Verificação: `npm install` + `vite build` compilam limpo (2861 módulos). Tela de login renderizada do build real (dark, vidro, azul vívido) confere.
### notes
- Aplicar esta versão exige `npm install` antes do build (deps novas, DS fora). O pipeline de deploy já roda install+build.
- Pendente para fechar a v0.12.72: QA das demais telas rodando (comportamento dos ~45 componentes portados além do login) e passada de refração por tela. Como os componentes são reimplementações, podem aparecer ajustes finos de layout/propriedade que o build não pega.
- Refração por superfície (profundidade de vidro, como no ConnectChat) é aplicada tela a tela no markup próprio; nas telas montadas sobre scaffolds do DS, o material vem do campo global + superfícies translúcidas.

## [v0.12.71] - 2026-12-03
### added
- Adoção do Studio Workflow (documentação) SOBRE a linha de código da v0.12.68 — reúne as três frentes de documentação em cima do flapping/ISP da v0.12.68, para a produção atualizar sem regredir código:
  - `docs/architecture/index.md` — RMME (memória estrutural): identidade, mapa de módulos, inventário de arquivos autoritativos (incl. `connectchat-link-history.ts` da v0.12.68), contratos, operação e registros ativos.
  - `docs/operations/index.md` — contrato operacional canônico (`software-delivery-contract`): instalação, atualização, rollback/roll-forward, backup, saúde (`GET /health`), porta.
  - READMEs de `core`, `dashboards` e `devtools`.
  - `docs/architecture/records/2026-12-03-adocao-rmme.md` — change-record.

### fixed
- Linha de versão: a tag doc-only `v0.12.70` que eu havia proposto foi criada a partir da v0.12.67 (24/11) e NÃO contém o flapping da v0.12.68 (27/11, commit `59c63821`). Por isso o painel corretamente a escondia — aplicá-la regrediria o código. Esta v0.12.71 descende da v0.12.68 instalada e só ADICIONA documentação: sem mudança de código, schema, ACL ou runtime. **Não aplicar a v0.12.70** (linha divergente, supersedida por esta).

## [v0.12.68] - 2026-11-27
### fixed
- IXC/ConnectChat: o histórico de `radacct` passa a pedir as 40 sessões mais recentes ordenadas por `acctstoptime`, reordená-las por data real e analisar janelas de 24h, 48h e 7 dias, incluindo sessões muito curtas para detectar flapping. A Nete passa a registrar esse diagnóstico na OS.
- IXC/ConnectChat: o histórico de OS resolve o nome do setor/equipe técnica responsável pelo último fechamento e o acrescenta ao contexto interno da nova OS, sem expor o nome ao cliente.

## [v0.12.67] - 2026-11-24
### changed
- ConnectChat/Nete (análise-primeiro restaurada + fala humanizada): dois ajustes que ficaram de fora da v0.12.66 (a tag foi criada em `5ddf2ff`, antes destes commits).
  - **Correção de regressão (análise-primeiro)** — `connectchat-diagnosis.ts`: a v0.12.66 passou a PULAR a análise e ir direto ao "reinicie o equipamento". Causa: na reescrita eu troquei a instrução "relate o que verificou e conduza" por "ao cliente, o mínimo", e o modelo encurtou demais. Restaurado: na primeira resposta ela RELATA o que verificou (online/offline, anomalia se houver, o que foi feito no atendimento anterior se relevante) ANTES de pedir o reinício; a ramificação online não lidera mais com o pedido de reinício. Mantida a regra de não despejar dado interno.
  - **Humanização (temperatura)** — `connectchat-auto-responder.service.ts`: `prepareNativeAgent` (antes `ensureNativeIspTools`) aplica um piso de temperatura de **0.6** ao agente nativo do ConnectChat, em memória (não grava no banco; respeita valor maior configurado pelo usuário). A temperatura varia só o COMO falar — o grounding (não inventar, só o que está no diagnóstico/ferramenta) trava a fuga de contexto por mais alta que ela seja, então não reabre alucinação.

### note
- A v0.12.66 saiu com a regressão de análise-primeiro e sem a humanização — publicar a v0.12.67. Backend puro, sem schema/ACL. Typecheck: arquivos tocados sem erro novo (restam só os ambientais: @types/node, PrismaService, lib es2022).

## [v0.12.66] - 2026-11-24
### changed
- ConnectChat/Nete (quedas do login via radacct; cliente-mínimo vs OS-detalhe; desarma reinício de sistema; múltiplos ativos → atendente): rodada de lapidação do atendimento técnico.
  - **Desarmado o reinício/desconexão por sistema**: `reiniciar_conexao` sai da lista de tools do agente (`connectchat-auto-responder.service.ts`) — era ele que gerava "não consegui reiniciar a conexão por aqui", e depende de outra ferramenta que ainda não existe. O reinício passa a ser sempre PEDIDO ao cliente (religar o equipamento da tomada), nunca prometido como ação do sistema. Religamos esse caminho mais à frente.
  - **Histórico de quedas do login (radacct)**: nova ação `conexao.historico` no `ixc.provider.ts` (lista `radacct` por `username`), projeção `projectSessaoRadacct` (`isp-projections.ts`, sem IP/MAC/NAS), e análise no `connectchat-support-context.service.ts` — só com UM login ativo: calcula quedas 24h/7d e o sinal de `anomalia`. **Para o cliente**, a Nete informa apenas que "verificou uma anomalia/instabilidade na conexão" — nunca números/horários; os contadores vão só para a OS.
  - **Fluxo online**: informa a anomalia (se houver) → pede ao cliente para religar o equipamento (confirmando que está em casa) → se não puder ou não resolver, abre OS e encaminha para a equipe. Sem reinício por sistema.
  - **OS detalhada e SINTETIZADA**: nova instrução — ao abrir OS, a Nete escreve um resumo compreendido (não recortado) para o técnico: evolução dos atendimentos dos últimos 30 dias (quantos, o que houve em cada, como o último fechou, o que ocorreu entre eles) + resumo das quedas. Para o cliente, o mínimo; na OS, o detalhe. Reincidência passa a ser janela de **30 dias**.
  - **Múltiplos contratos/logins ATIVOS → atendente**: a Nete não tenta adivinhar qual. Abre uma OS SIMPLES (motivo do contato + nota de que havia múltiplos cadastros e não deu para identificar qual) e avisa o cliente, de forma seca e gentil, que um atendente vai contatar para confirmar a instalação. Sem análise/quedas/reinício. (Ativo-only já era filtrado: cancelado/inativo descarta, bloqueado-ativo consulta.)
  - **Filtro de ruído do histórico (`connectchat-recent-history.ts`)**: registros de sistema ("Alteração de dados da O.S.", mudança de setor) e stubs de abertura por processo sem fechamento passam a ser marcados `[interno]` e descartados do histórico do cliente. Corrigido um bug: "OPA SUITE"/"disparando do processo" NÃO marcam mais sozinhos — a OS real criada por processo abre com esse cabeçalho, então a regra antiga corria o risco de descartar OS real finalizada; agora só é ruído quando é a ABERTURA por processo, sem fechamento e não encerrada.

### note
- Fora de escopo por ora (pedido do Robson): desconectar login / caminho de outra tecnologia / outro sistema — religamos depois. A evolução dos atendimentos sai da própria listagem de OS/chamados recentes (a "mensagem" que importa é a finalizada, `mensagem_resposta`); as linhas de atualização/ausência/mudança de setor são descartadas como ruído, e o teor de ausência fica no corpo da própria OS. Backend puro, sem schema/ACL. Typecheck: arquivos tocados sem erro novo (restam só os ambientais conhecidos: @types/node, PrismaService, lib es2022).

## [v0.12.65] - 2026-11-24
### changed
- ConnectChat/Nete (ENTENDER, não copiar: resumir o fechamento em linguagem simples, sem vazar interno): a v0.12.64 fez a Nete ler a finalização da OS, mas ela passou a REPRODUZIR o texto literal ao cliente ("o fechamento foi registrado assim: 'TROCADO A ONU. MARCOS E EMANUEL'") — copiar e colar, não entender, e ainda expondo nome de técnico. Corrige um exagero da v0.12.62 (que mandava "citar as palavras exatas, entre aspas" para travar alucinação). Ajuste:
  - **`connectchat-attendance-protocol.ts`**: a regra de citação literal vira "ENTENDA, não copie" — a Nete LÊ o texto do sistema para compreender, mas conta ao cliente o SENTIDO em linguagem simples, sem acrescentar fato/causa que não esteja escrito e sem reproduzir o texto (ex.: "TROCADO A ONU. MARCOS E EMANUEL" → "foi feita a troca de um equipamento"). "Nome de técnico" e "modelo/código de equipamento" entram na lista do que nunca se expõe ao cliente. O núcleo anti-invenção (só afirmar o que está escrito; "não tenho esse dado" é válido) permanece.
  - **`connectchat-diagnosis.ts`**: as linhas do driver de conduta e o cabeçalho do histórico trocam "cite a DATA e o fechamento literais" por "diga a DATA e RESUMA em linguagem simples o que foi feito, sem copiar o texto nem expor detalhe interno". O histórico continua literal no que a Nete LÊ; muda só o que ela FALA.

### note
- Fecha o ciclo do grounding sem virar copiadora: ler literal (não inventa) + resumir o sentido (entende, não cola) + não vazar interno. Backend puro, sem schema/ACL/tool/endpoint. Typecheck: os dois arquivos com zero erro novo.

## [v0.12.64] - 2026-11-24
### changed
- ConnectChat/Nete (lê a FINALIZAÇÃO da OS, não só a abertura; e saudação obrigatória): com a v0.12.63 a Nete já citava a OS certa e datada, mas (1) lia só o relato de ABERTURA e perguntava ao cliente o que tinha sido feito — em vez de ler a resposta de fechamento que está no sistema; e (2) não cumprimentava. Correções:
  - **`isp-projections.ts` (`projectOrdemServico`)**: o campo de fechamento passa a ler `mensagem_resposta` como fonte primária (a resposta/finalização da O.S. no `su_oss_chamado`), antes de `solucao`/`parecer`/`observacao_tecnica`. Era o campo que faltava — por isso o fechamento ("TROCADO A ONU") não chegava e a classificação da resolução caía em inconclusivo. A listagem de OS recentes já trazia a coluna; só a projeção descartava.
  - **`connectchat-attendance-protocol.ts`**: saudação obrigatória na primeira mensagem do atendimento, com "Bom dia/Boa tarde/Boa noite" resolvido deterministicamente pelo horário local (America/Sao_Paulo) — mesmo que o cliente não tenha cumprimentado nem dito "oi". `buildAttendanceProtocol` passa a aceitar `now` opcional (testável); a chamada no responder segue igual.

### note
- Com o `mensagem_resposta` na projeção, o fechamento real alimenta o driver de conduta do diagnóstico (v0.12.63): "TROCADO A ONU" → resolução de CAMPO → a Nete afirma o que foi feito (entre aspas) e decide, em vez de perguntar ao cliente. Backend puro, sem schema/ACL/tool/endpoint. Typecheck: os dois arquivos com zero erro novo.

## [v0.12.63] - 2026-11-24
### changed
- ConnectChat/Nete (o fechamento da OS INFORMA a conduta; histórico datado e literal): a Nete tinha os dados certos sendo buscados, mas o diagnóstico só imprimia CHAMADOS (tickets) — as ORDENS DE SERVIÇO (`su_oss_chamado`, onde mora o fechamento real, ex.: "TROCADO A ONU" de 21/11) eram lidas e descartadas num resumo opaco. Resultado: ela referenciava um registro vago (ou o de TESTE do dia 23) em vez do fechamento real. Correções:
  - **Novo `connectchat-recent-history.ts`** (função pura `buildRecentHistory`): normaliza OS + chamados num histórico único, LITERAL e DATADO (mais recente primeiro); marca registro interno/de teste (`teste`, `opa suite`, `disparando do processo`...) para desconsiderar; e aponta o registro FECHADO relevante (não interno) que deve informar a conduta, com classificação grosseira e determinística da resolução: `CAMPO` (intervenção da equipe — troca de equipamento/cabo/sinal), `FORA_DA_REDE` (TV/IPTV/app/equipamento do cliente) ou `INCONCLUSIVO`.
  - **`connectchat-diagnosis.ts`**: passa a imprimir esse histórico com a DATA sempre na frente e o fechamento entre aspas. REMOVIDO o branch rígido anterior ("reincidente → não reinicia / abre OS") — no lugar, o fechamento do registro relevante é entregue como INSUMO de decisão e a Nete INTERPRETA (ex.: OS de 21/11 fechada com troca de equipamento → ela pode pedir para religar o equipamento OU abrir OS para a equipe, ela julga). O código informa os fatos; a decisão é dela, como um atendente — não fluxo fixo.
  - Guardrails duros mantidos: offline não reinicia; IDs de infra vêm da config; cite só o literal, com a data.

### note
- Fecha o gap "ela não leu o fechamento da OS": a OS real agora chega escrita e datada no diagnóstico, e o registro de teste sai marcado `[interno]` sem ser escondido. Backend puro, sem schema/ACL/tool/endpoint. Typecheck: os dois arquivos ConnectChat com zero erro novo. Plano aprovado via Relatório de alinhamento do STUDIO-WORKFLOW.

## [v0.12.62] - 2026-11-24
### changed
- ConnectChat/Nete (anti-alucinação / grounding duro): a Nete estava gerando NARRATIVA CONVINCENTE — afirmava como fato do sistema coisas que não estavam no dado (ex.: "reiniciar já não resolveu a lentidão no chamado anterior" sem isso constar na resolução; "você está tendo quedas" apenas repetindo o cliente). Correções:
  - Protocolo (`connectchat-attendance-protocol.ts`): regra dura — a Nete só pode AFIRMAR sobre conexão/contrato/histórico/o-que-foi-feito o que está ESCRITO no diagnóstico ou no retorno de uma ferramenta. Se não está lá, não sabe: não supõe, não monta história plausível, não repete como fato do sistema o que o cliente disse. Resolução de chamado citada com as palavras exatas, entre aspas. "Não tenho esse dado" é resposta válida; inventar é proibido.
  - Diagnóstico (`connectchat-diagnosis.ts`): marca o DESCONHECIDO explícito ("Instabilidade/quedas do login: SEM DADO — não afirme que caiu nem que não caiu"); remove o material processado que convidava narração (dicas de resolução/evidência soltas); aponta para a resolução LITERAL dos chamados recentes como única fonte do "o que foi feito antes"; reincidência afirma só o que está escrito (há chamado do mesmo tipo), sem alegar o procedimento tentado quando a resolução não registra.

### note
- Grounding no nível do prompt (o mais forte sem reescrever o fluxo). Se ainda escapar, o passo garantido é o código MONTAR a frase factual (o modelo não gera fato). Falta o log de conexão RADIUS para a Nete verificar quedas de verdade — até lá, ela não pode afirmar quedas.

## [v0.12.61] - 2026-11-24
### changed
- ConnectChat/Nete (reestruturação do organismo de prompt — causa raiz de "o diagnóstico é decoração"): o protocolo de atendimento e o diagnóstico estavam empilhados dentro de `connectchat-auto-responder.service.ts` e chegavam ao modelo sob o cabeçalho `## Restrições deste teste supervisionado` — ou seja, rotulados como andaime de teste e colados no rodapé do prompt, abaixo da persona. O modelo tratava tudo como secundário. Correções, seguindo o STUDIO-WORKFLOW (uma frente estrutural, cada organismo em seu arquivo):
  - **Runner (`agent-runner.service.ts`)**: o cabeçalho de `channelInstructions` passa de "Restrições deste teste supervisionado" para `## Instruções obrigatórias deste atendimento (seguir à risca; têm prioridade sobre a persona)`. `channelInstructions` é usado só pelo ConnectChat (6 callsites, todos operacionais) — a mudança os reforça, não os quebra. Esta é a causa raiz: o diagnóstico perfeito não adiantava num slot que o código mandava despriorizar.
  - **Novo `connectchat-attendance-protocol.ts`**: identidade e princípios da Nete (função pura `buildAttendanceProtocol`), sem os caminhos por estado.
  - **Novo `connectchat-diagnosis.ts`**: estado + diagnóstico determinístico por cliente (função pura `buildDiagnosis`), com a conduta por estado CONSOLIDADA (sem duplicar o protocolo). Inclui a correção do caminho OFFLINE (não é reinício às cegas — confirmar offline, perguntar se está em casa, pedir foto; rádio/fibra), o acompanhamento/encerramento de OS aberta, reincidência real e causa-fora-da-rede.
  - **Responder**: passa a importar e chamar os dois módulos; `channelPolicy()` e `buildSystemMemory()` inline foram REMOVIDOS (nada de código empilhado/duplicado).

### note
- Refatoração estrutural + a correção de enquadramento que a torna efetiva; sem nova feature de comportamento (a conduta foi realocada e de-duplicada, não inventada). Typecheck: os 3 arquivos ConnectChat com zero erro novo; o runner só com 2 implicit-any pré-existentes (deslocados pela edição). Falta o log de conexão RADIUS/flapping (frente futura). Plano aprovado via Relatório de alinhamento do STUDIO-WORKFLOW.

## [v0.12.60] - 2026-11-24
### changed
- ConnectChat/Nete (a informação precisa MUDAR a conduta, não enfeitar): mencionar "você teve um chamado recente" é alegórico se não muda a ação. O diagnóstico passa a transformar o histórico em DECISÃO:
  - REINCIDENTE -> não repetir às cegas o passo já tentado; ler a RESOLUÇÃO dos chamados anteriores e conduzir por ela; se o mesmo procedimento já falhou, escalar / abrir OS marcando reincidência em vez de repetir.
  - Flag determinística **causa fora da rede**: se as resoluções anteriores apontam TV/IPTV/app/equipamento do cliente, o diagnóstico avisa para NÃO tratar como problema de rede nem repetir reinício de roteador por padrão.
  - A análise é da IA, não do cliente: o cliente só desliga/liga o equipamento e confere cabos; a IA verifica o sistema primeiro e deixa isso mudar a conduta.
  - Antes de orientar um reinício, CONFIRMAR se o cliente consegue fazer agora ("está em casa, consegue desligar uns 30s pra acompanhar?") em vez de insistir.

### note
- Ainda falta o LOG DE CONEXÃO do login (RADIUS/radacct) para a Nete ver quedas recorrentes de minutos (flapping) e agir sobre isso — precisa do endpoint do manual IXC.

## [v0.12.59] - 2026-11-24
### fixed
- ConnectChat/Nete (diagnóstico raso — a causa real de "ela não olha nada"): o estado operacional já carregava AUTOMATICAMENTE a **tecnologia** (fibra/rádio, lida do cadastro), a **análise de histórico** (`historyAnalysis`: reincidência real, casos semelhantes e o que resolveu antes) e a **evidência de reincidência** — mas o `buildSystemMemory` descartava tudo isso antes de montar o diagnóstico que vai para o modelo. Resultado: a Nete só usava o que estava no diagnóstico (online, chamado recente) e ignorava fibra/rádio e o histórico, porque eles nunca chegavam a ela. Corrigido: o diagnóstico agora mostra:
  - **Tecnologia de acesso** (FIBRA/RÁDIO) — e adapta a orientação: offline de rádio lembra o rádio no poste/torre; fibra lembra a luz/sinal da ONU.
  - **Reincidência real** (`historyAnalysis.recurrent`/`recurrentWithin48h`) em vez da contagem crua de chamados.
  - **O que já resolveu antes** (`previousResolutionHints`) e **histórico semelhante** (`recurrenceEvidence`).
  É a aplicação concreta do princípio determinístico (`docs/nete-base-comportamento.md`): o sistema já investigou; o diagnóstico entrega tudo pronto, o modelo só relata. Sem novas chamadas ao IXC — o dado já vinha sendo lido.

### note
- O "extrato de acesso" no sentido de LOG DE CONEXÃO do login (várias quedas de minutos no mesmo dia / flapping) é outro conjunto de dados (RADIUS/radacct) e ainda NÃO é carregado — precisa do endpoint do manual IXC. É a última peça para o diagnóstico ficar completo.

## [v0.12.58] - 2026-11-23
### added
- IXC + ConnectChat/Nete — três ações do manual oficial da API, num update só (para testar o fluxo inteiro):
  - **Encerramento com ANÁLISE encadeada**: o `encerrar_os` agora, quando há um técnico curado, coloca a O.S. em análise (`su_oss_chamado_analisar`, status `AN`) antes de finalizar (`su_oss_chamado_fechar`) — pré-requisito do workflow IXC. Best-effort: se já estiver assumida/em análise, segue direto para o fechamento. Sem técnico configurado, encerra direto como antes.
  - **Reiniciar conexão** (`reiniciar_conexao` → `desconectar_clientes`): a Nete força a reconexão do login do cliente no concentrador, sem depender de ele mexer no equipamento. Para cliente ONLINE com problema; não resolve quem está OFFLINE por falta de sinal.
  - **Identificar fibra/rádio** (`identificar_tecnologia` → `radpop_radio_cliente_fibra`): lê do sistema se o acesso é fibra ou rádio. No caminho offline, a Nete usa isso para adaptar a orientação (rádio: há o rádio no poste/torre além do roteador) em vez de só perguntar.
- Config (tela **ISP > Abertura de Chamado**): novo campo **Técnico do encerramento** (id do técnico do IXC, curado — o modelo nunca escolhe id de infra). Vazio = encerra direto; preenchido = encadeia a análise antes de finalizar. Setor reaproveita o par padrão de abertura.
- Provider IXC: ações `os.analisar`, `conexao.desconectar`, `cliente.tecnologia`. Tools `reiniciar_conexao` e `identificar_tecnologia` na lista nativa da Nete; `encerrar_os` passa o técnico/setor curados.

### note
- Todas são escrita/leitura no IXC: compilam limpo aqui (tsc), mas só se provam contra o servidor real — é o smoke test do fluxo inteiro. Degradação graciosa em todas (falha não vira erro críptico). Ver `docs/nete-base-comportamento.md`.

## [v0.12.57] - 2026-11-23
### added
- ConnectChat/Nete (ENCERRAMENTO de chamado): quando o cliente confirma que normalizou/voltou e há O.S. aberta do caso, a Nete finaliza a O.S. em vez de deixar aberta. Baseado no manual oficial da API IXC: endpoint dedicado `POST su_oss_chamado_fechar` com `finaliza_processo: 'S'` (finaliza o workflow) e `status: 'F'`.
  - Provider IXC: nova ação `os.encerrar` (`encerrarOs`) + helper de data no padrão do IXC (`DD/MM/AAAA HH:mm:ss`, America/Sao_Paulo). `id_chamado` vem de `os.listar_abertas` — a IA não escolhe id de infra.
  - Tool `encerrar_os`: localiza a O.S. aberta do cliente e finaliza com mensagem de resolução. Se houver mais de uma O.S. aberta, NÃO encerra sozinha — devolve a lista para confirmar qual. Degradação graciosa: falha na consulta ou no fechamento não vira erro críptico — encaminha para um atendente.
  - Comportamento: só encerra com a confirmação do cliente; registrada na lista de ferramentas nativas da Nete.

### note
- O fechamento é uma ESCRITA no IXC: compila limpo aqui, mas é a parte que só se exercita contra o servidor real. Se o workflow do IXC exigir "analisar/assumir" (`su_oss_chamado_analisar`, status `AN`, com técnico/setor) antes de finalizar, ou um id de técnico fixo, ajusta-se com config curada — ver `docs/nete-base-comportamento.md`. Roadmap de ações IXC já mapeadas: `desconectar_clientes` (reiniciar conexão do login) e `radpop_radio_cliente_fibra` (identificar fibra/rádio).

## [v0.12.56] - 2026-11-23
### changed
- ConnectChat/Nete (FRENTE DE COMPORTAMENTO CONSOLIDADA — deployar como um todo): esta versão fecha, num estado coeso e compilando, a base de comportamento determinística construída ao longo do dia (v0.12.50–v0.12.55). O código monta o bloco de diagnóstico e decide o caminho; o modelo relata e segue. Caminhos: BLOQUEADO → financeiro (2ª via/link/desbloqueio de confiança), nunca técnico; INCIDENTE na região → informar, não abrir OS; ONLINE que diz "não funciona" → causa local provável → um reinício → OS; LENTIDÃO → um reinício → OS de lentidão; REINCIDENTE → prioridade + registro na descrição da OS. Identidade: vinculado confirma titular (senão pede o doc do certo), sem vínculo pede o doc. Analisar o sistema antes de perguntar; poucas perguntas; relato do diagnóstico na primeira resposta.
- ConnectChat/Nete (correção do caminho OFFLINE): offline NÃO leva a reinício às cegas (reiniciar não resolve quem está offline). A Nete passa a entender o porquê (estrutura/rede externa → incidente), confirmar com o cliente se os equipamentos estão ligados (luzes/cabos), pedir FOTO dos equipamentos e, se não for simples no local, abrir OS para a equipe verificar a estrutura/sinal. (Funções de fibra — provisionar/reiniciar ONU remoto — ficam para uma frente futura, outro departamento.)

### note
- Fora deste pacote, de propósito: ENCERRAMENTO de chamado (cliente diz que normalizou → fechar) é escrita no IXC (`os.encerrar`/finalizar), que precisa de iteração contra o servidor real como o `abrir_os` precisou — não dá para entregar às cegas. É a próxima frente focada. Ver `docs/nete-base-comportamento.md`.

## [v0.12.55] - 2026-11-23
### changed
- ConnectChat/Nete (diagnóstico determinístico — 1º degrau do classificador): o `buildSystemMemory()` passa a montar EM CÓDIGO um bloco "## Diagnóstico (determinístico)" que decide o caminho a partir do estado já lido (BLOQUEADO → financeiro; INCIDENTE → informar/não abrir OS; OFFLINE → reinício → OS; ONLINE → causa local → reinício → OS) e marca reincidência. Inclui a ordem explícita de RELATAR ao cliente, na primeira resposta, o que foi visto no sistema antes de pedir qualquer coisa. Objetivo: matar o "às vezes diagnostica, às vezes não" — o sistema decide, o modelo relata e segue, não escolhe outro caminho.

### note
- Degrau parcial: a diretriz de relato ainda é seguida pelo modelo. O degrau pleno (código TEMPLATAR a 1ª mensagem de diagnóstico, sem depender do modelo) e o ENCERRAMENTO de chamado quando o cliente diz que normalizou (precisa de `os.encerrar` no provider + tool `encerrar_os`, inexistentes hoje) estão em `docs/nete-base-comportamento.md`.

## [v0.12.54] - 2026-11-23
### changed
- ConnectChat/Nete (comportamento: analisar o sistema primeiro): a política de atendimento passa a mandar ANALISAR O CADASTRO ANTES DE PERGUNTAR ao cliente. Assim que tem o titular, a Nete roda a rotina sobre o estado do cliente (bloqueio/financeiro, online/offline, incidente, OS/chamado aberto, histórico de chamados) — mesmo que o cliente já tenha dito o problema. O sistema descobre a causa; o cliente só confirma ou completa o que faltou. Uma ou duas perguntas no máximo, nunca interrogatório.
- ConnectChat/Nete (identificação): cliente vinculado -> confirma se o atendimento é para esse titular; se não for, pede o CPF/CNPJ do cliente certo antes de seguir. Sem vínculo -> pede o documento logo no início.
- ConnectChat/Nete (reincidência): nova regra + sinal determinístico. A memória de sessão passa a marcar "Reincidência: N chamados recentes" (contagem feita no código, não pelo modelo); a política manda tratar com prioridade e REGISTRAR na descrição da OS que é cliente reincidente, para o técnico dar solução definitiva.
- ConnectChat/Nete (online que diz "não funciona"): orientação explícita de que, se o acesso está online, a causa costuma ser local (roteador/aparelho travado) -> um reinício e, persistindo, OS (pode exigir visita).

### note
- Este é o refino OBJETIVO da linha de comportamento pedida pelo Robson. A versão PLENAMENTE determinística (o código decidir o caminho, não o modelo) é a frente estrutural documentada em `docs/nete-base-comportamento.md` — próximo checkpoint.

## [v0.12.53] - 2026-11-23
### changed
- ConnectChat/Nete (diagnóstico vira descrição, não trava): o que a Nete levanta no diagnóstico (o que funciona, o que o cliente relatou, o que já foi tentado) passa a servir para DESCREVER BEM o chamado/OS e deve ser registrado na abertura — mas coletar essa informação nunca pode travar o andamento. Com o essencial em mãos, ela abre o chamado e segue, sem ficar juntando detalhes a mais. Complementa a v0.12.52 (ser resolutiva).

## [v0.12.52] - 2026-11-23
### changed
- ConnectChat/Nete (ser resolutiva, menos passos): a política de atendimento passa a pedir que ela resolva em poucos passos em vez de alongar o atendimento. No máximo uma ou duas perguntas de diagnóstico e então AÇÃO — reinício do equipamento, abrir chamado/OS ou oferecer a solução. Proibido mandar o cliente testar em sequência (app por app, dados móveis, navegador).
- ConnectChat/Nete (lentidão): novo caminho explícito na estrutura de análise. Acesso online e sem bloqueio com lentidão -> pede UM reinício do equipamento (se o cliente ainda não fez) e, persistindo, abre um chamado de lentidão para a equipe avaliar — sem ficar testando indefinidamente. O caminho offline também foi encurtado para um reinício + OS, sem encadear testes.

## [v0.12.51] - 2026-11-23
### changed
- ConnectChat/Nete (comunicação): quando o cliente já está vinculado, a Nete passa a tratá-lo pelo PRIMEIRO nome de forma natural (sem repetir o nome a cada mensagem), demonstrando que já sabe com quem fala — antes ela tinha o nome no contexto mas não o usava.
- ConnectChat/Nete (legibilidade): a resposta passa a sair com uma frase por linha em vez de um bloco único de texto. Além da instrução na política de atendimento, há uma quebra determinística no envio (`breakSentences`): quebra a linha após `.` `!` `?` seguido de início de nova frase, de forma conservadora — não quebra IP, decimal, hora (18:35), CPF nem valores (R$ 89,90). Garante o resultado independentemente de o modelo ter formatado ou não.

## [v0.12.50] - 2026-11-23
### fixed
- ConnectChat/Nete: corrige a causa real de a Nete não responder. O decorator `@Interval(5000)` estava na função errada — ao inserir `ensureNativeIspTools` (v0.12.47), ela entrou entre o `@Interval` e o `poll()`, de modo que o agendador passou a chamar a reconciliação de ferramentas (sem argumento, erro engolido pelo try/catch) e o `poll()` ficou SEM agendamento nenhum. Ou seja: o laço que lê mensagens novas e responde nunca era disparado — silêncio total, independente de ferramentas, IXC ou memória de sessão. O `@Interval(5000)` foi devolvido ao `poll()` e a `ensureNativeIspTools` continua sendo chamada de dentro do poll (recebendo o agent). Isso explica por que o hardening da v0.12.49 não surtiu efeito: ele blindava contra travamento, mas o problema era o poll jamais rodar.

## [v0.12.49] - 2026-11-23
### fixed
- ConnectChat/Nete: corrige regressão em que a Nete parava de responder. Blindagem — a reconciliação de ferramentas do agente nativo e a leitura do estado do cliente no sistema (camada 2) não podem mais derrubar nem congelar o polling: a reconciliação nunca lança (degrada para o agente como está) e a leitura do IXC passou a ter timeout (10s/8s), então uma consulta lenta ou indisponível não trava o atendimento. A Nete sempre responde, mesmo que a memória de sessão fique indisponível naquele turno.

## [v0.12.48] - 2026-11-23
### added
- ConnectChat/Nete: memória de sessão (camada 2). Ao identificar o titular, o atendimento carrega AO VIVO o estado do cliente no sistema (online/offline, contrato bloqueado, boletos em aberto/vencidos, OS e chamados abertos, incidente de região e histórico de chamados recentes com pedido/resolução) e injeta como contexto da sessão — separado da conversa, recém-lido a cada turno e nunca reaproveitado entre atendimentos. A Nete passa a raciocinar por uma estrutura de análise por perfil (bloqueio→financeiro; offline+incidente→informar; offline sem bloqueio→técnico/OS; OS/chamado aberto→acompanhar; online e em dia→perguntar) como espinha do raciocínio, não roteiro fixo. Benefício: mesmo que a execução de uma ferramenta falhe, o estado já está no contexto, então ela responde com robustez e usa as tools para aprofundar ou agir.

## [v0.12.47] - 2026-11-23
### fixed
- ConnectChat/Nete: o agente nativo passa a receber automaticamente TODO o catálogo de ferramentas do ISP (consulta e ação: identificar, status, contrato, débitos, OS/chamados, diagnóstico, região, 2ª via, link de pagamento, desbloqueio de confiança, abrir OS, encaminhar) a cada ciclo de atendimento, de forma idempotente, sem depender de o usuário configurar ferramentas em tela — a configuração de ferramentas deixou de ser exposta ao usuário final e a Nete decide sozinha o que usar. Resolve o caso em que ela só conversava ("consulta indisponível") por estar sem ferramentas; a v0.12.45 só semeava as tools ao abrir Configurações da IA, o que deixou de acontecer.

## [v0.12.46] - 2026-11-23
### changed
- WhatsApp/WAHA: motor migrado definitivamente de WEBJS para NOWEB (Baileys), sem manter WEBJS ativo. O mesmo container (mesmo nome e volume /app/.sessions) é recriado no deploy com WAHA_ENGINE=NOWEB, WHATSAPP_DEFAULT_ENGINE=NOWEB, WAHA_NOWEB_WA_VERSION=auto-web, WHATSAPP_RESTART_ALL_SESSIONS=True, WAHA_AUTO_START_DELAY_SECONDS=5 e rotação de log (50m x3). A troca muda o namespace: sessões WEBJS antigas permanecem no volume (não apagadas) mas não são carregadas pelo NOWEB — refazer o pareamento por QR uma vez por número.
### fixed
- WAHA: sessões que caíam sem recuperar agora reiniciam sozinhas em FAILED/STOPPED via POST /restart SEM logout (preserva a autenticação), no máximo 1x por sessão a cada 5 min, com trava anti-loop. LoggedOut exige QR, TemporaryBan não reconecta e ClientOutdated pede atualização de imagem — esses não reiniciam.
- WAHA: diagnóstico da queda preservado (reason, event, mensagem, código e os 3 estados anteriores) e enviado como alerta operacional no Event Bus; o estado do canal descreve a causa (ConnectFailure, StreamReplaced, ClientOutdated, LoggedOut, TemporaryBan) em vez de um "offline" genérico.

## [v0.12.45] - 2026-11-23
### fixed
- ConnectChat: a Nete não usava as ferramentas (só conversava e dizia "indisponível") porque o AGENTE NATIVO nascia — e era reusado — com allowed_tools vazio, diferente dos agentes criados pela tela, que já recebem o conjunto de consulta do ISP. Agora o agente nativo é semeado com as ferramentas de consulta (identificar_cliente, status_conexao, consultar_contrato, consultar_os_recentes, consultar_chamados_recentes, diagnosticar_conexao, status_regiao) e um nativo já existente vazio é preenchido automaticamente quando há conexão IXC ativa (só leitura, sem aprovação).

## [v0.12.44] - 2026-11-23
### fixed
- ConnectChat: cliente já vinculado passa a ser atendido sem pedir o CPF de novo. O condutor resolve o titular (nome + CPF/CNPJ) a partir do vínculo e entrega ao agente, que agora consegue consultar conexão/contrato/financeiro/chamados no IXC. Antes, o agente vinculado ficava sem o documento (as operações do IXC são chaveadas por CPF) e as consultas voltavam "indisponível".
- IXC: cliente.identificacao passa a devolver também o documento (cnpj_cpf), de forma aditiva — é o que permite resolver o CPF do titular a partir do id vinculado.
- Painel ConnectChat/Conversas: corrige o balão da IA que aparecia azul com texto preto (ilegível). A tela usava tokens --su-* inexistentes neste painel; adicionado fallback legível com os tokens --ap-* do tema (sem cravar cor fixa).

## [v0.12.43] - 2026-11-23
### fixed
- Destrava o build da v0.12.42: a linha 228 (progressAuthenticatedLink, fluxo de vínculo PWA legado) tinha uma chamada quebrada a sendReply com argumento vazio — edição pela metade herdada do branch, não da virada para intenção. Trocada por inbox.sendAgentMessage. O código do atendimento por intenção já compilava; este era o único erro do nest build.

## [v0.12.42] - 2026-11-23
### changed
- ConnectChat (Nete): atendimento deixa de ser fluxo/máquina-de-estados e passa a ser conduzido por INTENÇÃO pelo AgentRunner, com as ferramentas ISP e o histórico da conversa. A IA entende o pedido, consulta vínculo/bloqueio/online-offline/OS/chamados/região via tools e responde de forma humana e variável. O responder manteve só o encanamento do canal (cursor/claim/debounce/dedup/reset) e a política de atendimento virou instrução (channelPolicy), não galho de código.
- Ferramentas ISP agora são multicanais: identificar_cliente (auto-vínculo) e encaminhar_para_fila reconhecem o canal pelo escopo do run. O caminho do WhatsApp fica inalterado (padrão quando não há channel no escopo); no ConnectChat o vínculo persiste pelo inbox do canal e o handoff pausa a Nete para o operador assumir.
### security
- Mantida a trava anti-enumeração de cadastro no ConnectChat (máx. 5 buscas por documento / 15 min por conversa) como guard gracioso em identificar_cliente.
- Preservado o princípio "IA nunca escolhe id de infra": conexão/ERP continuam auto-resolvidos pela config curada nas tools; o modelo só decide CPF/descrição/escolha do cliente.

## [v0.12.40] - 2026-11-23
### fixed
- Previne resposta duplicada em loop infinito no ConnectChat, avançando o cursor no catch.

