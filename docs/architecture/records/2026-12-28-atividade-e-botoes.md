# Atividade, identificação e botões no ConnectChat e WhatsApp

## Resultado

O ConnectChat fornece atividade e sequência da última entrada. A caixa ordena
por mensagem ou alteração de atendimento e guarda a leitura por operador. O
histórico indica a primeira mensagem ainda não lida.

O ConnectChat recebe ações de URL estruturadas na mensagem empresarial,
persistidas em `Message.actions` e exibidas no painel e na PWA. A migração
do ConnectChat deve ser aplicada antes de iniciar a nova API.

Após receber CPF/CNPJ, a Nete consulta o cadastro e informa o nome encontrado,
pedindo confirmação do titular. A confirmação textual não substitui o vínculo
autenticado. O atendimento continua após a validação do vínculo ou é encaminhado
para atendimento humano quando a vinculação não está disponível.

## Contrato de envio

O orquestrador converte links rotulados em ações individuais. O WAHA recebe
`sendButtons` com URL e a Central recebe uma solicitação `cta_url`. Recusas de
formato não são convertidas silenciosamente em texto. A Central e a versão do
motor WAHA precisam oferecer suporte ao formato. O WAHA documenta o endpoint
de botões como obsoleto.

## Validação e limites

Testes locais verificam os payloads e a separação de ações. Builds da API,
painel e PWA concluídos. A entrega no aparelho do cliente requer validação
com a instalação e as conexões reais.
