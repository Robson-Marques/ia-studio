// ─────────────────────────────────────────────────────────────────
// IMPLEMENTAÇÃO SHADCN-COMPATÍVEL SOB ALIAS LEGADO (@ui).
// Já consumia lucide-react (mesma base que o shadcn usa), então este arquivo
// sobrevive à migração intocado — só o cabeçalho foi adicionado.
// DÉBITO: mover pra src/components/ui/ junto do resto do kit.
// ─────────────────────────────────────────────────────────────────
import React from 'react';
import * as Lucide from 'lucide-react';
import { motion } from 'motion/react';

// Sistema de ícones do kit local (substitui o DSIcon do Studio UX).
// -----------------------------------------------------------------
// Fonte dos glifos: lucide-react (a mesma base que o animate-ui usa). A
// animação no hover/tap vem do `motion`. A API é compatível com o DSIcon
// antigo (`<DSIcon name="..." size="sm|md|lg" />`) de propósito: as telas e os
// componentes do kit chamam do mesmo jeito, sem reescrever call-site.
//
// Os nomes abaixo foram verificados contra o lucide instalado (todos existem) e
// cobrem o conjunto usado hoje no painel (menu, login, recibos do chat, botões,
// estados vazios). Nome desconhecido cai no fallback (Circle) em vez de quebrar.
const MAP = {
  activity: 'Activity', 'alert-circle': 'AlertCircle', 'alert-triangle': 'AlertTriangle',
  archive: 'Archive', 'arrow-left': 'ArrowLeft', 'arrow-right': 'ArrowRight', bell: 'Bell',
  book: 'BookOpen', bot: 'Bot', calendar: 'Calendar', camera: 'Camera', check: 'Check',
  'check-circle': 'CheckCircle', 'check-double': 'CheckCheck', 'chevron-down': 'ChevronDown',
  'chevron-left': 'ChevronLeft', 'chevron-right': 'ChevronRight', 'chevron-up': 'ChevronUp',
  clock: 'Clock', close: 'X', code: 'Code', copy: 'Copy', dashboard: 'LayoutDashboard',
  database: 'Database', download: 'Download', edit: 'Pencil', 'external-link': 'ExternalLink',
  file: 'File', 'file-text': 'FileText', 'git-branch': 'GitBranch', grid: 'LayoutGrid',
  history: 'History', home: 'Home', image: 'Image', key: 'Key', layers: 'Layers', list: 'List',
  lock: 'Lock', login: 'LogIn', logout: 'LogOut', mail: 'Mail', menu: 'Menu',
  message: 'MessageSquare', messages: 'MessagesSquare', mic: 'Mic', music: 'Music',
  network: 'Network', pause: 'Pause', phone: 'Phone', play: 'Play', plug: 'Plug', plus: 'Plus',
  power: 'Power', radio: 'Radio', refresh: 'RefreshCw', 'refresh-cw': 'RefreshCw',
  rotate: 'RotateCw', save: 'Save', search: 'Search', send: 'Send', settings: 'Settings',
  shield: 'Shield', sliders: 'SlidersHorizontal', spark: 'Sparkles', square: 'Square',
  terminal: 'Terminal', ticket: 'Ticket', trash: 'Trash2', upload: 'Upload', user: 'User',
  'user-plus': 'UserPlus', users: 'Users', workflow: 'Workflow', zap: 'Zap',
  sun: 'Sun', moon: 'Moon', inbox: 'Inbox', filter: 'Filter', eye: 'Eye',
  'eye-off': 'EyeOff', 'more-vertical': 'MoreVertical', 'more-horizontal': 'MoreHorizontal',
  x: 'X', trash2: 'Trash2', 'log-in': 'LogIn', 'log-out': 'LogOut', info: 'Info',
};

const SIZE = { xs: 14, sm: 16, md: 20, lg: 24, xl: 32 };

function resolvePx(size) {
  if (typeof size === 'number') return size;
  return SIZE[size] || SIZE.md;
}

// Ícone animado. `animate={false}` para contextos onde o movimento atrapalha
// (dentro de um botão que já anima, ou em listas muito densas).
export function DSIcon({ name, size = 'md', animate = true, strokeWidth = 1.9, style, className, ...rest }) {
  const Glyph = Lucide[MAP[name]] || Lucide.Circle;
  const px = resolvePx(size);
  const glyph = (
    <Glyph size={px} strokeWidth={strokeWidth} aria-hidden="true" style={style} className={className} {...rest} />
  );
  if (!animate) return glyph;
  return (
    <motion.span
      style={{ display: 'inline-flex', lineHeight: 0 }}
      whileHover={{ scale: 1.15 }}
      whileTap={{ scale: 0.92 }}
      transition={{ type: 'spring', stiffness: 420, damping: 18 }}
    >
      {glyph}
    </motion.span>
  );
}

// Alias explícito para quem quiser importar como `Icon`.
export const Icon = DSIcon;

export default DSIcon;
