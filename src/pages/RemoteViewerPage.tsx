import { AnimatePresence, motion } from 'motion/react';
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  ClipboardPaste,
  Eye,
  Gauge,
  Keyboard,
  Loader2,
  Maximize,
  Maximize2,
  Minimize,
  MonitorOff,
  MousePointer2,
  Power,
  Radio,
  Scan,
  Send,
  Type,
  WifiOff,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { useRemoteSession } from '../components/RemoteControl/RemoteSessionProvider';
import { Pill, cx } from '../components/RemoteControl/parts';
import { useRemoteViewer } from '../hooks/useRemoteViewer';
import { endReasonLabel, type MouseButtonName, type PeerState } from '../services/remote';

type ScaleMode = 'fit' | 'actual';

const mountTokens = new Map<string, number>();

const BUTTONS: Record<number, MouseButtonName> = { 0: 'left', 1: 'middle', 2: 'right' };

const STATE_LABEL: Record<PeerState, string> = {
  idle: 'Preparando',
  connecting: 'Conectando',
  connected: 'Conectado',
  reconnecting: 'Reconectando',
  failed: 'Sin conexión',
  ended: 'Finalizada',
};

export default function RemoteViewerPage() {
  const { sessionId } = useParams<{ sessionId: string }>();
  const navigate = useNavigate();
  const { endViewerSession } = useRemoteSession();
  const { session, state } = useRemoteViewer(sessionId);

  const rootRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const [mode, setMode] = useState<ScaleMode>('fit');
  const [stageSize, setStageSize] = useState({ w: 0, h: 0 });
  const [videoSize, setVideoSize] = useState({ w: 0, h: 0 });
  const [focused, setFocused] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const [textOpen, setTextOpen] = useState(false);
  const heldKeys = useRef(new Map<string, string>());
  const pendingMove = useRef<{ x: number; y: number } | null>(null);
  const rafRef = useRef<number | null>(null);

  const canControl = !!state?.allowControl && !!state?.channelOpen && state.state !== 'ended';
  const ticketPath = state?.ticketId ? `/tickets/${state.ticketId}` : '/tickets';

  // Leaving the viewer ends the session (deferred so StrictMode's remount doesn't kill it).
  useEffect(() => {
    if (!sessionId) return;
    const token = (mountTokens.get(sessionId) ?? 0) + 1;
    mountTokens.set(sessionId, token);
    return () => {
      setTimeout(() => {
        if (mountTokens.get(sessionId) === token) {
          mountTokens.delete(sessionId);
          void endViewerSession(sessionId);
        }
      }, 300);
    };
  }, [sessionId, endViewerSession]);

  // ── Media binding ──
  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    if (v.srcObject !== (state?.stream ?? null)) {
      v.srcObject = state?.stream ?? null;
      if (state?.stream) void v.play().catch(() => undefined);
    }
  }, [state?.stream]);

  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    const update = () => setVideoSize({ w: v.videoWidth, h: v.videoHeight });
    v.addEventListener('loadedmetadata', update);
    v.addEventListener('resize', update);
    return () => {
      v.removeEventListener('loadedmetadata', update);
      v.removeEventListener('resize', update);
    };
  }, []);

  useLayoutEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => {
      const r = entry.contentRect;
      setStageSize({ w: r.width, h: r.height });
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    const onFs = () => setFullscreen(!!document.fullscreenElement);
    document.addEventListener('fullscreenchange', onFs);
    return () => document.removeEventListener('fullscreenchange', onFs);
  }, []);

  // Letterboxed size: preserve aspect ratio, never crop.
  const vw = videoSize.w || state?.remoteWidth || 16;
  const vh = videoSize.h || state?.remoteHeight || 9;
  const dpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
  const scale =
    mode === 'fit'
      ? Math.min(stageSize.w / vw, stageSize.h / vh) || 0
      : 1 / dpr; // 1:1 → one remote pixel per device pixel
  const displayW = Math.max(0, Math.floor(vw * scale));
  const displayH = Math.max(0, Math.floor(vh * scale));

  // ── Input translation ──
  const normalize = useCallback((clientX: number, clientY: number) => {
    const v = videoRef.current;
    if (!v) return null;
    const r = v.getBoundingClientRect();
    if (r.width === 0 || r.height === 0) return null;
    return {
      x: Math.min(1, Math.max(0, (clientX - r.left) / r.width)),
      y: Math.min(1, Math.max(0, (clientY - r.top) / r.height)),
    };
  }, []);

  const flushMove = useCallback(() => {
    rafRef.current = null;
    const p = pendingMove.current;
    pendingMove.current = null;
    if (p) session?.send({ t: 'mm', x: p.x, y: p.y });
  }, [session]);

  const onPointerMove = (e: React.PointerEvent) => {
    if (!canControl) return;
    const p = normalize(e.clientX, e.clientY);
    if (!p) return;
    pendingMove.current = p;
    if (rafRef.current == null) rafRef.current = requestAnimationFrame(flushMove);
  };

  const onPointerDown = (e: React.PointerEvent) => {
    stageRef.current?.focus({ preventScroll: true });
    if (!canControl) return;
    const b = BUTTONS[e.button];
    const p = normalize(e.clientX, e.clientY);
    if (!b || !p) return;
    e.preventDefault();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    session?.send({ t: 'md', b, ...p });
  };

  const onPointerUp = (e: React.PointerEvent) => {
    if (!canControl) return;
    const b = BUTTONS[e.button];
    const p = normalize(e.clientX, e.clientY);
    if (!b || !p) return;
    e.preventDefault();
    session?.send({ t: 'mu', b, ...p });
  };

  // Wheel needs a non-passive listener to prevent page scroll.
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      if (!canControl) return;
      e.preventDefault();
      const k = e.deltaMode === 1 ? 40 : e.deltaMode === 2 ? 800 : 1;
      session?.send({ t: 'wh', dx: e.deltaX * k, dy: e.deltaY * k });
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [canControl, session]);

  const releaseAllKeys = useCallback(() => {
    heldKeys.current.forEach((key, code) => session?.send({ t: 'ku', code, key }));
    heldKeys.current.clear();
  }, [session]);

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (!canControl || textOpen) return;
    e.preventDefault();
    e.stopPropagation();
    if (!e.code) return;
    heldKeys.current.set(e.code, e.key);
    session?.send({ t: 'kd', code: e.code, key: e.key });
  };

  const onKeyUp = (e: React.KeyboardEvent) => {
    if (!canControl || textOpen) return;
    e.preventDefault();
    e.stopPropagation();
    if (!e.code) return;
    heldKeys.current.delete(e.code);
    session?.send({ t: 'ku', code: e.code, key: e.key });
  };

  useEffect(() => {
    if (!canControl) releaseAllKeys();
  }, [canControl, releaseAllKeys]);

  useEffect(() => {
    const onBlur = () => releaseAllKeys();
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('blur', onBlur);
      if (rafRef.current != null) cancelAnimationFrame(rafRef.current);
    };
  }, [releaseAllKeys]);

  // ── Actions ──
  const toggleFullscreen = async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await rootRef.current?.requestFullscreen();
    } catch {
      toast.error('Pantalla completa no disponible');
    }
  };

  const endSession = async () => {
    if (sessionId) await endViewerSession(sessionId);
  };

  const sendText = (text: string) => {
    if (!text) return false;
    const ok = session?.send({ t: 'text', s: text.slice(0, 4096) }) ?? false;
    if (ok) toast.success('Texto enviado al equipo remoto');
    else toast.error('No se pudo enviar el texto', { description: 'El control no está disponible.' });
    return ok;
  };

  // ── Render ──
  if (!sessionId || !session || !state) {
    return (
      <Shell rootRef={rootRef}>
        <CenterCard
          icon={<MonitorOff className="h-6 w-6 text-fg-muted" />}
          title="Sesión no disponible"
          description="Esta sesión remota ya no está activa en esta ventana. Solicita una nueva conexión desde el ticket."
        >
          <button type="button" onClick={() => navigate(-1)} className={btnSecondary}>
            <ArrowLeft className="h-4 w-4" /> Volver
          </button>
        </CenterCard>
      </Shell>
    );
  }

  const ended = state.state === 'ended';
  const connecting = !ended && (!state.stream || state.state === 'connecting' || state.state === 'idle');
  const reconnecting = !ended && (state.state === 'reconnecting' || state.state === 'failed');
  const latencyTone = state.latencyMs == null ? 'neutral' : state.latencyMs < 80 ? 'success' : state.latencyMs < 200 ? 'warning' : 'danger';
  const stateTone = state.state === 'connected' ? 'success' : reconnecting ? 'warning' : ended ? 'danger' : 'info';

  return (
    <Shell rootRef={rootRef}>
      {/* Toolbar */}
      <header className="relative z-10 flex h-14 shrink-0 items-center gap-3 border-b border-border bg-surface/90 px-3 backdrop-blur-xl">
        <button type="button" onClick={() => navigate(ticketPath)} className={iconBtn} title="Volver al ticket" aria-label="Volver al ticket">
          <ArrowLeft className="h-4 w-4" />
        </button>
        <div className="min-w-0">
          <p className="flex items-center gap-2 text-sm font-semibold text-fg">
            <Radio className={cx('h-3.5 w-3.5', state.state === 'connected' ? 'text-danger' : 'text-fg-subtle')} aria-hidden />
            Sesión remota
          </p>
          <p className="truncate font-mono text-[11px] text-fg-subtle">
            Ticket {state.ticketId.slice(0, 8)} · {sessionId.slice(0, 8)}
          </p>
        </div>

        <div className="ml-2 hidden items-center gap-1.5 md:flex">
          <Pill tone={stateTone} icon={<span className={cx('h-1.5 w-1.5 rounded-full bg-current', state.state === 'connected' && 'animate-pulse')} />}>
            {STATE_LABEL[state.state]}
          </Pill>
          <Pill tone={latencyTone} icon={<Gauge className="h-3 w-3" />} title="Latencia (ida)">
            <span className="font-mono tabular-nums">{state.latencyMs == null ? '— ms' : `${state.latencyMs} ms`}</span>
          </Pill>
          <Pill icon={<Scan className="h-3 w-3" />} title="Fotogramas por segundo y resolución">
            <span className="font-mono tabular-nums">
              {state.fps == null ? '— fps' : `${state.fps} fps`}
              {videoSize.w ? ` · ${videoSize.w}×${videoSize.h}` : ''}
            </span>
          </Pill>
          {state.allowControl ? (
            <Pill tone="accent" icon={<MousePointer2 className="h-3 w-3" />}>
              Control total
            </Pill>
          ) : (
            <Pill tone="warning" icon={<Eye className="h-3 w-3" />} title="El usuario no ha concedido control">
              Solo lectura
            </Pill>
          )}
        </div>

        <div className="ml-auto flex items-center gap-1.5">
          <div className="hidden rounded-xl border border-border bg-surface-2 p-0.5 sm:flex" role="group" aria-label="Escala">
            <SegBtn active={mode === 'fit'} onClick={() => setMode('fit')} title="Ajustar a la ventana">
              <Maximize2 className="h-3.5 w-3.5" /> Ajustar
            </SegBtn>
            <SegBtn active={mode === 'actual'} onClick={() => setMode('actual')} title="Tamaño real">
              1:1
            </SegBtn>
          </div>
          <div className="relative">
            <button
              type="button"
              onClick={() => setTextOpen((o) => !o)}
              disabled={!canControl}
              className={iconBtn}
              title="Enviar texto"
              aria-label="Enviar texto"
              aria-expanded={textOpen}
            >
              <Type className="h-4 w-4" />
            </button>
            <AnimatePresence>
              {textOpen && <SendTextPopover onClose={() => setTextOpen(false)} onSend={sendText} />}
            </AnimatePresence>
          </div>
          <button type="button" onClick={() => void toggleFullscreen()} className={iconBtn} title="Pantalla completa" aria-label="Pantalla completa">
            {fullscreen ? <Minimize className="h-4 w-4" /> : <Maximize className="h-4 w-4" />}
          </button>
          {!ended && (
            <button type="button" onClick={() => void endSession()} className={btnDanger}>
              <Power className="h-4 w-4" /> <span className="hidden sm:inline">Terminar</span>
            </button>
          )}
        </div>
      </header>

      {/* Stage */}
      <div
        ref={stageRef}
        tabIndex={0}
        onFocus={() => setFocused(true)}
        onBlur={() => {
          setFocused(false);
          releaseAllKeys();
        }}
        onKeyDown={onKeyDown}
        onKeyUp={onKeyUp}
        onContextMenu={(e) => e.preventDefault()}
        aria-label="Pantalla remota"
        className={cx(
          'relative min-h-0 flex-1 outline-none',
          mode === 'fit' ? 'overflow-hidden' : 'overflow-auto',
          '[background-image:radial-gradient(rgb(var(--border)/0.6)_1px,transparent_1px)] [background-size:22px_22px]',
        )}
      >
        <div
          className={cx('flex min-h-full min-w-full', mode === 'fit' ? 'h-full items-center justify-center' : 'w-max items-start justify-start p-4')}
        >
          <video
            ref={videoRef}
            autoPlay
            playsInline
            muted
            onPointerMove={onPointerMove}
            onPointerDown={onPointerDown}
            onPointerUp={onPointerUp}
            draggable={false}
            style={{ width: displayW || undefined, height: displayH || undefined }}
            className={cx(
              'block select-none bg-black shadow-card ring-1 transition-[box-shadow] duration-200',
              focused && canControl ? 'ring-accent/70' : 'ring-border',
              canControl ? 'cursor-default' : 'cursor-not-allowed',
              (connecting || ended) && 'opacity-0',
            )}
          />
        </div>

        {/* Focus hint */}
        <AnimatePresence>
          {!ended && !connecting && canControl && (
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 8 }}
              className="pointer-events-none absolute bottom-4 left-1/2 -translate-x-1/2"
            >
              <Pill tone={focused ? 'accent' : 'neutral'} icon={<Keyboard className="h-3 w-3" />}>
                {focused ? 'Teclado capturado' : 'Haz clic en la pantalla para capturar el teclado'}
              </Pill>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Overlays */}
        <AnimatePresence>
          {connecting && (
            <Overlay key="connecting">
              <div className="relative mb-5 flex h-16 w-16 items-center justify-center">
                <span className="absolute inset-0 animate-ping rounded-full bg-accent/20" />
                <span className="relative flex h-16 w-16 items-center justify-center rounded-full border border-accent/40 bg-accent/10">
                  <Loader2 className="h-6 w-6 animate-spin text-accent" />
                </span>
              </div>
              <p className="text-base font-semibold text-fg">Estableciendo conexión segura…</p>
              <p className="mt-1 text-sm text-fg-muted">Negociando la ruta directa con el equipo remoto.</p>
            </Overlay>
          )}
          {reconnecting && (
            <Overlay key="reconnecting" translucent>
              <WifiOff className="mb-3 h-7 w-7 text-warning" />
              <p className="text-base font-semibold text-fg">Reconectando…</p>
              <p className="mt-1 text-sm text-fg-muted">Se perdió la conexión. Intentando recuperarla automáticamente.</p>
            </Overlay>
          )}
          {ended && (
            <Overlay key="ended">
              <CenterCard
                icon={<MonitorOff className="h-6 w-6 text-danger" />}
                title="La sesión terminó"
                description={endReasonLabel(state.endReason ?? undefined)}
              >
                <button type="button" onClick={() => navigate(ticketPath)} className={btnPrimary}>
                  <ArrowLeft className="h-4 w-4" /> Volver al ticket
                </button>
              </CenterCard>
            </Overlay>
          )}
        </AnimatePresence>
      </div>
    </Shell>
  );
}

