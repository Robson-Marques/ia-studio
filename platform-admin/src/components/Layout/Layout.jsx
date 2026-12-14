import React, { useEffect, useMemo, useState, Suspense } from 'react';
import { Outlet, useLocation, useNavigate } from 'react-router-dom';
import { AppShell, Badge, DSIcon, ConfirmDialog, Spinner } from '@/components/ds';
import { useAuth } from '../../context/AuthContext';
import { usePermissions } from '../../hooks/usePermissions';
import { getNotificationsInbox } from '../../services/automation';
import { NAV, FULL_BLEED_PATHS, buildBreadcrumb } from './navigation';

// Hook — contador de notificações não-lidas. Polling 30s (mesma frequência do
// sino legado). Silencia erros: polling não pode virar chuva de toast.
function useNotificationsUnread() {
  const [unread, setUnread] = useState(0);
  useEffect(() => {
    let alive = true;
    async function load() {
      try {
        const data = await getNotificationsInbox(1);
        if (alive) setUnread(data?.unread || 0);
      } catch {
        /* silencioso */
      }
    }
    load();
    const t = setInterval(load, 30_000);
    return () => { alive = false; clearInterval(t); };
  }, []);
  return unread;
}

function initialsOf(nameOrEmail) {
  if (!nameOrEmail) return '?';
  const parts = String(nameOrEmail).trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export default function Layout() {
  const location = useLocation();
  const navigate = useNavigate();
  const { user, logout } = useAuth();
  const [confirmarSaida, setConfirmarSaida] = useState(false);
  const { can } = usePermissions();
  const unread = useNotificationsUnread();

  // Constrói `nav` no formato do AppShell (sections + items; grupo colapsável).
  // Filtragem por permissão: item sem perm sempre aparece; item com perm só se
  // `can(perm)` (string ou array = OR).
  const nav = useMemo(() => {
    const canAny = (perm) => !perm || (Array.isArray(perm) ? perm.some((p) => can(p)) : can(perm));
    const items = NAV
      .map((item) => {
        if (!item.children) {
          if (!canAny(item.perm)) return null;
          return {
            icon: item.icon,
            label: item.label,
            href: item.path,
            active: item.path === '/' ? location.pathname === '/' : location.pathname.startsWith(item.path),
            onClick: (e) => { e?.preventDefault?.(); navigate(item.path); },
          };
        }
        const children = item.children
          .filter((c) => canAny(c.perm))
          .map((c) => ({
            icon: c.icon,
            label: c.label,
            href: c.path,
            active: location.pathname.startsWith(c.path),
            onClick: (e) => { e?.preventDefault?.(); navigate(c.path); },
          }));
        if (!children.length) return null;
        return {
          group: item.label,
          icon: item.icon,
          items: children,
        };
      })
      .filter(Boolean);
    return items;
  }, [location.pathname, can, navigate]);

  const breadcrumb = buildBreadcrumb(location.pathname);

  const userForShell = {
    name: user?.name || user?.email || 'Conta',
    initials: initialsOf(user?.name || user?.email),
    email: user?.email,
  };

  const userMenuItems = [
    { icon: 'lock', label: 'Trocar senha', onClick: () => navigate('/conta/senha') },
  ];

  // A marca é o **mesmo símbolo do favicon** (a faísca de 4 pontas), agora como
  // glifo do DS (`spark`, v1.2.39) — então ela herda o accent do tema em vez de
  // carregar um hex. Até aqui havia TRÊS representações diferentes do produto: um
  // `·` (ponto tipográfico) aqui, um raio no login e a faísca no favicon. Marca é
  // uma coisa, em um lugar: quem mudar, muda nos três.
  const brand = (
    <div className="flex items-center gap-2.5">
      <div
        className="flex items-center justify-center shrink-0"
        style={{
          width: 32, height: 32, borderRadius: 8,
          background: 'hsl(var(--primary) / 0.2)', color: 'hsl(var(--primary))',
        }}
      >
        <DSIcon name="spark" />
      </div>
      <div className="min-w-0">
        <p className="text-sm font-bold leading-tight truncate" style={{ color: 'hsl(var(--foreground))' }}>IA Studio</p>
        <p className="text-[10px] leading-tight" style={{ color: 'hsl(var(--muted-foreground))' }}>Instância dedicada</p>
      </div>
    </div>
  );

  return (
    <>
      <AppShell
        brand={brand}
        nav={nav}
        version={`v${typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : '0.0.0'}`}
        breadcrumb={breadcrumb}
        // Sem isto o clique no caminho recarregaria a aplicação inteira (o
        // Breadcrumb do DS usa <a href> de verdade, de propósito — ctrl+clique
        // abre em outra aba). Aqui o clique simples vira navegação do router.
        onBreadcrumbNavigate={(href) => navigate(href)}
        // Telas de trabalho contínuo recebem a área de conteúdo inteira, sem
        // espaçamento e sem rolagem de página: a conversa tem rolagem própria em
        // duas colunas e precisa da altura toda. Antes disso a tela calculava
        // `100dvh - 8.5rem` à mão — número que erra sempre que a barra de cima
        // muda de altura, e erra diferente no mobile.
        fullBleed={FULL_BLEED_PATHS.some((p) => location.pathname.startsWith(p))}
        user={userForShell}
        userMenuItems={userMenuItems}
        onNotifications={() => navigate('/automacao/monitoramento?tab=notificacoes')}
        notifications={unread}
        customize
        onLogout={() => setConfirmarSaida(true)}
      >
        {/* Suspense AQUI (dentro do AppShell) para que, ao carregar o chunk de
            uma rota lazy, só a área de conteúdo mostre o spinner — a sidebar/topbar
            ficam. Sem isto, o boundary acima do Layout piscaria a casca inteira. */}
        <Suspense fallback={<div style={{ display: 'grid', placeItems: 'center', minHeight: '50vh' }}><Spinner size="lg" /></div>}>
          <Outlet />
        </Suspense>
      </AppShell>
      {/* Sair encerra a sessão de verdade — e vivia num item de menu que fecha no
          clique, ao lado de "Minha conta" e "Trocar senha". Um clique errado
          derrubava a sessão de quem estava no meio de um cadastro. Confirmar é o
          mínimo (é a mesma régua das outras ações que perdem trabalho). */}
      <ConfirmDialog
        open={confirmarSaida}
        title="Sair do sistema"
        message="Você vai precisar entrar de novo com e-mail e senha. Se estava preenchendo alguma coisa, o que não foi salvo se perde."
        confirmLabel="Sair"
        onClose={() => setConfirmarSaida(false)}
        onConfirm={logout}
      />
    </>
  );
}
