import React from 'react';
import { cn } from '../../lib/cn';
import { ESTADO_LABEL, PRIORIDAD_LABEL, PRIORIDAD_LEVEL, type Estado, type Prioridad } from '../../lib/ticketMeta';

export type BadgeTone = 'neutral' | 'accent' | 'success' | 'warning' | 'danger' | 'info';

const tones: Record<BadgeTone, string> = {
  neutral: 'bg-surface-3 text-fg-muted',
  accent: 'bg-accent-soft/15 text-accent',
  success: 'bg-success/10 text-success',
  warning: 'bg-warning/10 text-warning',
  danger: 'bg-danger/10 text-danger',
  info: 'bg-info/10 text-info',
};

export interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  tone?: BadgeTone;
}

export const Badge: React.FC<BadgeProps> = ({ tone = 'neutral', className, ...props }) => (
  <span
    className={cn(
      'inline-flex h-[22px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md px-2 text-[12px] font-medium leading-none',
      tones[tone],
      className,
    )}
    {...props}
  />
);

export const ESTADO_TONE: Record<Estado, BadgeTone> = {
  abierto: 'info',
  en_progreso: 'warning',
  resuelto: 'success',
  cerrado: 'neutral',
};

const dotColor: Record<BadgeTone, string> = {
  neutral: 'bg-fg-subtle',
  accent: 'bg-accent',
  success: 'bg-success',
  warning: 'bg-warning',
  danger: 'bg-danger',
  info: 'bg-info',
};

/** Signal lamp: the status color as a small dot. `live` adds a slow pulse. */
export const StatusDot: React.FC<{ estado: Estado; className?: string }> = ({ estado, className }) => {
  const tone = ESTADO_TONE[estado];
  const live = estado === 'abierto' || estado === 'en_progreso';
  return (
    <span className={cn('relative inline-flex h-2 w-2 shrink-0', className)} aria-hidden>
      {live && <span className={cn('absolute inset-0 rounded-full opacity-60 motion-safe:animate-ping', dotColor[tone])} style={{ animationDuration: '2.4s' }} />}
      <span className={cn('relative h-2 w-2 rounded-full', dotColor[tone])} />
    </span>
  );
};

export const EstadoBadge: React.FC<{ estado: Estado; className?: string }> = ({ estado, className }) => (
  <Badge tone={ESTADO_TONE[estado]} className={className}>
    <StatusDot estado={estado} />
    {ESTADO_LABEL[estado] ?? estado}
  </Badge>
);

const PRIORIDAD_COLOR: Record<Prioridad, string> = {
  baja: 'text-fg-subtle',
  media: 'text-info',
  alta: 'text-warning',
  critica: 'text-danger',
};

/** Four-bar signal meter: priority as signal strength. */
export const PriorityMeter: React.FC<{ prioridad: Prioridad; className?: string }> = ({ prioridad, className }) => {
  const level = PRIORIDAD_LEVEL[prioridad] ?? 1;
  return (
    <span className={cn('inline-flex h-3 items-end gap-[2px]', PRIORIDAD_COLOR[prioridad], className)} aria-hidden>
      {[1, 2, 3, 4].map((i) => (
        <span
          key={i}
          className={cn('w-[3px] rounded-[1px]', i <= level ? 'bg-current' : 'bg-border-strong')}
          style={{ height: `${3 + i * 2.25}px` }}
        />
      ))}
    </span>
  );
};

export const PrioridadBadge: React.FC<{ prioridad: Prioridad; className?: string; bare?: boolean }> = ({ prioridad, className, bare }) => (
  <span
    className={cn(
      'inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap text-[12px] font-medium',
      !bare && 'h-[22px] rounded-md bg-surface-3 px-2',
      prioridad === 'critica' ? 'text-danger' : 'text-fg-muted',
      className,
    )}
  >
    <PriorityMeter prioridad={prioridad} />
    {PRIORIDAD_LABEL[prioridad] ?? prioridad}
  </span>
);