// ── Building blocks ──

const iconBtn =
  'inline-flex h-9 w-9 items-center justify-center rounded-xl border border-border bg-surface-2 text-fg-muted transition-colors hover:border-border-strong hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/50 disabled:cursor-not-allowed disabled:opacity-40';
const btnDanger =
  'inline-flex h-9 items-center gap-1.5 rounded-xl bg-danger px-3 text-sm font-semibold text-white transition-[filter] hover:brightness-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-danger/50';
const btnPrimary =
  'inline-flex h-10 items-center gap-2 rounded-xl bg-accent px-4 text-sm font-semibold text-accent-fg shadow-glow transition-[filter] hover:brightness-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/60';
const btnSecondary =
  'inline-flex h-10 items-center gap-2 rounded-xl border border-border bg-surface-2 px-4 text-sm font-medium text-fg transition-colors hover:border-border-strong';

function Shell({ children, rootRef }: { children: ReactNode; rootRef: React.RefObject<HTMLDivElement> }) {
  return (
    <div ref={rootRef} className="fixed inset-0 z-[60] flex flex-col bg-bg text-fg">
      {children}
    </div>
  );
}

function Overlay({ children, translucent }: { children: ReactNode; translucent?: boolean }) {
  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className={cx(
        'absolute inset-0 flex flex-col items-center justify-center p-6 text-center',
        translucent ? 'bg-bg/60 backdrop-blur-sm' : 'bg-bg/90',
      )}
    >
      {children}
    </motion.div>
  );
}

