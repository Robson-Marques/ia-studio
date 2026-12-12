// Kit de UI local do painel — componentes, ícones e tema próprios (sem dependência externa de design system).
// Barril único: as telas trocam `from '@/components/ds'` por `from
// '../ui'` (caminho relativo) e nada mais muda, porque a API espelha a do DS.
// Estilo em src/ui/ui.css (estrutura) + liquid-glass.css (tema/vidro).

export { DSIcon, Icon } from './icon';
export { ToastProvider, useToast } from './toast';
export {
  Button, IconButton, Spinner, Badge, Card, EmptyState, Banner, Avatar, CopyButton, DescriptionList, StatCard,
} from './primitives';
export {
  Field, Input, TextArea, Select, Checkbox, Radio, Switch, NumericInput, CheckGroup, FormGrid, FormRow, PhoneInput,
} from './form';
export { Modal, Drawer, ConfirmDialog, Tabs, SegmentedControl } from './overlay';
export { DataTable, Timeline, Pagination } from './data';
export {
  PageHeader, Screen, ListScreen, DetailScreen, SettingsScreen, FormScreen, SettingsSection,
  DashboardScreen, MessageScreen, WizardScreen, AuthScreen, AuthLink,
} from './scaffold';
export { AppShell } from './appshell';
export {
  configureTheme, applyTheme, setTheme, isDark, getMode, getAccent, setAccent,
} from './theme';
