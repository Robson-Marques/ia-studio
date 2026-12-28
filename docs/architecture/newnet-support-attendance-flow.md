# Atendimento da Nete no ConnectChat

O backend coordena a conversa, o cursor, as consultas IXC e o envio pelo inbox.
O agente conduz o atendimento com o histórico e os dados disponíveis.

## Identificação e continuidade

- Um CPF/CNPJ informado é consultado no IXC com limite de tentativas. O
  resultado precisa corresponder a um único cadastro.
- A Nete reutiliza a associação existente no inbox e confere se o documento
  corresponde à referência IXC vinculada. Sem vínculo, o operador pode usar
  Identificar cliente no ConnectChat.
- O pedido do cadastro vinculado continua no mesmo turno, sem pergunta de
  confirmação textual ou pedido de validação na PWA.
- Um pedido de boleto usa a consulta de títulos do cadastro vinculado. Falhas de
  consulta são informadas sem inventar títulos ou links.
- Pausas humanas reais são preservadas. A pausa criada pelo antigo fluxo de
  confirmação é liberada quando o mesmo contato envia nova mensagem.

## Limite de segurança

CPF/CNPJ localiza um cadastro e não comprova titularidade. A associação automática
por documento foi removida do ConnectChat. A operação deve verificar a identidade
antes de associar o cadastro no painel e disponibilizar dados da conta.

## Atendimento

- O agente usa os dados retornados pelas ferramentas para diagnosticar o serviço.
- Falhas de consulta não comprovam ausência de OS, contrato ou títulos.
- Ações de escrita continuam sujeitas às permissões e controles das ferramentas.
- A entrega de botões depende do suporte do canal e da conexão configurada.
