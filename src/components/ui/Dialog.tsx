import React, { useEffect, useId } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { X } from 'lucide-react';
import { cn } from '../../lib/cn';
import { useFocusTrap } from '../../hooks/useFocusTrap';

interface BaseOverlayProps {
  open: boolean;
  onClose: () => void;
  title: React.ReactNode;
  description?: React.ReactNode;
  children?: React.ReactNode;
  footer?: React.ReactNode;
  className?: string;
  /** Hide the visual title (still announced to screen readers). */
  hideTitle?: boolean;
}

function useScrollLock(active: boolean) {
  useEffect(() => {
    if (!active) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  }, [active]);
}

const Backdrop: React.FC<{ onClick: () => void }> = ({ onClick }) => (
  <motion.div
    className="fixed inset-0 bg-[rgb(0_0_0/0.55)] backdrop-blur-[2px]"
    initial={{ opacity: 0 }}
    animate={{ opacity: 1 }}
    exit={{ opacity: 0 }}
    transition={{ duration: 0.18 }}
    onClick={onClick}
    aria-hidden
  />
);

const DialogPanel: React.FC<BaseOverlayProps & { size: 'sm' | 'md' | 'lg' }> = ({
  onClose, title, description, children, footer, className, size, hideTitle,
}) => {
  const ref = useFocusTrap<HTMLDivElement>(true, onClose);
  const reduce = useReducedMotion();
  const titleId = useId();
  const descId = useId();
  useScrollLock(true);
  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center px-4 pt-[12vh]">
      <Backdrop onClick={onClose} />
      <motion.div
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={description ? descId : undefined}
        tabIndex={-1}
        className={cn(
          'relative w-full rounded-2xl border border-border-strong bg-surface shadow-[0_24px_64px_-16px_rgb(0_0_0/0.6)]',
          size === 'sm' && 'max-w-sm',
          size === 'md' && 'max-w-lg',
          size === 'lg' && 'max-w-2xl',
          className,
        )}
        initial={reduce ? { opacity: 0 } : { opacity: 0, y: 8, scale: 0.98 }}
        animate={reduce ? { opacity: 1 } : { opacity: 1, y: 0, scale: 1 }}
        exit={reduce ? { opacity: 0 } : { opacity: 0, y: 4, scale: 0.985 }}
        transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
      >
        <div className={cn('flex items-start justify-between gap-4 px-6 pt-5', hideTitle && 'sr-only')}>
          <div>
            <h2 id={titleId} className="text-[16px] font-semibold tracking-[-0.01em] text-fg">{title}</h2>
            {description && <p id={descId} className="mt-1 text-[13px] text-fg-muted">{description}</p>}
          </div>
          <button
            onClick={onClose}
            className="-mr-2 -mt-1 rounded-md p-1.5 text-fg-subtle transition-colors hover:bg-surface-2 hover:text-fg"
            aria-label="Cerrar"
            data-focus-skip
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        {children && <div className={cn('px-6', hideTitle ? 'py-5' : 'pb-5 pt-4')}>{children}</div>}
        {footer && <div className="flex justify-end gap-2 rounded-b-2xl border-t border-border bg-surface-2/50 px-6 py-3.5">{footer}</div>}
      </motion.div>
    </div>
  );
};

export interface DialogProps extends BaseOverlayProps {
  size?: 'sm' | 'md' | 'lg';
}

/** Accessible modal dialog: focus trap, Esc to close, restores focus. */
export const Dialog: React.FC<DialogProps> = ({ open, size = 'md', ...rest }) =>
  createPortal(<AnimatePresence>{open && <DialogPanel key="dialog" open size={size} {...rest} />}</AnimatePresence>, document.body);

const SheetPanel: React.FC<BaseOverlayProps & { side: 'left' | 'right' }> = ({
  onClose, title, description, children, footer, className, side, hideTitle,
}) => {
  const ref = useFocusTrap<HTMLDivElement>(true, onClose);
  const reduce = useReducedMotion();
  const titleId = useId();
  useScrollLock(true);
  const offset = side === 'left' ? '-100%' : '100%';
  return (
    <div className="fixed inset-0 z-50">
      <Backdrop onClick={onClose} />
      <motion.div
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className={cn(
          'absolute top-0 flex h-full w-[min(88vw,320px)] flex-col border-border-strong bg-surface shadow-[0_0_64px_rgb(0_0_0/0.5)]',
          side === 'left' ? 'left-0 border-r' : 'right-0 border-l',
          className,
        )}
        initial={reduce ? { opacity: 0 } : { x: offset }}
        animate={reduce ? { opacity: 1 } : { x: 0 }}
        exit={reduce ? { opacity: 0 } : { x: offset }}
        transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
      >
        <div className={cn('flex items-center justify-between px-4 py-3', hideTitle && 'sr-only')}>
          <div>
            <h2 id={titleId} className="text-[15px] font-semibold text-fg">{title}</h2>
            {description && <p className="text-[13px] text-fg-muted">{description}</p>}
          </div>
          <button onClick={onClose} className="rounded-md p-1.5 text-fg-subtle hover:bg-surface-2 hover:text-fg" aria-label="Cerrar" data-focus-skip>
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto">{children}</div>
        {footer && <div className="border-t border-border p-4">{footer}</div>}
      </motion.div>
    </div>
  );
};

export interface SheetProps extends BaseOverlayProps {
  side?: 'left' | 'right';
}

/** Slide-over panel with the same accessibility guarantees as Dialog. */
export const Sheet: React.FC<SheetProps> = ({ open, side = 'right', ...rest }) =>
  createPortal(<AnimatePresence>{open && <SheetPanel key="sheet" open side={side} {...rest} />}</AnimatePresence>, document.body);
