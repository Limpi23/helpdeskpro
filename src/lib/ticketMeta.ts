import type { LucideIcon } from 'lucide-react';
import { Cpu, Globe, CircleQuestionMark, MonitorSmartphone, Wrench } from 'lucide-react';
import type { Ticket, User } from '../types';

export type Estado = Ticket['estado'];
export type Prioridad = Ticket['prioridad'];
export type Categoria = Ticket['categoria'];

export const ESTADOS: Estado[] = ['abierto', 'en_progreso', 'resuelto', 'cerrado'];
export const PRIORIDADES: Prioridad[] = ['baja', 'media', 'alta', 'critica'];
export const CATEGORIAS: Categoria[] = ['tecnico', 'software', 'hardware', 'red', 'otro'];

export const ESTADO_LABEL: Record<Estado, string> = {
  abierto: 'Abierto',
  en_progreso: 'En progreso',
  resuelto: 'Resuelto',
  cerrado: 'Cerrado',
};

export const PRIORIDAD_LABEL: Record<Prioridad, string> = {
  baja: 'Baja',
  media: 'Media',
  alta: 'Alta',
  critica: 'Crítica',
};

export const PRIORIDAD_LEVEL: Record<Prioridad, number> = { baja: 1, media: 2, alta: 3, critica: 4 };

export const PRIORIDAD_HINT: Record<Prioridad, string> = {
  baja: 'Puede esperar unos días',
  media: 'Resolver en 1–2 días',
  alta: 'Resolver dentro del día',
  critica: 'Bloquea el trabajo ahora',
};

export const CATEGORIA_META: Record<Categoria, { label: string; hint: string; icon: LucideIcon }> = {
  tecnico: { label: 'Soporte técnico', hint: 'Configuración, accesos, dudas', icon: Wrench },
  software: { label: 'Software', hint: 'Aplicaciones, errores, licencias', icon: Cpu },
  hardware: { label: 'Hardware', hint: 'Equipos, periféricos, impresoras', icon: MonitorSmartphone },
  red: { label: 'Red', hint: 'Internet, VPN, Wi‑Fi', icon: Globe },
  otro: { label: 'Otro', hint: 'Cualquier otra solicitud', icon: CircleQuestionMark },
};

export const ROLE_LABEL: Record<User['role'], string> = {
  admin: 'Administrador',
  operador: 'Operador',
  cliente: 'Cliente',
};

/** Short, human-scannable ticket code derived from the id. */
export function ticketCode(id: string): string {
  const clean = String(id).replace(/[^a-zA-Z0-9]/g, '');
  return `#${clean.slice(-5).toUpperCase()}`;
}

const rtf = new Intl.RelativeTimeFormat('es', { numeric: 'auto' });

export function relativeTime(date: string | Date): string {
  const d = new Date(date).getTime();
  if (Number.isNaN(d)) return '';
  const diff = (d - Date.now()) / 1000;
  const abs = Math.abs(diff);
  if (abs < 45) return 'justo ahora';
  if (abs < 3600) return rtf.format(Math.round(diff / 60), 'minute');
  if (abs < 86400) return rtf.format(Math.round(diff / 3600), 'hour');
  if (abs < 86400 * 7) return rtf.format(Math.round(diff / 86400), 'day');
  return formatDate(date);
}

export function formatDate(date: string | Date): string {
  return new Date(date).toLocaleDateString('es-ES', { day: 'numeric', month: 'short', year: 'numeric' });
}

export function formatDateTime(date: string | Date): string {
  return new Date(date).toLocaleString('es-ES', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatTime(date: string | Date): string {
  return new Date(date).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });
}

/** Extract a readable error message from an axios/fetch error. */
export function errorMessage(error: unknown, fallback: string): string {
  const e = error as { response?: { data?: { message?: string | string[] } }; message?: string };
  const msg = e?.response?.data?.message;
  if (Array.isArray(msg)) return msg.join('. ');
  if (typeof msg === 'string' && msg) return msg;
  return fallback;
}
