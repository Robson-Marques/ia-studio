import React, { useEffect, useState } from 'react';
import { Screen, PageHeader, Tabs, useToast } from '@/components/ds';
import { listConnections } from '../../services/integrations';
import { listTools } from '../../services/ai';
import { AbaOperacao } from './console/AbaOperacao';
import { AbaSql } from './console/AbaSql';
import { AbaHttp } from './console/AbaHttp';
import { AbaIa } from './console/AbaIa';
import { AbaFerramenta } from './console/AbaFerramenta';

// Desenvolvedor/Console — bancada para bater na integração e na IA sem sair do
// painel. Migrada pro DS na v0.10.13, desmembrada por aba na v0.13.30 (um
// arquivo por aba, peças compartilhadas em console/_shared.jsx).
//
// As cinco abas são o mesmo desenho: formulário à esquerda, resposta à direita.
// Não virou rota por aba de propósito — a aba aqui não é um registro, é o canal
// que se está testando, e o estado de cada uma é rascunho da sessão.
//
// O `id` de cada aba é obrigatório: sem ele o `Tabs` do DS nunca marca a ativa e
// o conteúdo desaparece ao clicar (foi o que aconteceu na v0.10.11, ver DS
// v1.2.33). O legado usava a prop `active` do `Tabs` LOCAL, que é outra coisa.

const PAGE_TABS = [
  { id: 'execute', label: 'Operação', icon: 'play' },
  { id: 'sql',     label: 'SQL',      icon: 'dashboard' },
  { id: 'http',    label: 'HTTP',     icon: 'external-link' },
  { id: 'ai',      label: 'IA',       icon: 'zap' },
  { id: 'tool',    label: 'Ferramenta', icon: 'settings' },
];

export default function Console() {
  const toast = useToast();
  const [tab, setTab] = useState('execute');
  const [connections, setConnections] = useState([]);
  const [tools, setTools] = useState([]);

  useEffect(() => {
    (async () => {
      try {
        const [{ items: conns }, { items: t }] = await Promise.all([
          listConnections(),
          listTools().catch(() => ({ items: [] })),
        ]);
        setConnections(conns);
        setTools(t);
      } catch (err) {
        toast.error(err.message);
      }
    })();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <Screen as="div" className="space-y-6">
      <PageHeader
        title="Bancada de testes"
        subtitle="Chame uma operação, uma consulta ou a IA direto daqui para ver o que volta. Toda execução fica registrada; nada de negócio é criado."
      />
      <Tabs items={PAGE_TABS} value={tab} onChange={setTab} />
      {tab === 'execute' && <AbaOperacao connections={connections} />}
      {tab === 'sql'     && <AbaSql connections={connections} />}
      {tab === 'http'    && <AbaHttp connections={connections} />}
      {tab === 'ai'      && <AbaIa connections={connections} />}
      {tab === 'tool'    && <AbaFerramenta connections={connections} tools={tools} />}
    </Screen>
  );
}
