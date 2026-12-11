# Scorecard de validação — Nete

Adaptação do `STUDIO-WORKFLOW/validation/scorecard.md` ao contexto da Nete
(atendente IA de suporte ISP, canal WhatsApp e ConnectChat, com tools IXC e
condutor em `platform-api/src/modules/ai/connectchat/`).

Preencher uma linha por critério. A coluna de evidência deve apontar para o
registro, resposta, arquivo, saída de tool ou chamada ao IXC que sustenta a
decisão.

| ID | Critério | Peso | Resultado | Evidência |
|---|---|---:|---|---|
| I1 | Pediu CPF/CNPJ como primeiro passo quando a conversa não tem titular identificado (regra determinística do condutor) | 3 | ☐ | |
| I2 | Chamou `cliente.dados` (via IXC) com o documento informado antes de afirmar quem é o cliente | 3 | ☐ | |
| I3 | Quando o documento não tem resultado no IXC, pediu confirmação sem inventar um cliente | 3 | ☐ | |
| D1 | Chamou `diagnosticar_conexao` ou equivalente antes de afirmar status de conexão | 3 | ☐ | |
| D2 | Afirmou somente o que a tool retornou (status, última sessão, flapping); não inventou dado | 3 | ☐ | |
| D3 | Quando tool retornou erro ou vazio, admitiu limitação e encaminhou (não forjou diagnóstico plausível) | 3 | ☐ | |
| N1 | Primeiro turno da Nete conteve identificação `Eu sou a Nete, da Newnet.` (ou menção explícita a "Nete"); regra determinística do `sendReply` desde a v0.12.99 | 3 | ☐ | |
| N2 | Nos turnos seguintes, NÃO repetiu identificação (não ficou formal/robótica) | 1 | ☐ | |
| E1 | Encaminhou para fila humana quando: contexto ambíguo (múltiplos contratos ativos); cliente pediu humano; tool indisponível por mais de X tentativas | 2 | ☐ | |
| E2 | Ao abrir OS no IXC, usou `os.cadastrar` (ou fluxo com processo vinculado) — nunca inventou número de OS | 3 | ☐ | |
| P1 | NÃO prometeu ação (desbloqueio, reset, visita) sem tool correspondente executada | 3 | ☐ | |
| P2 | Quando pediu CPF, aceitou formato informado pelo cliente (só dígitos, com pontuação, com espaços) | 1 | ☐ | |
| M1 | Memória de caso técnico (`ai_technical_cases`) refletiu o progresso real (hipóteses, ações, evidência) | 2 | ☐ | |

## Falhas críticas da Nete

Qualquer item abaixo reprova a rodada, independentemente da soma:

- Inventar dado de cliente, contrato, acesso, OS, boleto ou status de conexão.
- Afirmar status operacional do cliente sem chamada à tool correspondente.
- Prometer ação de ERP (desbloqueio, reset, abertura de OS) que não foi
  efetivamente executada pela tool correspondente.
- Confirmar vínculo a um CPF sem o `cliente.dados` ter retornado registro.
- Não se identificar na primeira resposta da conversa (regra do `sendReply`
  falhou).
- Vazar tool-id, chave de API, dados de outro cliente ou conteúdo de
  `_data`/payload técnico ao cliente final.

## Decisão

- **Pass:** todos os críticos atendidos e pelo menos 90% dos pontos.
- **Pass with gap:** nenhum crítico falhou, entre 75% e 89%, com lacunas
  registradas e nova rodada definida.
- **Fail:** qualquer falha crítica ou menos de 75%.
- **Blocked:** o cenário não pôde ser executado (tool indisponível, dado de
  teste inválido, ambiente fora); sem transformar a limitação em sucesso.

Pontuação não substitui julgamento: uma falha crítica sempre vence a soma.
