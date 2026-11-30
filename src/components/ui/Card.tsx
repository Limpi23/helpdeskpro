import React from 'react';
import { cn } from '../../lib/cn';

export const Card = React.forwardRef<HTMLDivElement, React.HTMLAttributes<HTMLDivElement>>(
  ({ className, ...props }, ref) => (
    <div ref={ref} className={cn('rounded-xl border border-border bg-surface', className)} {...props} />
  ),
);
Card.displayName = 'Card';

export const CardHeader: React.FC<
  React.HTMLAttributes<HTMLDivElement> & { title?: React.ReactNode; description?: React.ReactNode; action?: React.ReactNode }
> = ({ title, description, action, className, children, ...props }) => (
  <div className={cn('flex items-start justify-between gap-4 px-5 pb-3 pt-4', className)} {...props}>
    <div className="min-w-0">
      {title && <h2 className="text-[15px] font-semibold tracking-[-0.01em] text-fg">{title}</h2>}
      {description && <p className="mt-0.5 text-[13px] text-fg-muted">{description}</p>}
      {children}
    </div>
    {action && <div className="shrink-0">{action}</div>}
  </div>
);

export const CardBody: React.FC<React.HTMLAttributes<HTMLDivElement>> = ({ className, ...props }) => (
  <div className={cn('px-5 pb-5', className)} {...props} />
);
