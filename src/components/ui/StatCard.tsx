import React from 'react';
import { Link } from 'react-router-dom';
import { cn } from '../../lib/cn';
import { Skeleton } from './misc';

export interface StatCardProps {
  label: string;
  value: number | string | undefined;
  hint?: React.ReactNode;
  icon?: React.ReactNode;
  /** Tailwind text color class for the icon/indicator, e.g. 'text-info'. */
  tone?: string;
  to?: string;
  loading?: boolean;
  className?: string;
}

/** Compact metric readout. Becomes a link when `to` is set. */
export const StatCard: React.FC<StatCardProps> = ({ label, value, hint, icon, tone = 'text-fg-muted', to, loading, className }) => {
  const content = (
    <>
      <div className="flex items-center justify-between">
        <span className="text-[13px] font-medium text-fg-muted">{label}</span>
        {icon && <span className={cn('[&>svg]:h-4 [&>svg]:w-4', tone)}>{icon}</span>}
      </div>
      {loading ? (
        <Skeleton className="mt-3 h-8 w-16" />
      ) : (
        <div className="mt-2 text-[30px] font-semibold leading-none tracking-[-0.03em] text-fg tabular">{value ?? '—'}</div>
      )}
      {hint && <div className="mt-2 text-[12.5px] text-fg-subtle">{hint}</div>}
    </>
  );
  const cls = cn(
    'group block rounded-xl border border-border bg-surface px-4 py-4 transition-colors',
    to && 'hover:border-border-strong hover:bg-surface-2/60',
    className,
  );
  return to ? (
    <Link to={to} className={cls}>
      {content}
    </Link>
  ) : (
    <div className={cls}>{content}</div>
  );
};
