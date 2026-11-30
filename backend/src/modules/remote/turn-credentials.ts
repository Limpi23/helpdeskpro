import { createHmac } from 'crypto';

export interface IceServer {
  urls: string | string[];
  username?: string;
  credential?: string;
}

export interface IceConfig {
  stunUrls?: string;
  turnUrls?: string;
  turnSecret?: string;
  turnTtl?: string | number;
}

export const DEFAULT_STUN_URL = 'stun:stun.l.google.com:19302';
export const DEFAULT_TURN_TTL = 3600;

export function parseUrlList(value: string | undefined): string[] {
  return (value ?? '')
    .split(',')
    .map((u) => u.trim())
    .filter((u) => u.length > 0);
}

/**
 * coturn "REST API" temporary credentials (use-auth-secret):
 * username = <unix expiry>:<userId>, credential = base64(HMAC-SHA1(secret, username)).
 */
export function createTurnCredentials(
  secret: string,
  userId: string,
  ttlSeconds: number,
  nowMs: number = Date.now(),
): { username: string; credential: string; expiresAt: number } {
  const expiresAt = Math.floor(nowMs / 1000) + ttlSeconds;
  const username = `${expiresAt}:${userId}`;
  const credential = createHmac('sha1', secret)
    .update(username)
    .digest('base64');
  return { username, credential, expiresAt };
}

export function buildIceServers(
  config: IceConfig,
  userId: string,
  nowMs: number = Date.now(),
): IceServer[] {
  const stun = parseUrlList(config.stunUrls);
  const servers: IceServer[] = [
    { urls: stun.length > 0 ? stun : [DEFAULT_STUN_URL] },
  ];

  const turn = parseUrlList(config.turnUrls);
  const secret = config.turnSecret?.trim();
  if (turn.length > 0 && secret) {
    const parsedTtl = Number(config.turnTtl);
    const ttl =
      Number.isFinite(parsedTtl) && parsedTtl > 0
        ? Math.floor(parsedTtl)
        : DEFAULT_TURN_TTL;
    const { username, credential } = createTurnCredentials(
      secret,
      userId,
      ttl,
      nowMs,
    );
    servers.push({ urls: turn, username, credential });
  }
  return servers;
}
