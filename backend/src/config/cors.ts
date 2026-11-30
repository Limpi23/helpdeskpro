const TAURI_ORIGINS = [
  'tauri://localhost',
  'http://tauri.localhost',
  'https://tauri.localhost',
];

/** Origins allowed for both HTTP CORS and the Socket.IO gateways. */
export function getAllowedOrigins(
  env: NodeJS.ProcessEnv = process.env,
): string[] {
  const frontendUrl = env.FRONTEND_URL || 'http://localhost:1420';
  const origins = [frontendUrl, ...TAURI_ORIGINS];
  if (env.NODE_ENV !== 'production') origins.push('http://localhost:1420');
  return Array.from(new Set(origins));
}

/** Origin callback evaluated per request (so .env loaded later is honored). */
export function corsOriginCallback(
  origin: string | undefined,
  callback: (err: Error | null, allow?: boolean) => void,
): void {
  // Requests without Origin (native clients, curl) are allowed; auth is by JWT.
  if (!origin || getAllowedOrigins().includes(origin)) {
    callback(null, true);
    return;
  }
  callback(null, false);
}
