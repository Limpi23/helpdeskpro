import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { CornerDownLeft, LogOut, Moon, Search, Sun, TicketPlus } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { useTheme } from '../../contexts/ThemeContext';
import { useFocusTrap } from '../../hooks/useFocusTrap';
import { ticketService } from '../../services/ticketService';
import { cn } from '../../lib/cn';
import { ticketCode } from '../../lib/ticketMeta';
import { EstadoBadge, Kbd, StatusDot } from '../ui';
import { navForRole } from './nav';
import type { Ticket } from '../../types';

interface Command {
  id: string;
  group: 'Acciones' | 'Ir a' | 'Tickets';
  label: string;
  keywords?: string;
  icon?: LucideIcon;
  ticket?: Ticket;
  run: () => void;
}

function normalize(s: string) {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
}

const Palette: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const navigate = useNavigate();
  const { user, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const reduce = useReducedMotion();
  const ref = useFocusTrap<HTMLDivElement>(true, onClose);
  const listId = useId();
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const listRef = useRef<HTMLDivElement>(null);

  const { data: tickets = [] } = useQuery({ queryKey: ['tickets'], queryFn: () => ticketService.getTickets() });

  const go = (to: string) => () => {
    onClose();
    navigate(to);
  };

  const commands = useMemo<Command[]>(() => {
    const base: Command[] = [
      { id: 'new', group: 'Acciones', label: 'Nuevo ticket', keywords: 'crear solicitud reportar', icon: TicketPlus, run: go('/tickets/new') },
      ...navForRole(user?.role)
        .filter((n) => n.href !== '/tickets/new')
        .map<Command>((n) => ({ id: n.href, group: 'Ir a', label: n.label, icon: n.icon, run: go(n.href) })),
      {
        id: 'theme',
        group: 'Acciones',
        label: theme === 'dark' ? 'Cambiar a tema claro' : 'Cambiar a tema oscuro',
        keywords: 'tema apariencia oscuro claro modo',
        icon: theme === 'dark' ? Sun : Moon,
        run: () => {
          toggleTheme();
          onClose();
        },
      },
      {
        id: 'logout',
        group: 'Acciones',
        label: 'Cerrar sesión',
        keywords: 'salir logout',
        icon: LogOut,
        run: () => {
          onClose();
          logout();
        },
      },
    ];
    const q = normalize(query.trim());
    const filtered = q ? base.filter((c) => normalize(`${c.label} ${c.keywords ?? ''}`).includes(q)) : base;
    const ticketMatches = (q
      ? tickets.filter((t) => normalize(`${t.titulo} ${ticketCode(t.id)} ${t.cliente?.name ?? ''}`).includes(q))
      : tickets.slice(0, 4)
    )
      .slice(0, 6)
      .map<Command>((t) => ({ id: `t-${t.id}`, group: 'Tickets', label: t.titulo, ticket: t, run: go(`/tickets/${t.id}`) }));
    return [...filtered, ...ticketMatches];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query, tickets, theme, user?.role]);

  useEffect(() => setActive(0), [query]);
  useEffect(() => {
    listRef.current?.querySelector<HTMLElement>(`[data-index="${active}"]`)?.scrollIntoView({ block: 'nearest' });
  }, [active]);

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActive((i) => Math.min(i + 1, commands.length - 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActive((i) => Math.max(i - 1, 0));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      commands[active]?.run();
    }
  };

  const groups = (['Acciones', 'Ir a', 'Tickets'] as const)
    .map((g) => ({ g, items: commands.map((c, i) => ({ c, i })).filter(({ c }) => c.group === g) }))
    .filter((x) => x.items.length);

  return (
    <div className="fixed inset-0 z-[60] flex items-start justify-center px-4 pt-[14vh]">
      <motion.div
        className="fixed inset-0 bg-[rgb(0_0_0/0.5)] backdrop-blur-[2px]"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.15 }}
        onClick={onClose}
      />
      <motion.div
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-label="Paleta de comandos"
        className="relative w-full max-w-[560px] overflow-hidden rounded-2xl border border-border-strong bg-surface shadow-[0_32px_80px_-20px_rgb(0_0_0/0.7)]"
        initial={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.97, y: -6 }}
        animate={reduce ? { opacity: 1 } : { opacity: 1, scale: 1, y: 0 }}
        exit={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.98 }}
        transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
      >
        <div className="flex items-center gap-3 border-b border-border px-4">
          <Search className="h-[18px] w-[18px] shrink-0 text-fg-subtle" aria-hidden />
          <input
            data-autofocus
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={onKeyDown}
            placeholder="Busca tickets o escribe un comando…"
            className="h-14 w-full bg-transparent text-[15px] text-fg placeholder:text-fg-subtle focus:outline-none"
            role="combobox"
            aria-expanded="true"
            aria-controls={listId}
            aria-activedescendant={commands[active] ? `${listId}-${active}` : undefined}
            aria-autocomplete="list"
          />
          <Kbd>Esc</Kbd>
        </div>
        <div ref={listRef} id={listId} role="listbox" aria-label="Resultados" className="max-h-[min(420px,55vh)] overflow-y-auto p-2">
          {commands.length === 0 && (
            <p className="px-3 py-10 text-center text-[13px] text-fg-muted">
              Nada coincide con “{query}”.
            </p>
          )}
          {groups.map(({ g, items }) => (
            <div key={g} role="presentation" className="mb-1 last:mb-0">
              <div className="px-2.5 pb-1 pt-2 text-[11.5px] font-medium text-fg-subtle">{g}</div>
              {items.map(({ c, i }) => {
                const Icon = c.icon;
                const selected = i === active;
                return (
                  <div
                    key={c.id}
                    id={`${listId}-${i}`}
                    data-index={i}
                    role="option"
                    aria-selected={selected}
                    onMouseMove={() => setActive(i)}
                    onClick={c.run}
                    className={cn(
                      'flex cursor-pointer items-center gap-3 rounded-lg px-2.5 py-2 text-[13.5px]',
                      selected ? 'bg-surface-3 text-fg' : 'text-fg-muted',
                    )}
                  >
                    {c.ticket ? (
                      <>
                        <StatusDot estado={c.ticket.estado} className="mx-1" />
                        <span className="font-mono text-[12px] text-fg-subtle">{ticketCode(c.ticket.id)}</span>
                        <span className="min-w-0 flex-1 truncate">{c.label}</span>
                        <EstadoBadge estado={c.ticket.estado} className="hidden sm:inline-flex" />
                      </>
                    ) : (
                      <>
                        {Icon && <Icon className={cn('h-4 w-4 shrink-0', selected ? 'text-accent' : 'text-fg-subtle')} aria-hidden />}
                        <span className="flex-1 truncate">{c.label}</span>
                      </>
                    )}
                    {selected && <CornerDownLeft className="h-3.5 w-3.5 shrink-0 text-fg-subtle" aria-hidden />}
                  </div>
                );
              })}
            </div>
          ))}
        </div>
        <div className="flex items-center gap-4 border-t border-border bg-surface-2/50 px-4 py-2 text-[12px] text-fg-subtle">
          <span className="flex items-center gap-1.5"><Kbd>↑</Kbd><Kbd>↓</Kbd> navegar</span>
          <span className="flex items-center gap-1.5"><Kbd>↵</Kbd> abrir</span>
        </div>
      </motion.div>
    </div>
  );
};

export const CommandPalette: React.FC<{ open: boolean; onClose: () => void }> = ({ open, onClose }) =>
  createPortal(<AnimatePresence>{open && <Palette key="palette" onClose={onClose} />}</AnimatePresence>, document.body);
