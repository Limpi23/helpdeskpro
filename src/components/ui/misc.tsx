import React, { useId, useState } from 'react';
import { cn } from '../../lib/cn';

export const Skeleton: React.FC<React.HTMLAttributes<HTMLDivElement>> = ({ className, ...props }) => (
  <div className={cn('relative overflow-hidden rounded-md bg-surface-3/70', className)} aria-hidden {...props}>
    <div className="absolute inset-0 -translate-x-full bg-gradient-to-r from-transparent via-fg/[0.05] to-transparent motion-safe:animate-shimmer" />
  </div>
);

export const Kbd: React.FC<React.HTMLAttributes<HTMLElement>> = ({ className, ...props }) => (
  <kbd
    className={cn(
      'inline-flex h-5 min-w-5 items-center justify-center rounded border border-border-strong bg-surface-2 px-1 font-sans text-[11px] font-medium text-fg-muted shadow-[0_1px_0_rgb(var(--border-strong))]',
      className,
    )}
    {...props}
  />
);

export interface EmptyStateProps {
  icon?: React.ReactNode;
  title: React.ReactNode;
  description?: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
}

export const EmptyState: React.FC<EmptyStateProps> = ({ icon, title, description, action, className }) => (
  <div className={cn('flex flex-col items-center justify-center px-6 py-14 text-center', className)}>
    {icon && (
      <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-xl border border-border bg-surface-2 text-fg-muted [&>svg]:h-5 [&>svg]:w-5">
        {icon}
      </div>
    )}
    <h3 className="text-[15px] font-semibold text-fg">{title}</h3>
    {description && <p className="mt-1 max-w-sm text-[13px] text-fg-muted text-pretty">{description}</p>}
    {action && <div className="mt-5">{action}</div>}
  </div>
);

export interface TooltipProps {
  content: React.ReactNode;
  children: React.ReactElement;
  side?: 'top' | 'right' | 'bottom';
  /** When false the tooltip is not rendered (e.g. expanded sidebar). */
  enabled?: boolean;
}

/** Lightweight tooltip shown on hover and keyboard focus; wires aria-describedby. */
export const Tooltip: React.FC<TooltipProps> = ({ content, children, side = 'top', enabled = true }) => {
  const id = useId();
  const [open, setOpen] = useState(false);
  if (!enabled) return children;
  const child = React.cloneElement(children as React.ReactElement<Record<string, unknown>>, {
    'aria-describedby': open ? id : undefined,
  });
  return (
    <span
      className="relative inline-flex"
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
      onFocus={() => setOpen(true)}
      onBlur={() => setOpen(false)}
      onKeyDown={(e) => e.key === 'Escape' && setOpen(false)}
    >
      {child}
      {open && (
        <span
          role="tooltip"
          id={id}
          className={cn(
            'pointer-events-none absolute z-50 whitespace-nowrap rounded-md border border-border-strong bg-surface-3 px-2 py-1 text-[12px] font-medium text-fg shadow-[0_4px_12px_rgb(0_0_0/0.3)]',
            side === 'top' && 'bottom-full left-1/2 mb-1.5 -translate-x-1/2',
            side === 'bottom' && 'left-1/2 top-full mt-1.5 -translate-x-1/2',
            side === 'right' && 'left-full top-1/2 ml-2 -translate-y-1/2',
          )}
        >
          {content}
        </span>
      )}
    </span>
  );
};
