// ─────────────────────────────────────────────────────────────────
// IMPLEMENTAÇÃO SHADCN SOB ALIAS LEGADO (@ui).
// AppShell compõe os wrappers `@ui` (Avatar, Badge, Drawer, SegmentedControl)
// que AGORA são wrappers shadcn/Radix por baixo. API pública preservada.
// DÉBITO: mover pra src/components/ui/ e trocar alias.
// ─────────────────────────────────────────────────────────────────
import React, { useState, useMemo } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { DSIcon } from './icon';
import { Avatar, Badge } from './primitives';
import { Drawer, SegmentedControl } from './overlay';
import { getMode, setTheme, getAccent, setAccent, isDark } from './theme';

// AppShell do kit (substitui o do Studio UX). Mesma API do Layout:
// brand, nav (leaf {icon,label,href,active,onClick} | group {group,icon,items}),
// version, breadcrumb [{label,href}], onBreadcrumbNavigate, fullBleed, user
// {name,initials,email}, userMenuItems, onNotifications, notifications,
// customize, onLogout, children.
//
// Usa as classes .su-appshell/.su-sidebar/.su-topbar/.su-appshell__content que o
// liquid-glass.css envidraça (campo refratado + vidro).

const ACCENTS = [
  { name: 'Azul', hex: '#2f6bff' },
  { name: 'Índigo', hex: '#6366f1' },
  { name: 'Violeta', hex: '#8b5cf6' },
  { name: 'Ciano', hex: '#06b6d4' },
  { name: 'Verde', hex: '#10b981' },
  { name: 'Âmbar', hex: '#f59e0b' },
  { name: 'Rosa', hex: '#ec4899' },
];

function NavLeaf({ item, collapsed }) {
  return (
    <a
      href={item.href || '#'}
      onClick={item.onClick}
      className={`su-nav__item ${item.active ? 'su-nav__item--active' : ''}`}
      title={collapsed ? item.label : undefined}
      style={{
        position: 'relative', display: 'flex', alignItems: 'center', gap: 10,
        padding: collapsed ? '10px' : '9px 12px', justifyContent: collapsed ? 'center' : 'flex-start',
        borderRadius: 10, textDecoration: 'none', fontSize: 13.5,
        fontWeight: item.active ? 600 : 500,
        // Item ativo: texto CLARO (nunca roxo sobre escuro) + barra de destaque roxa à esquerda.
        color: item.active ? 'hsl(var(--foreground))' : 'hsl(var(--muted-foreground))',
        background: item.active ? 'hsl(var(--primary) / 0.2)' : 'transparent',
        boxShadow: item.active ? 'inset 3px 0 0 hsl(var(--primary))' : 'none',
      }}
    >
      <DSIcon name={item.icon} size="sm" animate={false} />
      {!collapsed && <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{item.label}</span>}
    </a>
  );
}

