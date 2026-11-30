import React, { useCallback, useEffect, useState } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { motion, useReducedMotion } from 'motion/react';
import { Menu, Search } from 'lucide-react';
import { isMac, useModHotkey } from '../../hooks/useHotkey';
import { Kbd, Sheet } from '../ui';
import { CommandPalette } from './CommandPalette';
import { Sidebar, SidebarNav } from './Sidebar';
import { ThemeToggle } from './ThemeToggle';
import { UserMenu } from './UserMenu';
import { LogoMark, Wordmark } from './Logo';

const COLLAPSE_KEY = 'appdesk-sidebar-collapsed';

function readCollapsed() {
  try {
    return localStorage.getItem(COLLAPSE_KEY) === '1';
  } catch {
    return false;
  }
}

const Layout: React.FC = () => {
  const location = useLocation();
  const reduce = useReducedMotion();
  const [collapsed, setCollapsed] = useState(readCollapsed);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);

  const toggleCollapsed = useCallback(() => {
    setCollapsed((v) => {
      const next = !v;
      try {
        localStorage.setItem(COLLAPSE_KEY, next ? '1' : '0');
      } catch {
        /* noop */
      }
      return next;
    });
  }, []);

  useModHotkey('k', () => setPaletteOpen((v) => !v));
  useModHotkey('b', toggleCollapsed);

  useEffect(() => setMobileOpen(false), [location.pathname]);

  return (
    <div className="flex h-screen overflow-hidden bg-bg">
      <a
        href="#contenido"
        className="sr-only z-50 rounded-md bg-accent px-3 py-2 text-accent-fg focus:not-sr-only focus:absolute focus:left-3 focus:top-3"
      >
        Saltar al contenido
      </a>

      <Sidebar collapsed={collapsed} onToggle={toggleCollapsed} />

      <Sheet open={mobileOpen} onClose={() => setMobileOpen(false)} side="left" title="Navegación" hideTitle>
        <div className="flex h-14 items-center gap-2.5 px-4">
          <LogoMark />
          <Wordmark />
        </div>
        <div className="pt-2">
          <SidebarNav layoutGroup="mobile" onNavigate={() => setMobileOpen(false)} />
        </div>
      </Sheet>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-14 shrink-0 items-center gap-2 border-b border-border bg-bg/85 px-3 backdrop-blur-md sm:px-5">
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-fg-muted hover:bg-surface-2 hover:text-fg md:hidden"
            aria-label="Abrir navegación"
          >
            <Menu className="h-5 w-5" />
          </button>

          <button
            type="button"
            onClick={() => setPaletteOpen(true)}
            className="group flex h-9 min-w-0 flex-1 items-center gap-2.5 rounded-lg border border-border bg-surface px-3 text-left text-[13px] text-fg-subtle transition-colors hover:border-border-strong hover:text-fg-muted sm:max-w-[420px]"
            aria-label="Abrir paleta de comandos"
            aria-keyshortcuts={isMac ? 'Meta+K' : 'Control+K'}
          >
            <Search className="h-4 w-4 shrink-0" aria-hidden />
            <span className="flex-1 truncate">Buscar tickets o ir a…</span>
            <span className="hidden items-center gap-1 sm:flex" aria-hidden>
              <Kbd>{isMac ? '⌘' : 'Ctrl'}</Kbd>
              <Kbd>K</Kbd>
            </span>
          </button>

          <div className="ml-auto flex items-center gap-1">
            <ThemeToggle />
            <div className="mx-1 h-5 w-px bg-border" aria-hidden />
            <UserMenu />
          </div>
        </header>

        <main id="contenido" tabIndex={-1} className="min-h-0 flex-1 overflow-y-auto">
          <motion.div
            key={location.pathname}
            initial={reduce ? { opacity: 0 } : { opacity: 0, y: 6 }}
            animate={reduce ? { opacity: 1 } : { opacity: 1, y: 0 }}
            transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
            className="mx-auto w-full max-w-[1280px] px-4 py-6 sm:px-6 lg:px-8 lg:py-8"
          >
            <Outlet />
          </motion.div>
        </main>
      </div>

      <CommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} />
    </div>
  );
};

export default Layout;
