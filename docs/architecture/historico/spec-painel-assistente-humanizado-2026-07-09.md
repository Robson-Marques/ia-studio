# Spec — Humanizar o painel do assistente (porta do Aquapark)

> **Plano histórico de 2026-07-09, supersedido como checklist ativo.** A revisão
> de 2026-12-14 constatou que o painel atual expõe apenas a configuração do
> assistente nativo; não há UI de autoria para `roteiro` nem
> `action_permissions`. O backlog remanescente está em DT-009. Use o RMME e os
> contratos de módulo para o estado implementado.

> Origem: 09/07/2026. Robson achou o painel de IA confuso; referência são os
> prints do Aquapark em `aquapark-api/public/help-media/ia-studio-*`.
> Prioridade escolhida: **painel intuitivo primeiro** (a IA responder no
> WhatsApp é outra frente — o "fio" que ainda não existe).

## Princípio (não clonar — extrair a lógica)

Não copiar o Aquapark pixel a pixel. Extrair **por que** ele é intuitivo: o
painel fala a língua do dono do provedor, não a do programador. A pessoa
descreve o atendente que quer ("Quem é", "O que faz", "O que pode fazer") e o
o sistema traduz para `persona`, `system_prompt` e `allowed_tools` por baixo. Onde
o IA Studio já for melhor (arquitetura declarativa e instalação dedicada), mantém-se — a
humanização é da superfície, não da fundação.

## Dois caminhos até o agente (distintos, o mesmo agente)

1. **Turnkey** — toggle "IA responde no WhatsApp" (Ajustes gerais). Um listener
   pega o inbound, agrupa mensagens, decide se aquele contato é atendido pela IA,
   chama o agente e responde. Para quem quer ligar e usar.
2. **Automação** — fluxo no canvas: gatilho `whatsapp.inbound.message` → nó
   Agente → enviar WhatsApp. Para quem quer filtrar/ramificar/orquestrar.

O turnkey é açúcar sobre o que o fluxo faz à mão. O IA Studio já tem o nó Agente
(e a Frente A fez ele carregar o `scope`); falta o listener (caminho 1) e o
gatilho de inbound alimentar o `scope_keys` (fecha o caminho 2). **Essa é a outra
frente** — não esta.

## O que o Aquapark faz (observado nos prints)

**Menu IA Studio:** Assistentes / Conhecimento / Pendências / Painel / Ajustes
gerais / Automações. (Hoje o IA Studio: Agentes / Bases de Conhecimento /
Memória / Ferramentas / Aprovações / Custos — vocabulário técnico.)

**Novo assistente:** escolha de modelo — Atendimento / Vendedor / Concierge /
Do zero (templates que pré-preenchem persona + roteiro + ferramentas).

**Editor em abas humanas:**
- **Visão geral** — checklist "pronto para publicar?" (tem nome / tem objetivo /
  sabe responder (opcional) / tem habilidades) + dica do próximo passo.
- **Quem é** — persona: nome que a IA usa, tom, emojis, tamanho das respostas,
  Sempre / Nunca (uma regra por linha). ⇢ já existe no backend (`persona`).
- **O que faz** — Objetivo + **Passos (na ordem)** + **Situações (Quando… faça…)**.
  Não se escreve prompt cru; o sistema compila. ⇢ hoje é textarea `system_prompt`.
- **O que sabe** — bases de conhecimento. ⇢ existe.
- **O que pode fazer** — ferramentas como checkboxes com rótulo amigável, marca
  "grava dados" nas de ação; e "Ações autorizadas" (permissões) embaixo, com a
  trava anti-escalada "você só concede o que você mesmo tem". ⇢ `allowed_tools`
  + `action_permissions` (este último hoje sem UI).
- **Follow-up** — por assistente (herda o geral). ⇢ não existe ainda.
- **Quem atende** — roteamento; depende de um interruptor GERAL em Ajustes gerais.
- **Testar** — execução embutida. ⇢ já existe.
- **Ajustes avançados** — modelo, temperatura, conexão, passos, memória, limites.

## Mapa: campo Aquapark → backend IA Studio (já existe)

