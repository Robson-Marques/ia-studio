// ─────────────────────────────────────────────────────────────────
// IMPLEMENTAÇÃO animate-ui SOB ALIAS LEGADO (@ui).
// -----------------------------------------------------------------
// Fonte dos glifos agora: animate-ui/icons/lucide — cada nome mapeia pra
// um componente animado (hover/tap acionam a animação via Motion). Nomes
// que o animate-ui/icons não tem (ex.: alert-circle, home, shield, filter,
// plug, etc.) caem de volta no lucide-react puro (ícone estático). Essa
// mistura mantém a API `<DSIcon name="X" size="sm" animate={true|false} />`
// 100% compatível com os ~80 call-sites do painel, sem nenhum deles mudar.
//
// DÉBITO: mover src/ui/ pra src/components/ui/ (débito já aberto desde v0.13.17).
// ─────────────────────────────────────────────────────────────────
import React from 'react';
import * as Lucide from 'lucide-react';

// Ícones animados do animate-ui (um por arquivo, 61 no total). O import é
// estático pra o Vite fazer code-splitting corretamente — lazy aqui causaria
// Suspense fallback em TODO ícone da tela.
import { Activity } from '@/components/animate-ui/icons/activity';
import { Archive } from '@/components/animate-ui/icons/archive';
import { ArrowLeft } from '@/components/animate-ui/icons/arrow-left';
import { ArrowRight } from '@/components/animate-ui/icons/arrow-right';
import { Bell } from '@/components/animate-ui/icons/bell';
import { BookOpen } from '@/components/animate-ui/icons/book-open';
import { Bot } from '@/components/animate-ui/icons/bot';
import { Calendar } from '@/components/animate-ui/icons/calendar';
import { Camera } from '@/components/animate-ui/icons/camera';
import { Check } from '@/components/animate-ui/icons/check';
import { CheckCheck } from '@/components/animate-ui/icons/check-check';
import { ChevronDown } from '@/components/animate-ui/icons/chevron-down';
import { ChevronLeft } from '@/components/animate-ui/icons/chevron-left';
import { ChevronRight } from '@/components/animate-ui/icons/chevron-right';
import { ChevronUp } from '@/components/animate-ui/icons/chevron-up';
import { Clock } from '@/components/animate-ui/icons/clock';
import { Copy } from '@/components/animate-ui/icons/copy';
import { Download } from '@/components/animate-ui/icons/download';
import { ExternalLink } from '@/components/animate-ui/icons/external-link';
import { Eye } from '@/components/animate-ui/icons/eye';
import { EyeOff } from '@/components/animate-ui/icons/eye-off';
import { File } from '@/components/animate-ui/icons/file';
import { FileText } from '@/components/animate-ui/icons/file-text';
import { Image } from '@/components/animate-ui/icons/image';
import { Info } from '@/components/animate-ui/icons/info';
import { Key } from '@/components/animate-ui/icons/key';
import { Layers } from '@/components/animate-ui/icons/layers';
import { LayoutDashboard } from '@/components/animate-ui/icons/layout-dashboard';
import { List } from '@/components/animate-ui/icons/list';
import { Lock } from '@/components/animate-ui/icons/lock';
import { LogIn } from '@/components/animate-ui/icons/log-in';
import { LogOut } from '@/components/animate-ui/icons/log-out';
import { Mail } from '@/components/animate-ui/icons/mail';
import { Menu } from '@/components/animate-ui/icons/menu';
import { MessageSquare } from '@/components/animate-ui/icons/message-square';
import { Mic } from '@/components/animate-ui/icons/mic';
import { Moon } from '@/components/animate-ui/icons/moon';
import { Music } from '@/components/animate-ui/icons/music';
import { Pause } from '@/components/animate-ui/icons/pause';
import { Pencil } from '@/components/animate-ui/icons/pencil';
import { Phone } from '@/components/animate-ui/icons/phone';
import { Play } from '@/components/animate-ui/icons/play';
import { Plus } from '@/components/animate-ui/icons/plus';
import { Power } from '@/components/animate-ui/icons/power';
import { Radio } from '@/components/animate-ui/icons/radio';
import { RefreshCw } from '@/components/animate-ui/icons/refresh-cw';
import { RotateCw } from '@/components/animate-ui/icons/rotate-cw';
import { Save } from '@/components/animate-ui/icons/save';
import { Search } from '@/components/animate-ui/icons/search';
import { Send } from '@/components/animate-ui/icons/send';
import { Settings } from '@/components/animate-ui/icons/settings';
import { SlidersHorizontal } from '@/components/animate-ui/icons/sliders-horizontal';
import { Sparkles } from '@/components/animate-ui/icons/sparkles';
import { Sun } from '@/components/animate-ui/icons/sun';
import { Terminal } from '@/components/animate-ui/icons/terminal';
import { Trash2 } from '@/components/animate-ui/icons/trash-2';
import { Upload } from '@/components/animate-ui/icons/upload';
import { User } from '@/components/animate-ui/icons/user';
import { Users } from '@/components/animate-ui/icons/users';
import { X } from '@/components/animate-ui/icons/x';
import { Zap } from '@/components/animate-ui/icons/zap';