function CenterCard({
  icon,
  title,
  description,
  children,
}: {
  icon: ReactNode;
  title: string;
  description: string;
  children?: ReactNode;
}) {
  return (
    <div className="flex h-full w-full items-center justify-center p-6">
      <motion.div
        initial={{ opacity: 0, y: 12, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        className="w-full max-w-sm rounded-2xl border border-border bg-surface p-6 text-center shadow-card"
      >
        <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full border border-border bg-surface-2">{icon}</div>
        <h1 className="text-lg font-semibold text-fg">{title}</h1>
        <p className="mt-1.5 text-sm text-fg-muted">{description}</p>
        {children && <div className="mt-5 flex justify-center gap-2">{children}</div>}
      </motion.div>
    </div>
  );
}

function SegBtn({ active, onClick, title, children }: { active: boolean; onClick: () => void; title: string; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={title}
      aria-pressed={active}
      className={cx(
        'inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium transition-colors',
        active ? 'bg-surface-3 text-fg' : 'text-fg-muted hover:text-fg',
      )}
    >
      {children}
    </button>
  );
}

function SendTextPopover({ onClose, onSend }: { onClose: () => void; onSend: (text: string) => boolean }) {
  const [text, setText] = useState('');
  const ref = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    ref.current?.focus();
  }, []);

  const paste = async () => {
    try {
      const clip = await navigator.clipboard.readText();
      if (!clip) {
        toast.info('El portapapeles está vacío');
        return;
      }
      if (onSend(clip)) onClose();
    } catch {
      toast.error('No se pudo leer el portapapeles', { description: 'Pega el texto manualmente en el cuadro.' });
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: -6, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: -6, scale: 0.98 }}
      className="absolute right-0 top-11 z-20 w-80 rounded-2xl border border-border bg-surface p-3 shadow-card"
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.key === 'Escape') onClose();
      }}
    >
      <div className="mb-2 flex items-center justify-between">
        <p className="text-sm font-semibold text-fg">Enviar texto</p>
        <button type="button" onClick={onClose} className="text-fg-subtle hover:text-fg" aria-label="Cerrar">
          <X className="h-4 w-4" />
        </button>
      </div>
      <textarea
        ref={ref}
        value={text}
        onChange={(e) => setText(e.target.value)}
        maxLength={4096}
        rows={4}
        placeholder="Se escribirá en la ventana activa del equipo remoto…"
        className="w-full resize-none rounded-xl border border-border bg-surface-2 p-2.5 font-mono text-xs text-fg placeholder:text-fg-subtle focus:border-accent focus:outline-none focus:ring-1 focus:ring-accent"
        onKeyDown={(e) => {
          if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
            e.preventDefault();
            if (onSend(text)) onClose();
          }
        }}
      />
      <div className="mt-2 flex items-center justify-between gap-2">
        <button type="button" onClick={() => void paste()} className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-border bg-surface-2 px-2.5 text-xs font-medium text-fg-muted hover:text-fg">
          <ClipboardPaste className="h-3.5 w-3.5" /> Pegar portapapeles
        </button>
        <button
          type="button"
          disabled={!text}
          onClick={() => onSend(text) && onClose()}
          className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-accent px-3 text-xs font-semibold text-accent-fg disabled:opacity-50"
        >
          <Send className="h-3.5 w-3.5" /> Enviar
        </button>
      </div>
    </motion.div>
  );
}
