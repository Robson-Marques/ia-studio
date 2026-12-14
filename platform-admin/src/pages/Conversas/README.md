# Conversas — fronteira do painel

`Conversas/` reúne a lista unificada e as peças que têm contrato comum entre
WhatsApp e ConnectChat. Não é dono do transporte de nenhum canal: envio,
mensagens, templates, números, conexão e sessão continuam nos serviços e nas
páginas específicas de cada canal.

| Caminho | Responsabilidade |
|---|---|
| `Hub.jsx` | Compõe a lista dos canais e abre a página correspondente em modo embutido. |
| `TransferModal.jsx` | Consulta destinos pelo serviço neutro de atendimento e coleta o motivo; recebe a ação de transferência do canal. |
| `atendimento/` | Cadastro comum de equipes/filas, mantendo os endereços de rota já publicados. |
| `components/AudioPlayer.jsx` | Player visual compartilhado, sem acesso a serviços de canal. |
| `../../../services/attendance.js` | API de equipes, filas e operadores em `/comm/attendance/*`. |
| `../../../lib/contact-format.js` | Formatação de telefone, nome e iniciais usada pelas duas conversas. |

Cada tela fornece a operação correspondente: WhatsApp chama `transferChat` e
ConnectChat chama `transferConnectchat`. Uma mudança no backend de um canal não
deve ser escondida no modal compartilhado. Leia também o contrato do módulo em
[`platform-api/src/modules/comm/README.md`](../../../../platform-api/src/modules/comm/README.md)
e o estado do atendimento no
[`RMME`](../../../../docs/architecture/index.md).

## Apresentação específica do ConnectChat

`../ConnectChat/Conversas.jsx` mantém polling, seleção da conversa, envio e
ações de atendimento do canal. `../ConnectChat/MessageAttachment.jsx` busca e
apresenta mídia sob demanda; `../ConnectChat/conversation.helpers.js` contém merge/ordenação,
recibos e rótulos puros. O anexo continua na pasta do canal porque depende do
endpoint e dos tipos de mídia do ConnectChat; somente o `AudioPlayer` é comum e
fica em `Conversas/components/`.