// Mapa de nomes (kebab-case ou alias legado) → componente animate-ui.
// Nomes ausentes caem no lucide-react via fallback no `resolve()`.
const ANIMATED = {
  activity: Activity,
  archive: Archive,
  'arrow-left': ArrowLeft,
  'arrow-right': ArrowRight,
  bell: Bell,
  book: BookOpen,
  'book-open': BookOpen,
  bot: Bot,
  calendar: Calendar,
  camera: Camera,
  check: Check,
  'check-double': CheckCheck,
  'check-check': CheckCheck,
  'chevron-down': ChevronDown,
  'chevron-left': ChevronLeft,
  'chevron-right': ChevronRight,
  'chevron-up': ChevronUp,
  clock: Clock,
  close: X,
  x: X,
  copy: Copy,
  dashboard: LayoutDashboard,
  'layout-dashboard': LayoutDashboard,
  download: Download,
  edit: Pencil,
  pencil: Pencil,
  'external-link': ExternalLink,
  eye: Eye,
  'eye-off': EyeOff,
  file: File,
  'file-text': FileText,
  image: Image,
  info: Info,
  key: Key,
  layers: Layers,
  list: List,
  lock: Lock,
  login: LogIn,
  'log-in': LogIn,
  logout: LogOut,
  'log-out': LogOut,
  mail: Mail,
  menu: Menu,
  message: MessageSquare,
  'message-square': MessageSquare,
  mic: Mic,
  moon: Moon,
  music: Music,
  pause: Pause,
  phone: Phone,
  play: Play,
  plus: Plus,
  power: Power,
  radio: Radio,
  refresh: RefreshCw,
  'refresh-cw': RefreshCw,
  rotate: RotateCw,
  'rotate-cw': RotateCw,
  save: Save,
  search: Search,
  send: Send,
  settings: Settings,
  sliders: SlidersHorizontal,
  'sliders-horizontal': SlidersHorizontal,
  spark: Sparkles,
  sparkles: Sparkles,
  sun: Sun,
  terminal: Terminal,
  trash: Trash2,
  trash2: Trash2,
  'trash-2': Trash2,
  upload: Upload,
  user: User,
  users: Users,
  zap: Zap,
};

// Lucide puro pra nomes que não tiveram versão animate-ui gerada.
const LUCIDE_FALLBACK = {
  'alert-circle':      'AlertCircle',
  'alert-triangle':    'AlertTriangle',
  'check-circle':      'CheckCircle',
  code:                'Code',
  database:            'Database',
  filter:              'Filter',
  'git-branch':        'GitBranch',
  grid:                'LayoutGrid',
  'layout-grid':       'LayoutGrid',
  history:             'History',
  home:                'Home',
  inbox:               'Inbox',
  messages:            'MessagesSquare',
  'messages-square':   'MessagesSquare',
  'more-vertical':     'MoreVertical',
  'more-horizontal':   'MoreHorizontal',
  network:             'Network',
  plug:                'Plug',
  shield:              'Shield',
  square:              'Square',
  ticket:              'Ticket',
  'user-plus':         'UserPlus',
  workflow:            'Workflow',
};

const SIZE = { xs: 14, sm: 16, md: 20, lg: 24, xl: 32 };

function resolvePx(size) {
  if (typeof size === 'number') return size;
  return SIZE[size] || SIZE.md;
}

// Lucide fallback estático — usado quando o nome não tem versão animate-ui.
function LucideFallback({ name, px, strokeWidth, style, className, ...rest }) {
  const Comp = Lucide[LUCIDE_FALLBACK[name]] || Lucide.Circle;
  return <Comp size={px} strokeWidth={strokeWidth} aria-hidden="true" style={style} className={className} {...rest} />;
}

/**
 * DSIcon — API compatível com o Studio UI original:
 *   <DSIcon name="bell" size="sm" animate={true|false} strokeWidth={1.9} />
 *
 * `animate={true}` (default): se o nome tem versão animate-ui, anima no hover.
 * `animate={false}`: renderiza SEM animação (seja animate-ui ou fallback).
 * Nome ausente: usa lucide-react (Circle como último fallback).
 */
export function DSIcon({ name, size = 'md', animate = true, strokeWidth = 1.9, style, className, ...rest }) {
  const px = resolvePx(size);
  const Animated = ANIMATED[name];

  if (Animated) {
    // Ícones do animate-ui animam no hover quando animateOnHover=true.
    // Quando animate=false, não passamos animateOnHover (fica estático).
    return (
      <Animated
        size={px}
        strokeWidth={strokeWidth}
        animateOnHover={animate ? true : undefined}
        style={style}
        className={className}
        {...rest}
      />
    );
  }

  return <LucideFallback name={name} px={px} strokeWidth={strokeWidth} style={style} className={className} {...rest} />;
}

// Alias explícito pra quem quiser importar como `Icon`.
export const Icon = DSIcon;

export default DSIcon;
