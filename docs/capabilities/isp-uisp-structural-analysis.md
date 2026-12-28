# Análise estrutural ISP com UISP

## Configuração

Em **Integrações → Conexões → Nova conexão**, selecione **UISP (Rede de rádio)**.
Informe a origem HTTPS do servidor e cole o token da API UISP no campo secreto.
Use um token somente leitura. O teste consulta `/nms/api/v2.1/sites` e o segredo
é armazenado pelo Secrets Manager. A configuração também pode ser aberta pelo
botão **Configurar API UISP** na análise estrutural, com permissão de escrita
de conexões.

## Operação

Em **ISP → Análise estrutural**, selecione a conexão ativa e consulte a estrutura.
O sistema lê `sites` e `devices`, agrupa os equipamentos pelo site e apresenta
estados online, offline, inativo e desconhecido. Equipamentos sem associação
aparecem separadamente. Tags são exibidas e filtráveis quando fornecidas nos
registros retornados. Sua disponibilidade depende da versão e da resposta do
UISP. Estados desconhecidos não são contados como offline.

Conexões UISP ativas são monitoradas a cada minuto pelo worker ou pelo processo
inline. Cada rádio identificado como wireless, airMax, airFiber, airCube, Wave,
UISP LTE ou solarBeam pode abrir um incidente ao ser observado desconectado.
Uma nova coleta offline mantém o mesmo incidente. Quando o UISP informa `active`,
o incidente é resolvido e a data de recuperação é registrada. Uma queda posterior
abre um novo incidente. Falhas de consulta, equipamentos ausentes, estados
inativos e desconhecidos preservam o incidente aberto.

A tela mostra incidentes abertos e resolvidos, datas e a última coleta. O botão
**Sincronizar agora** permite testar com permissão de escrita de incidentes.
O histórico é independente de IXC, clientes e notificações. A tela atual exibe
até 50 registros por página. A API real requer token e deve ser validada na
instalação do provedor.
