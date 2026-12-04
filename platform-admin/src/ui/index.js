// Kit de UI local — substitui o @studio-ux-ds/react.
// -----------------------------------------------------------------
// Barril único: as telas trocam `from '@studio-ux-ds/react'` por `from
// '../ui'` (ou o caminho relativo) e nada mais muda, porque a API dos
// componentes aqui espelha a do DS. Vai crescendo conforme cada componente é
// portado. A folha de estilos do kit mora em `src/ui/ui.css` (importada no
// main.jsx no lugar do CSS do DS).
//
// Estado do porte (atualizado a cada estágio):
//   [ok] DSIcon / Icon  — ícones lucide + animação motion
//   [  ] Button, Badge, Spinner, Card, EmptyState
//   [  ] Field, Input, Select, TextArea, Checkbox, Radio, Switch, NumericInput, PhoneInput
//   [  ] Modal, Drawer, ConfirmDialog, Tabs, SegmentedControl, Banner, Avatar, CopyButton, IconButton, Timeline, DescriptionList, DataTable
//   [  ] Toast (useToast, ToastProvider)
//   [  ] Scaffolds: Screen, ListScreen, FormScreen, DetailScreen, SettingsScreen, DashboardScreen, MessageScreen, WizardScreen, AuthScreen, PageHeader, FormGrid, FormRow, CheckGroup, SettingsSection, AuthLink
//   [  ] AppShell
//   [  ] Tema: configureTheme, applyTheme, setTheme, isDark

export { DSIcon, Icon } from './icon';
