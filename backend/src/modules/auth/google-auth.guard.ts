import { ExecutionContext, Injectable } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { Request } from 'express';

/**
 * Google OAuth guard that supports the desktop "loopback" flow (RFC 8252).
 *
 * The Tauri app opens `/api/auth/google?port=<n>` in the system browser
 * (embedded webviews can't do passkeys and Google discourages them).
 * The port is carried through Google in the OAuth `state` parameter and,
 * on callback, the token is delivered to http://127.0.0.1:<port>/callback,
 * a one-shot listener run by the app. Only loopback is ever targeted, so a
 * crafted link can't send someone's token to another host.
 */
export const LOOPBACK_STATE_PREFIX = 'loopback:';

export function parseLoopbackPort(raw: unknown): number | null {
  if (typeof raw !== 'string' || !/^\d{4,5}$/.test(raw)) return null;
  const port = Number(raw);
  return port >= 1024 && port <= 65535 ? port : null;
}

export function loopbackPortFromState(state: unknown): number | null {
  if (typeof state !== 'string' || !state.startsWith(LOOPBACK_STATE_PREFIX)) return null;
  return parseLoopbackPort(state.slice(LOOPBACK_STATE_PREFIX.length));
}

@Injectable()
export class GoogleAuthGuard extends AuthGuard('google') {
  getAuthenticateOptions(context: ExecutionContext) {
    const req = context.switchToHttp().getRequest<Request>();
    const port = parseLoopbackPort(req.query.port);
    return port ? { state: `${LOOPBACK_STATE_PREFIX}${port}`, prompt: 'select_account' } : {};
  }
}
