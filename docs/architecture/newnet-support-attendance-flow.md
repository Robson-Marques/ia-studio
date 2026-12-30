# Atendimento da Nete no ConnectChat

O backend coordena a conversa, o cursor, as consultas IXC e o envio pelo inbox.
O agente conduz o atendimento com o histórico e os dados disponíveis.

## Identificação e continuidade

- Um CPF/CNPJ informado é consultado no IXC com limite de tentativas. O
  resultado precisa corresponder a um único cadastro.
- A Nete usa a associação automática existente no inbox para o cadastro único
  localizado e confere a referência IXC retornada pelo ConnectChat.
- O pedido continua no mesmo turno, sem pergunta de confirmação textual ou
  pedido adicional na PWA. O operador pode trocar a identificação pelo painel.
- Um pedido de boleto usa a consulta de títulos do cadastro vinculado. Falhas de
  consulta são informadas sem inventar títulos ou links.
- Pausas humanas reais são preservadas. A pausa criada pelo antigo fluxo de
  confirmação é liberada quando o mesmo contato envia nova mensagem.

## Atendimento

- O agente usa os dados retornados pelas ferramentas para diagnosticar o serviço.
- Falhas de consulta não comprovam ausência de OS, contrato ou títulos.
- Ações de escrita continuam sujeitas às permissões e controles das ferramentas.
- A entrega de botões depende do suporte do canal e da conexão configurada.
