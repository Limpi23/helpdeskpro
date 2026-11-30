import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useState } from 'react';
import { ChevronDown, ChevronUp, Loader2, MousePointer2, MousePointerBan, Power, WifiOff } from 'lucide-react';
import { useRemoteSession } from './RemoteSessionProvider';
import { InitialAvatar, formatElapsed, cx } from './parts';
import { panicShortcutLabel } from '../../services/remote';

/** Persistent indicator shown on the HOST while its screen is being shared. */
export function HostSessionBanner() {
  const { hostSession, setHostControl, endHostSession, isNative } = useRemoteSession();
  const [now, setNow] = useState(Date.now());
  const [collapsed, setCollapsed] = useState(false);
  const [ending, setEnding] = useState(false);

  useEffect(() => {
    if (!hostSession) {
      setEnding(false);
      return;
    }
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [hostSession]);

  const s = hostSession;
  const connecting = s?.state === 'connecting' || s?.state === 'idle';
  const reconnecting = s?.state === 'reconnecting' || s?.state === 'failed';

  return (
    <AnimatePresence>
      {s && s.state !== 'ended' && (
        <motion.div
          key={s.sessionId}
          role="status"
          aria-live="polite"
          className="pointer-events-none fixed inset-x-0 top-3 z-[75] flex justify-center px-4"
          initial={{ opacity: 0, y: -24 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -24 }}
          transition={{ type: 'spring', stiffness: 420, damping: 32 }}
        >
          <motion.div
            layout
            className="pointer-events-auto flex max-w-full items-center gap-3 rounded-2xl border border-danger/30 bg-surface/95 py-2 pl-3 pr-2 shadow-card backdrop-blur-xl"
          >
            <span className="relative flex h-3 w-3 shrink-0">
              <span className={cx('h-3 w-3 rounded-full', reconnecting ? 'bg-warning' : 'animate-pulse-ring bg-danger')} />
            </span>

            <div className="flex min-w-0 items-center gap-2.5">
              {!collapsed && <InitialAvatar name={s.viewer.name} src={s.viewer.avatar} size={28} />}
              <div className="min-w-0">
                <p className="truncate text-sm font-medium text-fg">
                  {connecting ? 'Conectando con ' : reconnecting ? 'Reconectando con ' : 'Compartiendo pantalla con '}
                  <span className="font-semibold">{s.viewer.name}</span>
                </p>
                {!collapsed && (
                  <p className="truncate text-[11px] text-fg-subtle">
                    Pulsa{' '}
                    <kbd className="rounded border border-border bg-surface-2 px-1 font-mono text-[10px] text-fg-muted">
                      {panicShortcutLabel()}
                    </kbd>{' '}
                    para terminar al instante
                  </p>
                )}
              </div>
            </div>

            <span className="flex items-center gap-1 rounded-lg bg-surface-2 px-2 py-1 font-mono text-xs tabular-nums text-fg-muted">
              {connecting ? (
                <Loader2 className="h-3 w-3 animate-spin" aria-hidden />
              ) : reconnecting ? (
                <WifiOff className="h-3 w-3 text-warning" aria-hidden />
              ) : null}
              {formatElapsed(now - s.startedAt)}
            </span>

            {isNative && (
              <button
                type="button"
                onClick={() => void setHostControl(!s.allowControl)}
                title={s.allowControl ? 'Quitar el control al técnico' : 'Permitir control al técnico'}
                aria-pressed={s.allowControl}
                className={cx(
                  'inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium transition-colors',
                  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/50',
                  s.allowControl
                    ? 'border-accent/40 bg-accent/10 text-accent hover:bg-accent/20'
                    : 'border-border bg-surface-2 text-fg-muted hover:text-fg',
                )}
              >
                {s.allowControl ? (
                  <MousePointer2 className="h-3.5 w-3.5" aria-hidden />
                ) : (
                  <MousePointerBan className="h-3.5 w-3.5" aria-hidden />
                )}
                {!collapsed && (s.allowControl ? 'Control activo' : 'Solo vista')}
              </button>
            )}

            <button
              type="button"
              disabled={ending}
              onClick={() => {
                setEnding(true);
                void endHostSession();
              }}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-danger px-3 text-xs font-semibold text-white transition-[filter] hover:brightness-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-danger/50 disabled:opacity-60"
            >
              <Power className="h-3.5 w-3.5" aria-hidden />
              Terminar
            </button>

            <button
              type="button"
              onClick={() => setCollapsed((c) => !c)}
              aria-label={collapsed ? 'Expandir indicador' : 'Contraer indicador'}
              className="inline-flex h-8 w-6 items-center justify-center rounded-lg text-fg-subtle hover:text-fg"
            >
              {collapsed ? <ChevronDown className="h-4 w-4" /> : <ChevronUp className="h-4 w-4" />}
            </button>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
