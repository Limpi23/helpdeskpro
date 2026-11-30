import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from 'react';
import { toast } from 'sonner';
import { useAuth } from '../../contexts/AuthContext';
import {
  HostSession,
  ViewerSession,
  createSignaling,
  endReasonLabel,
  isNative,
  nativeRemote,
  type DisplayInfo,
  type HostSessionState,
  type IncomingRequest,
  type PermissionsReport,
  type RemoteSignaling,
} from '../../services/remote';
import { IncomingRequestDialog } from './IncomingRequestDialog';
import { HostSessionBanner } from './HostSessionBanner';

export type RequestOutcome =
  | { status: 'accepted'; sessionId: string; allowControl: boolean }
  | { status: 'rejected' | 'timeout' | 'cancelled' | 'ended'; sessionId?: string; reason?: string }
  | { status: 'error'; error: string };

export interface OutgoingRequest {
  ticketId: string;
  sessionId: string | null;
  status: 'requesting' | 'waiting';
}

export interface RemoteSessionContextValue {
  /** Socket.IO `/remote` connection is up. */
  connected: boolean;
  /** Running inside the Tauri shell (native capture + input available). */
  isNative: boolean;

  // ── Host (cliente que comparte) ──
  incoming: IncomingRequest | null;
  hostSession: HostSessionState | null;
  displays: DisplayInfo[];
  permissions: PermissionsReport | null;
  acceptIncoming: (opts: { allowControl: boolean; displayId?: number }) => Promise<void>;
  rejectIncoming: () => Promise<void>;
  setHostControl: (allowControl: boolean) => Promise<void>;
  endHostSession: () => Promise<void>;
  refreshPermissions: () => Promise<PermissionsReport | null>;
  requestPermissions: () => Promise<PermissionsReport | null>;

  // ── Viewer (técnico) ──
  outgoing: OutgoingRequest | null;
  requestSession: (ticketId: string) => Promise<RequestOutcome>;
  cancelRequest: () => Promise<void>;
  getViewerSession: (sessionId: string) => ViewerSession | undefined;
  endViewerSession: (sessionId: string) => Promise<void>;
}

const RemoteSessionContext = createContext<RemoteSessionContextValue | null>(null);

const noopSubscribe = () => () => undefined;
const nullSnapshot = () => null;

interface Pending {
  ticketId: string;
  sessionId: string | null;
  resolve: (o: RequestOutcome) => void;
}

