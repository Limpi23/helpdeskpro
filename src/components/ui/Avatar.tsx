import React, { useState } from 'react';
import { cn } from '../../lib/cn';

const sizes = {
  xs: 'h-5 w-5 text-[9px]',
  sm: 'h-7 w-7 text-[11px]',
  md: 'h-9 w-9 text-[13px]',
  lg: 'h-12 w-12 text-base',
} as const;

// Deterministic hue per name so each person keeps their color.
function hueFor(name: string) {
  let h = 0;
  for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) % 360;
  return h;
}

function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  return ((parts[0][0] ?? '') + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase();
}

export interface AvatarProps {
  name?: string | null;
  src?: string | null;
  size?: keyof typeof sizes;
  className?: string;
}

export const Avatar: React.FC<AvatarProps> = ({ name, src, size = 'md', className }) => {
  const [failed, setFailed] = useState(false);
  const label = name || 'Usuario';
  const hue = hueFor(label);
  return (
    <span
      className={cn('relative inline-flex shrink-0 select-none items-center justify-center overflow-hidden rounded-full font-semibold', sizes[size], className)}
      style={{ background: `hsl(${hue} 35% 28%)`, color: `hsl(${hue} 70% 88%)` }}
      title={label}
    >
      {src && !failed ? (
        <img src={src} alt="" className="h-full w-full object-cover" referrerPolicy="no-referrer" onError={() => setFailed(true)} />
      ) : (
        <span aria-hidden>{initials(label)}</span>
      )}
      <span className="sr-only">{label}</span>
    </span>
  );
};
