import React from 'react';
import { LogoMark } from './Logo';

export const FullScreenLoader: React.FC<{ label?: string }> = ({ label = 'Cargando…' }) => (
  <div className="flex h-screen flex-col items-center justify-center gap-4 bg-bg" role="status" aria-live="polite">
    <div className="relative">
      <LogoMark className="h-10 w-10 rounded-[11px]" />
      <span className="absolute -inset-2 rounded-2xl border border-accent/30 motion-safe:animate-ping" style={{ animationDuration: '1.8s' }} />
    </div>
    <span className="text-[13px] text-fg-muted">{label}</span>
  </div>
);