function NavGroup({ group, collapsed, openGroup, toggleGroup }) {
  // Aberto quando é o grupo escolhido; se nenhum foi escolhido ainda (null),
  // abre o grupo que contém a página atual.
  const open = collapsed ? false : (openGroup === group.group || (openGroup === null && group.items.some((i) => i.active)));
  return (
    <div className="su-nav__group" style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
      <button
        onClick={() => toggleGroup(group.group)}
        className="su-nav__item"
        style={{ display: 'flex', alignItems: 'center', gap: 10, padding: collapsed ? '10px' : '9px 12px', justifyContent: collapsed ? 'center' : 'flex-start', borderRadius: 10, border: 0, background: 'transparent', color: 'hsl(var(--muted-foreground))', fontSize: 13.5, fontWeight: 500, cursor: 'pointer', width: '100%', textAlign: 'left' }}
        title={collapsed ? group.group : undefined}
      >
        <DSIcon name={group.icon} size="sm" animate={false} />
        {!collapsed && <span style={{ flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{group.group}</span>}
        {!collapsed && <motion.span animate={{ rotate: open ? 90 : 0 }} style={{ display: 'inline-flex', color: 'hsl(var(--muted-foreground))' }}><DSIcon name="chevron-right" size="sm" animate={false} /></motion.span>}
      </button>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} style={{ overflow: 'hidden', marginLeft: 18, display: 'flex', flexDirection: 'column', gap: 2 }}>
            {group.items.map((it) => <NavLeaf key={it.href} item={it} collapsed={false} />)}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function Sidebar({ brand, nav, version, collapsed, openGroup, toggleGroup, onToggleCollapse }) {
  return (
    <aside className="su-sidebar" style={{ width: collapsed ? 72 : 264, display: 'flex', flexDirection: 'column', flex: '0 0 auto', minHeight: 0, borderRight: '1px solid hsl(var(--border) / 0.4)' }}>
      <div className="su-sidebar__brand" style={{ padding: collapsed ? '16px 0' : '16px 14px', display: 'flex', justifyContent: collapsed ? 'center' : 'space-between', alignItems: 'center' }}>
        {!collapsed && brand}
        <button onClick={onToggleCollapse} aria-label="Recolher menu" style={{ background: 'none', border: 0, color: 'hsl(var(--muted-foreground))', cursor: 'pointer', lineHeight: 0 }}>
          <DSIcon name={collapsed ? 'chevron-right' : 'chevron-left'} size="sm" animate={false} />
        </button>
      </div>
      <nav style={{ flex: 1, minHeight: 0, overflowY: 'auto', padding: '4px 12px', display: 'flex', flexDirection: 'column', gap: 3 }}>
        {nav.map((entry, i) => entry.group
          ? <NavGroup key={entry.group} group={entry} collapsed={collapsed} openGroup={openGroup} toggleGroup={toggleGroup} />
          : <NavLeaf key={entry.href || i} item={entry} collapsed={collapsed} />)}
      </nav>
      {version && (
        <div style={{ padding: 12, textAlign: 'center', fontSize: 10, color: 'hsl(var(--muted-foreground))', borderTop: '1px solid hsl(var(--border) / 0.4)' }}>{version}</div>
      )}
    </aside>
  );
}

function CustomizeDrawer({ open, onClose, onThemeChange, onAccentChange, mode, accent }) {
  return (
    <Drawer open={open} onClose={onClose} title="Personalizar" width={360}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div style={{ fontSize: 11.5, fontWeight: 600, letterSpacing: '.04em', textTransform: 'uppercase', color: 'hsl(var(--muted-foreground))' }}>Tema</div>
          <SegmentedControl
            options={[{ value: 'light', label: 'Claro' }, { value: 'dark', label: 'Escuro' }, { value: 'system', label: 'Sistema' }]}
            value={mode} onChange={onThemeChange} style={{ width: '100%' }}
          />
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div style={{ fontSize: 11.5, fontWeight: 600, letterSpacing: '.04em', textTransform: 'uppercase', color: 'hsl(var(--muted-foreground))' }}>Cor de destaque</div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12 }}>
            {ACCENTS.map((a) => {
              const on = (accent || '#2f6bff').toLowerCase() === a.hex.toLowerCase();
              return (
                <button key={a.hex} onClick={() => onAccentChange(a.hex)} aria-label={a.name} title={a.name}
                  style={{ width: 38, height: 38, borderRadius: '50%', background: a.hex, border: on ? '2px solid hsl(var(--foreground))' : '2px solid transparent', boxShadow: on ? '0 0 0 2px hsl(var(--card)) inset' : 'none', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  {on && <span style={{ color: '#fff', lineHeight: 0 }}><DSIcon name="check" size="sm" animate={false} /></span>}
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </Drawer>
  );
}

export function AppShell({ brand, nav = [], version, breadcrumb = [], onBreadcrumbNavigate, fullBleed, user, userMenuItems = [], onNotifications, notifications = 0, customize, onLogout, children }) {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [userOpen, setUserOpen] = useState(false);
  const [custOpen, setCustOpen] = useState(false);
  // Acordeão: UM grupo aberto por vez. null = nenhum forçado (abre o grupo da
  // página atual por padrão). Abrir um fecha os outros.
  const [openGroup, setOpenGroup] = useState(null);
  const [mode, setMode] = useState(() => getMode());
  const [accent, setAccentState] = useState(() => getAccent() || '#2f6bff');
  const [, force] = useState(0);

  const toggleGroup = (g) => setOpenGroup((cur) => (cur === g ? null : g));
  const changeTheme = (m) => { setMode(m); setTheme(m); force((x) => x + 1); };
  const changeAccent = (hex) => { setAccentState(hex); setAccent(hex); };

  const sidebar = (
    <Sidebar brand={brand} nav={nav} version={version} collapsed={collapsed} openGroup={openGroup} toggleGroup={toggleGroup} onToggleCollapse={() => setCollapsed((c) => !c)} />
  );

  return (
    <div className="su-appshell" style={{ display: 'flex', height: '100vh', overflow: 'hidden' }}>
      <div className="su-appshell__desktop-sidebar" style={{ display: 'flex' }}>{sidebar}</div>

      <AnimatePresence>
        {mobileOpen && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onMouseDown={(e) => { if (e.target === e.currentTarget) setMobileOpen(false); }}
            style={{ position: 'fixed', inset: 0, zIndex: 900, background: 'rgba(3,5,10,.6)', display: 'flex' }}>
            <motion.div initial={{ x: -280 }} animate={{ x: 0 }} exit={{ x: -280 }} transition={{ type: 'spring', stiffness: 340, damping: 34 }} style={{ height: '100%' }}>{sidebar}</motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <div className="su-appshell__main" style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
        <header className="su-topbar" style={{ display: 'flex', alignItems: 'center', gap: 12, height: 56, padding: '0 16px', borderBottom: '1px solid hsl(var(--border) / 0.4)' }}>
          <button className="su-topbar__menu-btn" onClick={() => setMobileOpen(true)} aria-label="Menu" style={{ background: 'none', border: 0, color: 'hsl(var(--muted-foreground))', cursor: 'pointer', lineHeight: 0 }}>
            <DSIcon name="menu" size="md" animate={false} />
          </button>
          <nav style={{ flex: 1, minWidth: 0, display: 'flex', alignItems: 'center', gap: 6, overflow: 'hidden' }}>
            {breadcrumb.map((c, i) => (
              <span key={i} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, minWidth: 0 }}>
                {i > 0 && <span style={{ color: 'hsl(var(--muted-foreground))' }}>/</span>}
                {c.href && i < breadcrumb.length - 1
                  ? <a href={c.href} onClick={(e) => { e.preventDefault(); onBreadcrumbNavigate?.(c.href); }} style={{ fontSize: 13.5, color: 'hsl(var(--muted-foreground))', textDecoration: 'none', whiteSpace: 'nowrap' }}>{c.label}</a>
                  : <span style={{ fontSize: 13.5, fontWeight: 600, color: 'hsl(var(--foreground))', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{c.label}</span>}
              </span>
            ))}
          </nav>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            {onNotifications && (
              <button onClick={onNotifications} aria-label="Notificações" style={{ position: 'relative', background: 'none', border: '1px solid hsl(var(--border))', borderRadius: 10, width: 36, height: 36, display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'hsl(var(--muted-foreground))', cursor: 'pointer' }}>
                <DSIcon name="bell" size="sm" animate={false} />
                {notifications > 0 && <span style={{ position: 'absolute', top: -5, right: -5, minWidth: 17, height: 17, padding: '0 4px', borderRadius: 999, background: 'hsl(var(--destructive))', color: '#fff', fontSize: 10.5, fontWeight: 700, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>{notifications > 99 ? '99+' : notifications}</span>}
              </button>
            )}
            <div style={{ position: 'relative' }}>
              <button onClick={() => setUserOpen((o) => !o)} style={{ display: 'flex', alignItems: 'center', gap: 8, background: 'none', border: '1px solid transparent', borderRadius: 10, padding: '3px 6px', cursor: 'pointer', color: 'hsl(var(--foreground))' }}>
                <Avatar name={user?.name} size={30} />
                <span className="su-topbar__user-name" style={{ fontSize: 13, fontWeight: 500, maxWidth: 140, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{user?.name}</span>
                <DSIcon name="chevron-down" size="sm" animate={false} />
              </button>
              <AnimatePresence>
                {userOpen && (
                  <>
                    <div onClick={() => setUserOpen(false)} style={{ position: 'fixed', inset: 0, zIndex: 999 }} />
                    <motion.div initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }}
                      style={{ position: 'absolute', top: 'calc(100% + 6px)', right: 0, zIndex: 1000, minWidth: 230, padding: 6, borderRadius: 14, background: 'hsl(var(--popover))', border: '1px solid hsl(var(--border))', boxShadow: '0 36px 72px -28px rgba(0,0,5,0.72)' }}>
                      <div style={{ padding: '8px 10px 10px', borderBottom: '1px solid hsl(var(--border) / 0.4)', marginBottom: 4 }}>
                        <div style={{ fontSize: 13.5, fontWeight: 600, color: 'hsl(var(--foreground))' }}>{user?.name}</div>
                        {user?.email && <div style={{ fontSize: 11.5, color: 'hsl(var(--muted-foreground))', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{user.email}</div>}
                      </div>
                      <MenuItem icon={isDark() ? 'sun' : 'moon'} label={isDark() ? 'Tema claro' : 'Tema escuro'} onClick={() => changeTheme(isDark() ? 'light' : 'dark')} />
                      {customize && <MenuItem icon="sliders" label="Personalizar" onClick={() => { setUserOpen(false); setCustOpen(true); }} />}
                      {userMenuItems.map((m, i) => <MenuItem key={i} icon={m.icon} label={m.label} onClick={() => { setUserOpen(false); m.onClick?.(); }} />)}
                      {onLogout && <MenuItem icon="logout" label="Sair" danger onClick={() => { setUserOpen(false); onLogout(); }} />}
                    </motion.div>
                  </>
                )}
              </AnimatePresence>
            </div>
          </div>
        </header>

        <main
          className={`su-appshell__content ${fullBleed ? 'su-appshell__content--bleed' : ''}`}
          style={fullBleed
            ? { flex: 1, minHeight: 0, overflow: 'hidden', display: 'flex', flexDirection: 'column' }
            : { flex: 1, minHeight: 0, overflow: 'auto', padding: 28 }}
        >
          {children}
        </main>
      </div>

      {customize && <CustomizeDrawer open={custOpen} onClose={() => setCustOpen(false)} mode={mode} accent={accent} onThemeChange={changeTheme} onAccentChange={changeAccent} />}
    </div>
  );
}

function MenuItem({ icon, label, onClick, danger }) {
  return (
    <button onClick={onClick} style={{ display: 'flex', alignItems: 'center', gap: 10, width: '100%', padding: '9px 10px', borderRadius: 9, border: 0, background: 'transparent', cursor: 'pointer', fontSize: 13.5, color: danger ? 'hsl(var(--destructive))' : 'hsl(var(--foreground))', textAlign: 'left' }}
      onMouseEnter={(e) => { e.currentTarget.style.background = 'hsl(var(--muted) / 0.3)'; }}
      onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent'; }}>
      <DSIcon name={icon} size="sm" animate={false} /> {label}
    </button>
  );
}
