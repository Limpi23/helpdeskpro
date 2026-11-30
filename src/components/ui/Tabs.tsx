import React, { useId, useRef } from 'react';
import { motion } from 'motion/react';
import { cn } from '../../lib/cn';

export interface TabItem<T extends string> {
  value: T;
  label: React.ReactNode;
  count?: number;
}

export interface TabsProps<T extends string> {
  items: TabItem<T>[];
  value: T;
  onChange: (value: T) => void;
  label: string;
  className?: string;
  /** Optional id prefix to link with tabpanels via `${idBase}-panel`. */
  controls?: string;
}

/** Segmented tablist with roving focus (←/→/Home/End) and a sliding indicator. */
export function Tabs<T extends string>({ items, value, onChange, label, className, controls }: TabsProps<T>) {
  const group = useId();
  const refs = useRef<(HTMLButtonElement | null)[]>([]);

  const onKeyDown = (e: React.KeyboardEvent, index: number) => {
    let next = -1;
    if (e.key === 'ArrowRight') next = (index + 1) % items.length;
    else if (e.key === 'ArrowLeft') next = (index - 1 + items.length) % items.length;
    else if (e.key === 'Home') next = 0;
    else if (e.key === 'End') next = items.length - 1;
    if (next >= 0) {
      e.preventDefault();
      refs.current[next]?.focus();
      onChange(items[next].value);
    }
  };

  return (
    <div role="tablist" aria-label={label} className={cn('inline-flex items-center gap-0.5 rounded-lg bg-surface-2 p-0.5', className)}>
      {items.map((item, i) => {
        const selected = item.value === value;
        return (
          <button
            key={item.value}
            ref={(el) => {
              refs.current[i] = el;
            }}
            role="tab"
            type="button"
            aria-selected={selected}
            aria-controls={controls}
            tabIndex={selected ? 0 : -1}
            onClick={() => onChange(item.value)}
            onKeyDown={(e) => onKeyDown(e, i)}
            className={cn(
              'relative inline-flex h-8 items-center gap-1.5 rounded-md px-3 text-[13px] font-medium transition-colors',
              selected ? 'text-fg' : 'text-fg-subtle hover:text-fg-muted',
            )}
          >
            {selected && (
              <motion.span
                layoutId={`tab-${group}`}
                className="absolute inset-0 rounded-md bg-surface-3 shadow-[0_1px_2px_rgb(0_0_0/0.25),inset_0_1px_0_rgb(255_255_255/0.04)]"
                transition={{ type: 'spring', stiffness: 500, damping: 40 }}
              />
            )}
            <span className="relative">{item.label}</span>
            {typeof item.count === 'number' && (
              <span className={cn('relative tabular text-[11.5px]', selected ? 'text-fg-muted' : 'text-fg-subtle')}>{item.count}</span>
            )}
          </button>
        );
      })}
    </div>
  );
}
