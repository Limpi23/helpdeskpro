import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useId, useState } from 'react';
import { AlertTriangle, Check, Monitor, MonitorUp, MousePointer2, ShieldCheck, Ticket, X } from 'lucide-react';
import { useRemoteSession } from './RemoteSessionProvider';
import { InitialAvatar, Switch, cx } from './parts';
import { panicShortcutLabel } from '../../services/remote';

const RING_R = 22;
const RING_C = 2 * Math.PI * RING_R;
const DEFAULT_WINDOW_S = 60;

export function IncomingRequestDialog() {
  const {
    incoming,
    acceptIncoming,
    rejectIncoming,
    isNative,
    displays,
    permissions,
    requestPermissions,
    refreshPermissions,
  } = useRemoteSession();
  const [allowControl, setAllowControl] = useState(true);
  const [displayId, setDisplayId] = useState<number | undefined>(undefined);
  const [now, setNow] = useState(Date.now());
  const [busy, setBusy] = useState(false);
  const toggleId = useId();

  useEffect(() => {
    if (!incoming) return;
    setAllowControl(isNative);
    setDisplayId(undefined);
    setBusy(false);
    const t = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(t);
  }, [incoming, isNative]);

  useEffect(() => {
    if (!displayId && displays.length) setDisplayId((displays.find((d) => d.isPrimary) ?? displays[0]).id);
  }, [displays, displayId]);

  const expiresAt = incoming ? new Date(incoming.expiresAt).getTime() : 0;
  const remainingMs = Math.max(0, expiresAt - now);
  const remaining = Math.ceil(remainingMs / 1000);
  const progress = Math.min(1, remainingMs / (DEFAULT_WINDOW_S * 1000));

  useEffect(() => {
    if (!incoming || !expiresAt) return;
    if (remainingMs <= 0) void rejectIncoming();
  }, [incoming, expiresAt, remainingMs, rejectIncoming]);

  useEffect(() => {
    if (!incoming) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') void rejectIncoming();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [incoming, rejectIncoming]);

  const isMac = permissions?.platform === 'macos';
  const missingScreen = isMac && permissions?.screenRecording === 'denied';
  const missingInput = isMac && allowControl && permissions?.accessibility === 'denied';

  const onAccept = async () => {
    setBusy(true);
    await acceptIncoming({ allowControl: allowControl && isNative, displayId });
  };

  return (
    <AnimatePresence>
      {incoming && (
        <motion.div
          key={incoming.sessionId}
          className="fixed inset-0 z-[80] flex items-center justify-center bg-bg/70 p-4 backdrop-blur-md"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          role="presentation"
        >
          <motion.div
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="remote-incoming-title"
            aria-describedby="remote-incoming-desc"
            className="relative w-full max-w-md overflow-hidden rounded-2xl border border-border bg-surface shadow-card"
            initial={{ opacity: 0, y: 16, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.98 }}
            transition={{ type: 'spring', stiffness: 380, damping: 30 }}
          >
            <div className="pointer-events-none absolute inset-x-0 top-0 h-32 bg-gradient-to-b from-accent/15 to-transparent" />

            <div className="relative flex items-start gap-4 p-6 pb-4">
              <div className="relative">
                <InitialAvatar name={incoming.viewer.name} src={incoming.viewer.avatar} size={52} />
                <span className="absolute -bottom-1 -right-1 flex h-6 w-6 items-center justify-center rounded-full border-2 border-surface bg-accent text-accent-fg">
                  <MonitorUp className="h-3 w-3" aria-hidden />
                </span>
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-xs font-medium uppercase tracking-wider text-accent">Solicitud de acceso remoto</p>
                <h2 id="remote-incoming-title" className="mt-1 text-lg font-semibold leading-tight text-fg">
                  {incoming.viewer.name} quiere ver tu pantalla
                </h2>
                <p className="mt-1.5 flex items-center gap-1.5 truncate text-sm text-fg-muted">
                  <Ticket className="h-3.5 w-3.5 shrink-0" aria-hidden />
                  <span className="truncate">{incoming.ticketTitulo}</span>
                </p>
              </div>
              <div className="relative h-14 w-14 shrink-0" aria-label={`Expira en ${remaining} segundos`}>
                <svg viewBox="0 0 52 52" className="h-14 w-14 -rotate-90">
                  <circle cx="26" cy="26" r={RING_R} className="fill-none stroke-surface-3" strokeWidth="4" />
                  <circle
                    cx="26"
                    cy="26"
                    r={RING_R}
                    className={cx('fill-none transition-[stroke-dashoffset] duration-300', remaining <= 10 ? 'stroke-danger' : 'stroke-accent')}
                    strokeWidth="4"
                    strokeLinecap="round"
                    strokeDasharray={RING_C}
                    strokeDashoffset={RING_C * (1 - progress)}
                  />
                </svg>
                <span
                  className={cx(
                    'absolute inset-0 flex items-center justify-center font-mono text-sm font-semibold tabular-nums',
                    remaining <= 10 ? 'text-danger' : 'text-fg',
                  )}
                >
                  {remaining}
                </span>
              </div>
            </div>

            <div id="remote-incoming-desc" className="relative space-y-3 px-6">
              <div className="rounded-xl border border-border bg-surface-2 p-4">
                <div className="flex items-center gap-3">
                  <MousePointer2 className="h-4 w-4 shrink-0 text-fg-muted" aria-hidden />
                  <label htmlFor={toggleId} className="flex-1 text-sm font-medium text-fg">
                    Permitir control del mouse y teclado
                  </label>
                  <Switch
                    id={toggleId}
                    checked={allowControl && isNative}
                    onChange={setAllowControl}
                    disabled={!isNative}
                    label="Permitir control del mouse y teclado"
                  />
                </div>
                <p className="mt-2 pl-7 text-xs text-fg-muted">
                  {isNative
                    ? allowControl
                      ? 'El técnico podrá mover el puntero y escribir. Puedes quitar el control en cualquier momento.'
                      : 'Solo verá tu pantalla, sin poder interactuar.'
                    : 'El control remoto requiere la aplicación de escritorio. En el navegador solo se comparte la vista.'}
                </p>
              </div>

              {displays.length > 1 && (
                <div className="rounded-xl border border-border bg-surface-2 p-4">
                  <p className="mb-2 flex items-center gap-2 text-sm font-medium text-fg">
                    <Monitor className="h-4 w-4 text-fg-muted" aria-hidden /> Pantalla a compartir
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    {displays.map((d) => (
                      <button
                        key={d.id}
                        type="button"
                        onClick={() => setDisplayId(d.id)}
                        className={cx(
                          'rounded-lg border px-3 py-2 text-left text-xs transition-colors',
                          displayId === d.id
                            ? 'border-accent bg-accent/10 text-fg'
                            : 'border-border bg-surface text-fg-muted hover:border-border-strong',
                        )}
                      >
                        <span className="block truncate font-medium">{d.name}</span>
                        <span className="font-mono text-fg-subtle">
                          {Math.round(d.width * d.scaleFactor)}×{Math.round(d.height * d.scaleFactor)}
                          {d.isPrimary ? ' · principal' : ''}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {(missingScreen || missingInput) && (
                <div className="flex gap-3 rounded-xl border border-warning/30 bg-warning/10 p-3 text-xs text-warning">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
                  <div className="space-y-1.5">
                    <p className="font-medium">macOS necesita permisos adicionales</p>
                    <ul className="list-inside list-disc text-warning/90">
                      {missingScreen && <li>Grabación de pantalla (para compartir)</li>}
                      {missingInput && <li>Accesibilidad (para el control remoto)</li>}
                    </ul>
                    <div className="flex gap-3 pt-0.5">
                      <button type="button" className="font-semibold underline-offset-2 hover:underline" onClick={() => void requestPermissions()}>
                        Conceder permisos
                      </button>
                      <button type="button" className="underline-offset-2 hover:underline" onClick={() => void refreshPermissions()}>
                        Volver a comprobar
                      </button>
                    </div>
                  </div>
                </div>
              )}

              <p className="flex items-center gap-2 text-xs text-fg-subtle">
                <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-success" aria-hidden />
                Conexión cifrada de extremo a extremo. Pulsa{' '}
                <kbd className="rounded border border-border bg-surface-2 px-1 font-mono text-[10px] text-fg-muted">
                  {panicShortcutLabel()}
                </kbd>{' '}
                para cortar al instante.
              </p>
            </div>

            <div className="relative mt-5 flex gap-3 border-t border-border bg-surface-2/50 p-4">
              <button
                type="button"
                onClick={() => void rejectIncoming()}
                disabled={busy}
                className="inline-flex h-10 flex-1 items-center justify-center gap-2 rounded-xl border border-border bg-surface text-sm font-medium text-fg transition-colors hover:border-danger/40 hover:text-danger focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-danger/50 disabled:opacity-50"
              >
                <X className="h-4 w-4" aria-hidden /> Rechazar
              </button>
              <button
                type="button"
                onClick={() => void onAccept()}
                disabled={busy}
                autoFocus
                className="inline-flex h-10 flex-1 items-center justify-center gap-2 rounded-xl bg-accent text-sm font-semibold text-accent-fg shadow-glow transition-[filter] hover:brightness-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/60 focus-visible:ring-offset-2 focus-visible:ring-offset-surface disabled:opacity-60"
              >
                <Check className="h-4 w-4" aria-hidden /> Aceptar
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
