import React, { useState } from 'react';
import { PageHeader, Screen, Tabs } from '@/components/ds';
import Atualizacao from './administracao-instalacao/Atualizacao';
import Backups from './administracao-instalacao/Backups';

// Administração da instalação — uma rota, duas abas. Desmembrada na v0.13.30
// em uma pasta `administracao-instalacao/` (Atualizacao + Backups + peças
// compartilhadas + helpers) pra não acumular 296 linhas com 7 componentes
// inline no mesmo arquivo (violava a regra de coesão do Aquapark).

const PAGE_TABS = [
  { id: 'update', label: 'Atualização', icon: 'download' },
  { id: 'backup', label: 'Backup e restauração', icon: 'database' },
];

export default function AdministracaoInstalacao() {
  const [tab, setTab] = useState('update');
  return (
    <Screen as="div" className="space-y-6">
      <PageHeader
        title="Administração da instalação"
        subtitle="Atualize esta instância e administre os backups operacionais. Essas ações afetam somente este IA Studio."
      />
      <Tabs items={PAGE_TABS} value={tab} onChange={setTab} />
      {tab === 'update' ? <Atualizacao /> : <Backups />}
    </Screen>
  );
}