| Aba | Campo | Coluna `AiAgent` |
|---|---|---|
| Quem é | persona completa | `persona` Json ✅ |
| O que faz | objetivo | `goal` ✅ |
| O que faz | passos + situações | **novo** `roteiro Json?` (compila p/ `system_prompt`) |
| O que sabe | bases | `knowledge_base_ids` ✅ |
| O que pode fazer | ferramentas | `allowed_tools` ✅ |
| O que pode fazer | ações | `action_permissions` ✅ (falta UI) |
| Ajustes avançados | modelo/temp/conexão | `model`/`temperature`/`connection_id` ✅ |

**Quase tudo já existe.** O trabalho é de CASCA, não de fundação — exatamente o
tipo de mudança de baixo risco que não deveria gerar refatoração.

## Fatiamento (1 fatia por checkpoint)

**Fatia 1 — Reorganização das abas (SEM tocar no save).** Renomear/reagrupar as
9 abas técnicas nas 8 humanas; adicionar "Visão geral" (checklist derivado do
form, sem estado novo); "O que pode fazer" mostra nome amigável + "grava dados"
(= `requires_approval`). Guardrails+Custos+Memória+conexão/modelo viram "Ajustes
avançados". Nenhuma mudança de schema, nenhuma mudança no corpo do save. Risco
mínimo. **← começa aqui.**

**Fatia 2 — "O que faz" estruturado (o roteiro).** O usuário nunca escreve
prompt; monta um roteiro em caixinhas, como instruiria um funcionário novo.

Shape `AiAgent.roteiro Json?`:
```jsonc
{
  "objetivo": "Identificar o cliente e resolver dúvidas de conexão e financeiro.",
  "passos": [
    { "titulo": "Identificar o cliente", "descricao": "Peça o CPF e confirme o nome antes de tratar de dados." },
    { "titulo": "Entender o problema", "descricao": "Pergunte o que está acontecendo; consulte a conexão e o contrato." }
  ],
  "situacoes": [
    { "quando": "o acesso estiver bloqueado por falta de pagamento", "faca": "Ofereça a 2ª via do boleto; não abra ordem de serviço." },
    { "quando": "o cliente pedir algo que você não pode fazer", "faca": "Explique que vai encaminhar para um atendente." }
  ]
}
```

- **Passos** = sequência (reordenáveis ↑↓, título + descrição). **Situações** =
  condicionais (Quando → Faça), sem ordem.
- Compilador puro `agent-roteiro.ts` (espelha `agent-persona.ts`) → injeta no
  system prompt como `## Objetivo / ## Passos (nesta ordem) / ## Situações`.
  Fonte da verdade é a estrutura; o texto é derivado.
- `goal` (já existe) passa a ser o `objetivo` do roteiro (mesma ideia — migrar
  o valor, não duplicar campo).
- O **prompt cru** sai da vista: vira "Instruções adicionais (avançado)" em
  Ajustes avançados, para o caso raro. O compilado (persona + roteiro) é o que
  vale por padrão.
- `db push` nullable (não destrutivo). Frente própria + checkpoint.

**Fatia 3 — "O que pode fazer": Ações autorizadas.** UI de `action_permissions`
a partir de um catálogo (endpoint das permissões que o próprio ator possui —
respeita a anti-escalada). Checkpoint.

**Fatia 4 — Templates no "Novo assistente"** (Atendimento/Vendedor/Concierge/Do
zero) — pré-preenchem persona+roteiro+tools. Barato depois da Fatia 2.

**Fatia 5 — Menu** renomeado para o vocabulário humano (Assistentes/Conhecimento/
…), com redirecionamentos dos caminhos antigos. Toca navegação → sprint própria.

Follow-up e "Quem atende" dependem do subsistema de atendimento (a outra frente)
— ficam para depois dela.

## Frente futura — pente-fino de UX no sistema inteiro

Pedido do Robson (09/07/2026): a regra de linguagem-do-usuário vale para **todo**
o sistema, não só o IA Studio. Depois das fatias do assistente, varredura tela a
tela (admin + console) contra a regra máxima de UX:
- caçar jargão de superfície (chaves, `snake_case`, IDs, "endpoint", "payload",
  "token", nomes de coluna) fora de "Ajustes avançados";
- toast em vez de banner/`alert`; empty states com ação; loading states;
- consistência de rótulos (o mesmo conceito com o mesmo nome em todas as telas);
- mobile + dark. Frente própria, tela a tela, com checkpoint — não sweep cego.

## Não-metas desta frente
- Fazer a IA responder no WhatsApp (frente separada; é o listener de inbound).
- Mexer no backend de execução do agente (a Frente A já cobriu o escopo).