export function RemoteSessionProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const native = useMemo(() => isNative(), []);
  const [signaling, setSignaling] = useState<RemoteSignaling | null>(null);
  const [connected, setConnected] = useState(false);
  const [incoming, setIncoming] = useState<IncomingRequest | null>(null);
  const [host, setHost] = useState<HostSession | null>(null);
  const [outgoing, setOutgoing] = useState<OutgoingRequest | null>(null);
  const [displays, setDisplays] = useState<DisplayInfo[]>([]);
  const [permissions, setPermissions] = useState<PermissionsReport | null>(null);
  const [, bumpViewers] = useState(0);

  const hostRef = useRef<HostSession | null>(null);
  const incomingRef = useRef<IncomingRequest | null>(null);
  const pendingRef = useRef<Pending | null>(null);
  const viewersRef = useRef(new Map<string, ViewerSession>());

  hostRef.current = host;
  incomingRef.current = incoming;

  // ── Signaling lifecycle (bound to the logged-in user) ──
  useEffect(() => {
    if (!user) return;
    const sig = createSignaling();
    if (!sig) return;
    setSignaling(sig);
    const offConn = sig.onConnectionChange(setConnected);
    setConnected(sig.connected);
    return () => {
      offConn();
      hostRef.current?.end('ended_by_host').catch(() => undefined);
      viewersRef.current.forEach((v) => void v.end('ended_by_viewer'));
      viewersRef.current.clear();
      pendingRef.current?.resolve({ status: 'cancelled' });
      pendingRef.current = null;
      sig.close();
      setSignaling(null);
      setConnected(false);
      setIncoming(null);
      setHost(null);
      setOutgoing(null);
    };
  }, [user?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const refreshPermissions = useCallback(async () => {
    if (!native) return null;
    try {
      const p = await nativeRemote.checkPermissions();
      setPermissions(p);
      return p;
    } catch {
      return null;
    }
  }, [native]);

  const requestPermissions = useCallback(async () => {
    if (!native) return null;
    try {
      const p = await nativeRemote.requestPermissions();
      setPermissions(p);
      return p;
    } catch {
      return null;
    }
  }, [native]);

  // ── Server events ──
  useEffect(() => {
    if (!signaling) return;
    const offIncoming = signaling.on('remote:incoming', (req) => {
      if (hostRef.current) {
        // Already sharing: politely refuse the second request.
        void signaling.reject(req.sessionId).catch(() => undefined);
        return;
      }
      setIncoming(req);
      if (native) {
        void refreshPermissions();
        nativeRemote.getDisplays().then(setDisplays).catch(() => setDisplays([]));
      }
    });

    const offAccepted = signaling.on('remote:accepted', ({ sessionId, allowControl }) => {
      const p = pendingRef.current;
      if (!p || (p.sessionId && p.sessionId !== sessionId)) return;
      const viewer = new ViewerSession(signaling, sessionId, p.ticketId, allowControl);
      viewersRef.current.set(sessionId, viewer);
      viewer.onEnded = () => {
        setTimeout(() => {
          viewersRef.current.delete(sessionId);
          bumpViewers((n) => n + 1);
        }, 60_000);
      };
      void viewer.start();
      bumpViewers((n) => n + 1);
      pendingRef.current = null;
      setOutgoing(null);
      p.resolve({ status: 'accepted', sessionId, allowControl });
    });

    const offPerms = signaling.on('remote:permissions', ({ sessionId, allowControl }) => {
      viewersRef.current.get(sessionId)?.setAllowControl(allowControl);
    });

    const offEnded = signaling.on('remote:ended', ({ sessionId, reason }) => {
      if (incomingRef.current?.sessionId === sessionId) {
        setIncoming(null);
        if (reason === 'timeout') toast.info('La solicitud de acceso remoto expiró');
      }
      const h = hostRef.current;
      if (h && h.sessionId === sessionId) {
        void h.end(reason, false);
        setHost(null);
        toast.info('Sesión remota finalizada', { description: endReasonLabel(reason) });
      }
      const p = pendingRef.current;
      if (p && p.sessionId === sessionId) {
        pendingRef.current = null;
        setOutgoing(null);
        p.resolve({
          status: reason === 'rejected' || reason === 'timeout' ? reason : 'ended',
          sessionId,
          reason,
        });
      }
      viewersRef.current.get(sessionId)?.end(reason, false);
    });

    return () => {
      offIncoming();
      offAccepted();
      offPerms();
      offEnded();
    };
  }, [signaling, native, refreshPermissions]);

  // ── Native panic shortcut (Cmd/Ctrl+Shift+F12) ──
  useEffect(() => {
    if (!native) return;
    let unlisten: (() => void) | undefined;
    let disposed = false;
    nativeRemote
      .onEnded(() => {
        const h = hostRef.current;
        if (!h) return;
        void h.end('ended_by_host');
        setHost(null);
        toast.success('Sesión remota terminada', { description: 'Atajo de emergencia activado' });
      })
      .then((fn) => {
        if (disposed) fn();
        else unlisten = fn;
      })
      .catch(() => undefined);
    return () => {
      disposed = true;
      unlisten?.();
    };
  }, [native]);

  // ── Host actions ──
  const acceptIncoming = useCallback(
    async ({ allowControl, displayId }: { allowControl: boolean; displayId?: number }) => {
      const req = incomingRef.current;
      if (!req || !signaling) return;
      setIncoming(null);
      const session = new HostSession(signaling, req, allowControl, displayId);
      session.onEnded = () => setHost((cur) => (cur === session ? null : cur));
      setHost(session);
      try {
        await session.start();
      } catch (err) {
        setHost((cur) => (cur === session ? null : cur));
        const msg = err instanceof Error ? err.message : String(err);
        toast.error('No se pudo iniciar el uso compartido', { description: msg });
        void refreshPermissions();
      }
    },
    [signaling, refreshPermissions],
  );

  const rejectIncoming = useCallback(async () => {
    const req = incomingRef.current;
    setIncoming(null);
    if (req && signaling) await signaling.reject(req.sessionId).catch(() => undefined);
  }, [signaling]);

  const setHostControl = useCallback(async (allow: boolean) => {
    try {
      await hostRef.current?.setAllowControl(allow);
    } catch (err) {
      toast.error('No se pudo cambiar el permiso de control', {
        description: err instanceof Error ? err.message : String(err),
      });
    }
  }, []);

  const endHostSession = useCallback(async () => {
    const h = hostRef.current;
    if (!h) return;
    setHost(null);
    await h.end('ended_by_host');
  }, []);

  // ── Viewer actions ──
  const requestSession = useCallback(
    (ticketId: string): Promise<RequestOutcome> => {
      if (!signaling || !signaling.connected) {
        return Promise.resolve({ status: 'error', error: 'Sin conexión con el servidor en tiempo real' });
      }
      if (pendingRef.current) {
        return Promise.resolve({ status: 'error', error: 'Ya hay una solicitud en curso' });
      }
      return new Promise<RequestOutcome>((resolve) => {
        const pending: Pending = { ticketId, sessionId: null, resolve };
        pendingRef.current = pending;
        setOutgoing({ ticketId, sessionId: null, status: 'requesting' });
        signaling
          .request(ticketId)
          .then(({ sessionId }) => {
            if (pendingRef.current !== pending) {
              // Cancelled while the ack was in flight.
              void signaling.end(sessionId, 'ended_by_viewer').catch(() => undefined);
              return;
            }
            pending.sessionId = sessionId;
            setOutgoing({ ticketId, sessionId, status: 'waiting' });
          })
          .catch((err: Error) => {
            if (pendingRef.current === pending) {
              pendingRef.current = null;
              setOutgoing(null);
            }
            resolve({ status: 'error', error: err.message });
          });
      });
    },
    [signaling],
  );

  const cancelRequest = useCallback(async () => {
    const p = pendingRef.current;
    if (!p) return;
    pendingRef.current = null;
    setOutgoing(null);
    p.resolve({ status: 'cancelled', sessionId: p.sessionId ?? undefined });
    if (p.sessionId && signaling) await signaling.end(p.sessionId, 'ended_by_viewer').catch(() => undefined);
  }, [signaling]);

  const getViewerSession = useCallback((id: string) => viewersRef.current.get(id), []);

  const endViewerSession = useCallback(async (id: string) => {
    await viewersRef.current.get(id)?.end('ended_by_viewer');
  }, []);

  const hostSession = useSyncExternalStore(
    host ? host.store.subscribe : noopSubscribe,
    host ? host.store.get : nullSnapshot,
  );

  const value = useMemo<RemoteSessionContextValue>(
    () => ({
      connected,
      isNative: native,
      incoming,
      hostSession: host ? hostSession : null,
      displays,
      permissions,
      acceptIncoming,
      rejectIncoming,
      setHostControl,
      endHostSession,
      refreshPermissions,
      requestPermissions,
      outgoing,
      requestSession,
      cancelRequest,
      getViewerSession,
      endViewerSession,
    }),
    [
      connected,
      native,
      incoming,
      host,
      hostSession,
      displays,
      permissions,
      acceptIncoming,
      rejectIncoming,
      setHostControl,
      endHostSession,
      refreshPermissions,
      requestPermissions,
      outgoing,
      requestSession,
      cancelRequest,
      getViewerSession,
      endViewerSession,
    ],
  );

  return (
    <RemoteSessionContext.Provider value={value}>
      {children}
      <IncomingRequestDialog />
      <HostSessionBanner />
    </RemoteSessionContext.Provider>
  );
}

export function useRemoteSession(): RemoteSessionContextValue {
  const ctx = useContext(RemoteSessionContext);
  if (!ctx) throw new Error('useRemoteSession debe usarse dentro de <RemoteSessionProvider>');
  return ctx;
}
