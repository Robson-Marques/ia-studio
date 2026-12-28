# Áudio no ConnectChat

## Fluxo

O compositor mostra o microfone quando o campo de texto está vazio. Ao
gravar, o operador pode pausar, continuar, concluir, ouvir e enviar o áudio.
O envio usa o endpoint de anexos do ConnectChat com a categoria `AUDIO`.
O mesmo identificador é mantido nas tentativas de envio da prévia.

O navegador precisa permitir acesso ao microfone em HTTPS ou localhost.
O compositor aceita WebM, Ogg ou MP4 conforme o suporte do navegador.
Trocar de conversa ou sair da tela libera o microfone e descarta a gravação.

## Validação

O teste de seleção de formato e o build do painel passaram localmente.
A gravação e reprodução em dispositivos reais dependem da permissão do
navegador e ainda precisam de validação na instalação.
