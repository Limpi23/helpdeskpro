import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import { motion } from 'motion/react';
import { PanelLeft, PanelLeftClose } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { cn } from '../../lib/cn';
import { Tooltip } from '../ui';
import { LogoMark, Wordmark } from './Logo';
import { isNavActive, navForRole, type NavItem } from './nav';

interface SidebarNavProps {
  collapsed?: boolean;
  onNavigate?: () => void;
  layoutGroup: string;
}

export const SidebarNav: React.FC<SidebarNavProps> = ({ collapsed = false, onNavigate, layoutGroup }) => {
  const { user } = useAuth();
  const { pathname } = useLocation();
  const items = navForRole(user?.role);
  const sections: { key: NavItem['section']; label: string }[] = [
    { key: 'trabajo', label: 'Trabajo' },
    { key: 'admin', label: 'Gestión' },
  ];

  return (
    <nav aria-label="Navegación principal" className="flex flex-col gap-5 px-2.5">
      {sections.map(({ key, label }) => {
        const list = items.filter((i) => i.section === key);
        if (!list.length) return null;
        return (
          <div key={key}>
            <div
              className={cn(
                'mb-1 h-5 px-2.5 text-[11.5px] font-medium text-fg-subtle transition-opacity',
                collapsed && 'opacity-0',
              )}
              aria-hidden={collapsed}
            >
              {label}
            </div>
            <ul className="flex flex-col gap-0.5">
              {list.map((item) => {
                const active = isNavActive(item, pathname);
                const Icon = item.icon;
                return (
                  <li key={item.href}>
                    <Tooltip content={item.label} side="right" enabled={collapsed}>
                      <Link
                        to={item.href}
                        onClick={onNavigate}
                        aria-current={active ? 'page' : undefined}
                        aria-label={collapsed ? item.label : undefined}
                        className={cn(
                          'group relative flex h-9 w-full items-center gap-3 rounded-lg px-2.5 text-[13.5px] font-medium transition-colors',
                          active ? 'text-fg' : 'text-fg-muted hover:bg-surface-2 hover:text-fg',
                          collapsed && 'w-9 justify-center px-0',
                        )}
                      >
                        {active && (
                          <motion.span
                            layoutId={`nav-active-${layoutGroup}`}
                            className="absolute inset-0 rounded-lg bg-surface-3 shadow-[inset_0_1px_0_rgb(255_255_255/0.04)]"
                            transition={{ type: 'spring', stiffness: 520, damping: 42 }}
                          />
                        )}
                        <Icon
                          className={cn('relative h-[18px] w-[18px] shrink-0', active ? 'text-accent' : 'text-fg-subtle group-hover:text-fg-muted')}
                          aria-hidden
                        />
                        {!collapsed && <span className="relative truncate">{item.label}</span>}
                      </Link>
                    </Tooltip>
                  </li>
                );
              })}
            </ul>
          </div>
        );
      })}
    </nav>
  );
};

export const Sidebar: React.FC<{ collapsed: boolean; onToggle: () => void }> = ({ collapsed, onToggle }) => (
  <motion.aside
    initial={false}
    animate={{ width: collapsed ? 64 : 232 }}
    transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
    className="relative hidden h-full shrink-0 flex-col border-r border-border bg-surface md:flex"
  >
    <div className={cn('flex h-14 items-center gap-2.5 px-4', collapsed && 'justify-center px-0')}>
      <Link to="/dashboard" className="flex items-center gap-2.5 rounded-lg" aria-label="AppDesk, ir al panel">
        <LogoMark />
        {!collapsed && <Wordmark />}
      </Link>
    </div>
    <div className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden pt-3">
      <SidebarNav collapsed={collapsed} layoutGroup="desktop" />
    </div>
    <div className={cn('flex border-t border-border p-2.5', collapsed ? 'justify-center' : 'justify-end')}>
      <Tooltip content={collapsed ? 'Expandir barra lateral' : 'Contraer barra lateral'} side="right">
        <button
          type="button"
          onClick={onToggle}
          aria-label={collapsed ? 'Expandir barra lateral' : 'Contraer barra lateral'}
          aria-expanded={!collapsed}
          className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-fg-subtle transition-colors hover:bg-surface-2 hover:text-fg"
        >
          {collapsed ? <PanelLeft className="h-4 w-4" /> : <PanelLeftClose className="h-4 w-4" />}
        </button>
      </Tooltip>
    </div>
  </motion.aside>
);
