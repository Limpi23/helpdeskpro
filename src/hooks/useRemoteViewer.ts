import { useSyncExternalStore } from 'react';
import { useRemoteSession } from '../components/RemoteControl/RemoteSessionProvider';
import type { ViewerSession, ViewerSessionState } from '../services/remote';

const noopSubscribe = () => () => undefined;
const nullSnapshot = () => null;

/** Live state of the viewer-side session `sessionId` (null if unknown, e.g. after a reload). */
export function useRemoteViewer(sessionId: string | undefined): {
  session: ViewerSession | undefined;
  state: ViewerSessionState | null;
} {
  const { getViewerSession } = useRemoteSession();
  const session = sessionId ? getViewerSession(sessionId) : undefined;
  const state = useSyncExternalStore(
    session ? session.store.subscribe : noopSubscribe,
    session ? session.store.get : nullSnapshot,
  );
  return { session, state };
}
