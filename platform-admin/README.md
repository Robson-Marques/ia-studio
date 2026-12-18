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

## Relatório mensal de suporte ISP

`src/pages/ISP/AnaliseSuporte.jsx` abre o relatório mensal; `SupportAnalysisHistory.jsx`
lista as execuções salvas e oferece a seleção e o download de cada relatório.
O conteúdo analítico completo não é renderizado na página: `support-analysis.export.js`
produz o relatório Markdown pronto para apresentação e o JSON autossuficiente para
análise complementar. A página só lê as
rotas `/isp/support-analysis*` em `services/isp.js`; `/isp/analise-suporte` entra
no menu ISP, breadcrumb e `PermissionRoute`. Consultar usa
`isp.support-analysis.read`; iniciar uma varredura usa `isp.support-analysis.run`.
Uma execução com falha oferece **Continuar análise** para o mesmo relatório.
Antes de iniciar, a tela deixa escolher conexão, modelo e esforço de raciocínio
quando compatível. Essas escolhas ficam registradas no relatório; em caso de
falha, o botão principal continua o checkpoint salvo com a configuração usada.
Também é possível escolher **Usar outra conexão ou modelo** e confirmar uma
reanálise: a coleta IXC completa permanece salva, enquanto as respostas parciais
da IA são refeitas com as novas opções e a cota da conexão é usada novamente.
Se a coleta não terminou, a nova tentativa consulta o IXC novamente.
Uma tentativa antiga sem modelo/conexão registrada não pode continuar por um
orchestrator padrão; ela precisa de reanálise com opções explícitas.
As conexões de IA também guardam modelo e esforço padrão em
**Integrações → Conexões → Editar conexão**. A escolha por análise mensal fica
registrada naquele relatório e pode sobrescrever o padrão da conexão. O escopo
da varredura pode cobrir todos os assuntos ou um assunto específico de uma
conexão IXC; cada recorte vira uma versão separada do mesmo mês e é identificado
no relatório/exportação. A lista mantém uma linha por execução, com o assunto em
nome amigável e a conexão de IA apenas pelo nome cadastrado; IDs e chaves técnicas
continuam nos arquivos quando são necessários à reconciliação. Textos explicativos
dos campos ficam em dicas ao passar o mouse, para manter a tela compacta.
Execuções em andamento exibem percentual aproximado por etapa e lotes concluídos;
análises concluídas ou falhas podem ser excluídas individualmente com confirmação,
enquanto as ativas são protegidas. Excluir exige `isp.support-analysis.manage` e
apaga permanentemente a coleta e o resultado daquela execução.
Os detalhes do contrato de dados, status e limites vivem em
[`platform-api/src/modules/isp/README.md`](../platform-api/src/modules/isp/README.md).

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
