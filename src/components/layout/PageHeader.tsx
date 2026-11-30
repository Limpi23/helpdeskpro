import React from 'react';
import { cn } from '../../lib/cn';

export const PageHeader: React.FC<{
  title: React.ReactNode;
  description?: React.ReactNode;
  actions?: React.ReactNode;
  eyebrow?: React.ReactNode;
  className?: string;
}> = ({ title, description, actions, eyebrow, className }) => (
  <div className={cn('mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between', className)}>
    <div className="min-w-0">
      {eyebrow && <div className="mb-2">{eyebrow}</div>}
      <h1 className="text-[24px] font-semibold leading-tight tracking-[-0.025em] text-fg sm:text-[26px]">{title}</h1>
      {description && <p className="mt-1 text-[14px] text-fg-muted">{description}</p>}
    </div>
    {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
  </div>
);
