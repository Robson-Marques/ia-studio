// ─────────────────────────────────────────────────────────────────
// IMPLEMENTAÇÃO animate-ui SOB ALIAS LEGADO (@ui).
// -----------------------------------------------------------------
// TODO ícone do painel agora anima no hover:
//   - 61 nomes têm versão NATIVA do animate-ui/icons/lucide (SVG redesenhado
//     com variants por path — animação dedicada do glifo).
//   - 21 nomes sem versão nativa usam a fábrica genérica em
//     ./_animated-lucide.jsx — scale+shake suave em cima do lucide-react.
//   - Nome desconhecido: fábrica genérica em cima de lucide `Circle`.
//
// O prop legado `animate={false}` é IGNORADO de propósito: a sidebar e outros
// consumidores legados o passavam pra impedir a animação intrusiva do DSIcon
// antigo (scale 1.15 no hover em CADA ícone). Com animate-ui a animação é
// natural do glifo (balança, pisca, duplica) e é o que queremos sempre.
//
// DÉBITO: mover src/ui/ pra src/components/ui/ (débito já aberto desde v0.13.17).
// ─────────────────────────────────────────────────────────────────
import React from 'react';
import * as Lucide from 'lucide-react';
import { makeAnimatedLucide } from '@/components/animate-ui/icons/_animated-lucide';

// 61 ícones NATIVOS animate-ui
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

// 21 ícones ENVELOPADOS via fábrica genérica (scale+shake no hover em cima do
// lucide-react, porque o registro animate-ui não tem esses nomes).
const AlertCircle    = makeAnimatedLucide(Lucide.AlertCircle,    'AlertCircle');
const AlertTriangle  = makeAnimatedLucide(Lucide.AlertTriangle,  'AlertTriangle');
const CheckCircle    = makeAnimatedLucide(Lucide.CheckCircle,    'CheckCircle');
const Code           = makeAnimatedLucide(Lucide.Code,           'Code');
const Database       = makeAnimatedLucide(Lucide.Database,       'Database');
const Filter         = makeAnimatedLucide(Lucide.Filter,         'Filter');
const GitBranch      = makeAnimatedLucide(Lucide.GitBranch,      'GitBranch');
const LayoutGrid     = makeAnimatedLucide(Lucide.LayoutGrid,     'LayoutGrid');
const History        = makeAnimatedLucide(Lucide.History,        'History');
const Home           = makeAnimatedLucide(Lucide.Home,           'Home');
const Inbox          = makeAnimatedLucide(Lucide.Inbox,          'Inbox');
const MessagesSquare = makeAnimatedLucide(Lucide.MessagesSquare, 'MessagesSquare');
const MoreVertical   = makeAnimatedLucide(Lucide.MoreVertical,   'MoreVertical');
const MoreHorizontal = makeAnimatedLucide(Lucide.MoreHorizontal, 'MoreHorizontal');
const Network        = makeAnimatedLucide(Lucide.Network,        'Network');
const Plug           = makeAnimatedLucide(Lucide.Plug,           'Plug');
const Shield         = makeAnimatedLucide(Lucide.Shield,         'Shield');
const Square         = makeAnimatedLucide(Lucide.Square,         'Square');
const Ticket         = makeAnimatedLucide(Lucide.Ticket,         'Ticket');
const UserPlus       = makeAnimatedLucide(Lucide.UserPlus,       'UserPlus');
const Workflow       = makeAnimatedLucide(Lucide.Workflow,       'Workflow');

// Mapa único — aliases legados incluídos.
const MAP = {
  activity: Activity,
  'alert-circle': AlertCircle,
  'alert-triangle': AlertTriangle,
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
  'check-circle': CheckCircle,
  'check-check': CheckCheck,
  'check-double': CheckCheck,
  'chevron-down': ChevronDown,
  'chevron-left': ChevronLeft,
  'chevron-right': ChevronRight,
  'chevron-up': ChevronUp,
  clock: Clock,
  close: X,
  x: X,
  code: Code,
  copy: Copy,
  dashboard: LayoutDashboard,
  'layout-dashboard': LayoutDashboard,
  database: Database,
  download: Download,
  edit: Pencil,
  pencil: Pencil,
  'external-link': ExternalLink,
  eye: Eye,
  'eye-off': EyeOff,
  file: File,
  'file-text': FileText,
  filter: Filter,
  'git-branch': GitBranch,
  grid: LayoutGrid,
  'layout-grid': LayoutGrid,
  history: History,
  home: Home,
  image: Image,
  inbox: Inbox,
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
  messages: MessagesSquare,
  'messages-square': MessagesSquare,
  mic: Mic,
  moon: Moon,
  'more-vertical': MoreVertical,
  'more-horizontal': MoreHorizontal,
  music: Music,
  network: Network,
  pause: Pause,
  phone: Phone,
  play: Play,
  plug: Plug,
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
  shield: Shield,
  sliders: SlidersHorizontal,
  'sliders-horizontal': SlidersHorizontal,
  spark: Sparkles,
  sparkles: Sparkles,
  square: Square,
  sun: Sun,
  terminal: Terminal,
  ticket: Ticket,
  trash: Trash2,
  trash2: Trash2,
  'trash-2': Trash2,
  upload: Upload,
  user: User,
  'user-plus': UserPlus,
  users: Users,
  workflow: Workflow,
  zap: Zap,
};

const SIZE = { xs: 14, sm: 16, md: 20, lg: 24, xl: 32 };

function resolvePx(size) {
  if (typeof size === 'number') return size;
  return SIZE[size] || SIZE.md;
}

/**
 * DSIcon — API compatível com Studio UI original:
 *   <DSIcon name="X" size="sm|md|lg|xl" strokeWidth={1.9} />
 *
 * Todo ícone anima no hover. O prop legado `animate={false}` é ignorado
 * (regra antiga intrusiva não se aplica mais; a animação de cada ícone é
 * natural do glifo, discreta).
 */
export function DSIcon({ name, size = 'md', strokeWidth = 1.9, style, className, animate, ...rest }) {
  const px = resolvePx(size);
  const Comp = MAP[name];
  if (!Comp) {
    // Nome desconhecido: fábrica genérica em cima de lucide `Circle`.
    const Fallback = makeAnimatedLucide(Lucide.Circle, 'Circle');
    return <Fallback size={px} strokeWidth={strokeWidth} animateOnHover style={style} className={className} {...rest} />;
  }
  return <Comp size={px} strokeWidth={strokeWidth} animateOnHover style={style} className={className} {...rest} />;
}

export const Icon = DSIcon;
export default DSIcon;
