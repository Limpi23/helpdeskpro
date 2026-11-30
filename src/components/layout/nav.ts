import type { LucideIcon } from 'lucide-react';
import { ChartColumn, Inbox, LayoutDashboard, Ticket, TicketPlus, Users } from 'lucide-react';
import type { User } from '../../types';

export interface NavItem {
  label: string;
  href: string;
  icon: LucideIcon;
  roles: User['role'][];
  /** Match only the exact path (avoid /tickets lighting up on /tickets/new). */
  exact?: boolean;
  section: 'trabajo' | 'admin';
}

export const NAV_ITEMS: NavItem[] = [
  { label: 'Panel', href: '/dashboard', icon: LayoutDashboard, roles: ['admin', 'operador', 'cliente'], section: 'trabajo' },
  { label: 'Tickets', href: '/tickets', icon: Ticket, roles: ['admin', 'operador', 'cliente'], section: 'trabajo' },
  { label: 'Nuevo ticket', href: '/tickets/new', icon: TicketPlus, roles: ['cliente'], exact: true, section: 'trabajo' },
  { label: 'Todos los tickets', href: '/admin/tickets', icon: Inbox, roles: ['admin', 'operador'], section: 'admin' },
  { label: 'Usuarios', href: '/admin/users', icon: Users, roles: ['admin'], section: 'admin' },
  { label: 'Reportes', href: '/admin/reports', icon: ChartColumn, roles: ['admin', 'operador'], section: 'admin' },
];

export function navForRole(role?: User['role']) {
  if (!role) return [];
  return NAV_ITEMS.filter((item) => item.roles.includes(role));
}

export function isNavActive(item: NavItem, pathname: string) {
  if (item.exact) return pathname === item.href;
  if (item.href === '/tickets') {
    return pathname === '/tickets' || (/^\/tickets\/[^/]+$/.test(pathname) && pathname !== '/tickets/new');
  }
  return pathname === item.href || pathname.startsWith(item.href + '/');
}
