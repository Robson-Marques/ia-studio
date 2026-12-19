# platform-admin — painel da instância dedicada

Frontend React do IA Studio instalado para um único cliente. Ele administra as
operações, usuários, perfis, integrações, automações, IA e comunicação desta
instância; não possui seletor de organização/workspace/ambiente nem telas de
planos, licenças ou consumo SaaS.

## Stack

- React 19 + Vite 5;
- Studio UX (`@studio-ux-ds/{tokens,components,icons,react}`);
- Tailwind 3, React Router e Axios.

## Executar

```bash
npm install
npm run dev
npm run build
```

O backend usa `/api/v1`; `VITE_API_URL` pode definir a origem em produção.

## Administração local

`Configurações → Administração da instalação` usa a permissão
`system.maintain` e oferece versão instalada, versões disponíveis, atualização
com log ao vivo, falha/lock/recuperação, histórico, backup e restauração. Essas
ações atingem somente a instância local.

## Convenções

- Rotas protegidas usam `PermissionRoute` e permissões reais, sem bypass de
  administrador global.
- Erros são informados por toast; ações destrutivas usam `ConfirmDialog`.
- Componentes visuais vêm do Studio UX e valores visuais usam tokens.
- Uma rota nova deve entrar no menu, breadcrumb e autorização correspondente.

## Conversas — menu unificado (dez/2026)

`src/pages/Conversas/Hub.jsx` concentra WhatsApp + ConnectChat em um só menu
**Conversas** (fora dos grupos de cada canal, no topo do `Layout.jsx`;
`FULL_BLEED_PATHS` inclui `/conversas`). Mostra uma lista interleaved dos dois
canais com selo de canal, filtros no topo em largura total (Todas / Minhas /
Aguardando / IA) com badges de contagem, e busca por nome ou telefone. Ao
selecionar, o detalhe do canal é renderizado em modo embutido: `<WhatsappConversas
embedded selectedChatId>` e `<ConnectchatConversas embedded selectedConversationId>`.
As telas standalone de cada canal continuam intactas e acessíveis.

Equipes e Filas é menu geral (fora do WhatsApp), implementado em
`src/pages/Conversas/atendimento/` e alimentado por `src/services/attendance.js`.
O modal compartilhado de transferência (`src/pages/Conversas/TransferModal.jsx`)
recebe do canal a ação específica; equipes, filas e operadores vêm do serviço
neutro. Templates e Números continuam no WhatsApp. A configuração do ConnectChat (actor, URL, key) fica em
Integrações → Conexões → ConnectChat.

## Liquid Glass

Tema visual aplicado em `src/theme/liquid-glass.css` + classes `ap-glass`,
`ap-glass-soft`, `ap-glass-accent`, `ap-glass-field` em `src/index.css`. Fundo
(`src/assets/liquid-bg.jpg`) aplicado à `.su-appshell` com véu leve. Spinner
usa `--su-loading` (lime). Active sidebar item com `boxShadow: inset 3px 0 0
var(--su-action)`. **Performance:** `backdrop-filter: blur()` só nas superfícies
onde o efeito compensa (balões, modal panel foi retirado na v0.13.7 porque a
soma das camadas estava pesada). Sidebar/topbar são opacos (não precisam de
blur — não deixam passar nada por trás). Modal e Drawer SEM framer-motion: a
animação spring de abertura foi removida na v0.13.7 (entrada instantânea).

## Coleta mensal de suporte ISP

src/pages/ISP/AnaliseSuporte.jsx inicia e acompanha a coleta e a análise;
SupportAnalysisHistory.jsx lista, seleciona, continua e exclui execuções salvas.
A barra preserva os controles de mês, janela histórica de 30/60/90 dias, escopo,
conexão de IA, modelo e esforço. Cada execução oferece JSON v3 com a coleta original e,
se a etapa de IA foi concluída, um Markdown separado. A resposta de IA nunca
altera o JSON. A análise consome a cota da conexão escolhida.

A lista se ajusta à largura da tela. Execuções ativas mostram uma barra e um
percentual aproximado por etapas concluídas, sem estimar tempo restante. Falhas
podem ser continuadas: o backend retoma a partir do último assunto salvo e dos
lotes de IA já concluídos. A
lixeira exclui permanentemente execuções concluídas ou com falha após confirmação;
itens ativos são protegidos. Consultar requer isp.support-analysis.read; iniciar
ou continuar requer isp.support-analysis.run; excluir requer
isp.support-analysis.manage. O contrato completo e o dicionário de campos estão
em docs/capabilities/ixc-monthly-support-report.md e
docs/capabilities/ixc-monthly-support-report-data-dictionary.md.
## Exibição de contato (sem fallback)

`src/lib/contact-format.js` define `formatPhone` (BR ou E.164 10-13 dígitos;
`null` fora disso), `formatPhoneOrId` (`formatPhone(phone) || ''`) e
`contactInitials`. ChatList, ChatWindow e Hub seguem o padrão: `contact_name ||
formatPhone(phone) || 'não identificado'` — nome em cima, telefone embaixo,
como o próprio WhatsApp mostra. Nunca "ID xxx" nem "+id" cru.

O player de áudio compartilhado fica em
`src/pages/Conversas/components/AudioPlayer.jsx`; a apresentação específica do
canal fica com cada página de conversa. As fronteiras e os responsáveis ficam
em [`src/pages/Conversas/README.md`](src/pages/Conversas/README.md).

## Visão de IA por conversa

`src/pages/Conversas/AiViewModal.jsx` é reusado nos cabeçalhos dos dois canais
(botão com ícone `bot` em ChatWindow do WhatsApp e no header do ConnectChat).
Lê `/ai/conversations/{connectchat|whatsapp}/:id` e renderiza um modal
read-only com resumo + status + hipóteses (possível/provável/confirmada/
descartada) + ações tomadas + evidência coletada do `AiTechnicalCase`. Vazio
quando a Nete ainda não interagiu na conversa — não é erro, é estado válido.
