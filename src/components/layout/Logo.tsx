import React from 'react';
import { cn } from '../../lib/cn';

/** AppDesk mark: a desk-lamp signal — a square with a lit corner. */
export const LogoMark: React.FC<{ className?: string }> = ({ className }) => (
  <span className={cn('relative inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[9px] bg-fg text-bg', className)} aria-hidden>
    <svg viewBox="0 0 24 24" className="h-[18px] w-[18px]" fill="none">
      <path d="M5 18V9.5A4.5 4.5 0 0 1 9.5 5H18" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
      <path d="M10 18v-3.5a4.5 4.5 0 0 1 4.5-4.5H18" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
    </svg>
    <span className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full border-2 border-surface bg-accent" />
  </span>
);

export const Wordmark: React.FC<{ className?: string }> = ({ className }) => (
  <span className={cn('text-[15px] font-semibold tracking-[-0.02em] text-fg', className)}>
    AppDesk
  </span>
);
