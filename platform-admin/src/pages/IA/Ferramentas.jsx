import React, { useState } from 'react';
import CatalogTab from './ferramentas/CatalogTab';
import McpTab from './ferramentas/McpTab';
import { PAGE_SEGMENTS } from './ferramentas/constants';

// IA/Ferramentas — migração pro DS (v0.9.87, 2026-07-24); desmembrada na
// v0.13.31 em `ferramentas/CatalogTab.jsx`, `ferramentas/McpTab.jsx`,
// `ferramentas/McpServerModal.jsx` + `ferramentas/constants.js`.
//
// - Casca migrada: PageHeader + Tabs + Card + DataTable + EmptyState + Badge.
// - ToolModal EXTRAÍDO como rota dedicada em FerramentaEditor.jsx: o form
//   tinha TextArea de Descrição + TextArea de JSON schema (escrita reflexiva)
//   — anti-pattern documentado no DS. Botões da CatalogTab navegam.
// - McpServerModal MANTIDO como Modal: form curto (nome, transporte,
//   endpoint, checkbox) sem escrita reflexiva.
//
// Abas viram SEGMENTS do ListScreen (padrão do AquaPark): a tela é `.su-screen`,
// então a preferência de largura do Personalizar passa a valer aqui.
export default function Ferramentas() {
  const [tab, setTab] = useState('catalog');
  const seg = { segments: PAGE_SEGMENTS, segment: tab, onSegment: setTab };
  return tab === 'catalog' ? <CatalogTab seg={seg} /> : <McpTab seg={seg} />;
}

// Re-export das abas pra manter pontos de entrada já consumidos por outras telas.
export { CatalogTab, McpTab };
