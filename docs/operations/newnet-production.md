# Newnet — instalação e validação na produção

Este roteiro usa a instalação Newnet já existente. Não cria ambiente de piloto, lista de identidades, novo banco, GitHub Actions ou implantação automática.

## Comportamento normal

- A Nete atende **todas as conversas OPEN** no ConnectChat, sem restrição por identidade. Não existe `CONNECTCHAT_AI_PILOT_IDENTITIES`.
- A configuração do agente nativo continua sendo a fonte do `auto_reply`: agente precisa estar ativo.
- `CONNECTCHAT_AI_AUTOREPLY` é somente um **kill switch** de emergência: `off` desliga a Nete; valor ausente ou diferente de `off` mantém o comportamento normal.
- A Nete associa o cadastro localizado pelo CPF/CNPJ usando o inbox do
  ConnectChat e continua a solicitação. Não há configuração de LinkRequest
  ou confirmação textual nesse fluxo.

## Publicação pelo procedimento atual do servidor

1. Manter backup/versão anterior para rollback e atualizar o IA Studio pelo processo de deploy que já é usado.
2. Conferir que a API, ConnectChat e IXC estão disponíveis e o agente nativo está ativo, com `auto_reply` habilitado.
3. Com `CONNECTCHAT_AI_AUTOREPLY` ausente ou diferente de `off`, a Nete atende normalmente todas as conversas abertas, sem allowlist.
4. Verificar no servidor a localização do cadastro, sua associação à conversa,
   a segunda via dos títulos e a continuidade sem confirmação adicional.
5. Verificar suporte, incidente aberto, escolha de contrato e ausência de OS duplicada com cadastros de teste.
6. Se precisar interromper rapidamente a Nete, definir `CONNECTCHAT_AI_AUTOREPLY=off` e recarregar/reiniciar a configuração da API; isso não derruba ConnectChat ou IXC.

## Limites reais desta entrega

- Títulos financeiros são somente leitura e só aparecem mediante pedido de segunda via/boletos, depois de vínculo `CUSTOMER/ACTIVE`.
- As ferramentas executáveis continuam desabilitadas no canal ConnectChat (`allowedToolsOverride: []`): nenhuma OS, desbloqueio ou cobrança é feita pela IA.
- A associação usa o cadastro único retornado pelo IXC e a identidade da
  conversa. A consulta financeira confere a referência vinculada.
- Não adicionar CI ou testes automáticos GitHub para este fluxo. O workflow temporário foi removido.

## Rollback

Definir `CONNECTCHAT_AI_AUTOREPLY=off` e, se necessário, restaurar o pacote/tag anterior pelo procedimento normal, preservando banco de dados e histórico.
