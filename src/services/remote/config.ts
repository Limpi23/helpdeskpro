export const WS_URL: string = (import.meta.env.VITE_WS_URL as string | undefined) || 'ws://localhost:3001';
export const API_URL: string = (import.meta.env.VITE_API_URL as string | undefined) || 'http://localhost:3001/api';

export const getAccessToken = (): string | null => localStorage.getItem('access_token');

const FALLBACK_ICE: RTCIceServer[] = [{ urls: 'stun:stun.l.google.com:19302' }];

/** Fetches STUN/TURN servers from the backend; falls back to Google STUN. */
export async function fetchIceServers(): Promise<RTCIceServer[]> {
  const token = getAccessToken();
  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 5000);
    const res = await fetch(`${API_URL}/remote/ice-servers`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      signal: ctrl.signal,
    });
    clearTimeout(timer);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = (await res.json()) as { iceServers?: RTCIceServer[] };
    return data.iceServers?.length ? data.iceServers : FALLBACK_ICE;
  } catch (err) {
    console.warn('[remote] ICE servers no disponibles, usando STUN público', err);
    return FALLBACK_ICE;
  }
}

export const isMacPlatform = (): boolean =>
  typeof navigator !== 'undefined' && /Mac|iPhone|iPad/i.test(navigator.platform || navigator.userAgent);

export const panicShortcutLabel = (): string => (isMacPlatform() ? '⌘ ⇧ F12' : 'Ctrl ⇧ F12');
