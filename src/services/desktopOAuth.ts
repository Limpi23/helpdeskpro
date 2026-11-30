import { invoke } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';
import { openUrl } from '@tauri-apps/plugin-opener';
import { authService } from './authService';

interface OAuthResult {
  token: string | null;
  error: string | null;
}

/**
 * Desktop Google sign-in: opens Google in the system browser (passkeys and
 * saved sessions work there) and waits for the backend to hand the JWT back
 * through the app's one-shot loopback listener. See src-tauri/src/oauth.rs.
 * Resolves with the JWT; rejects with 'cancelled' | 'timeout' | 'auth_failed'.
 */
export function desktopGoogleLogin(signal?: AbortSignal): Promise<string> {
  return new Promise<string>((resolve, reject) => {
    let unlisten: (() => void) | undefined;
    const finish = (fn: () => void) => {
      unlisten?.();
      signal?.removeEventListener('abort', onAbort);
      fn();
    };
    const onAbort = () => finish(() => reject(new Error('cancelled')));
    signal?.addEventListener('abort', onAbort, { once: true });

    (async () => {
      unlisten = await listen<OAuthResult>('oauth://callback', ({ payload }) => {
        finish(() =>
          payload.token && !payload.error
            ? resolve(payload.token)
            : reject(new Error(payload.error || 'auth_failed')),
        );
      });
      if (signal?.aborted) return onAbort();
      const port = await invoke<number>('oauth_start_loopback');
      await openUrl(`${authService.googleLogin()}?port=${port}`);
    })().catch((e) => finish(() => reject(e instanceof Error ? e : new Error(String(e)))));
  });
}
