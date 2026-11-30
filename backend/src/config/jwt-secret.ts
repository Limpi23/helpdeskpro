const DEV_FALLBACK_SECRET = 'dev-only-insecure-jwt-secret';

/**
 * Resolves the JWT secret. In production a missing JWT_SECRET is fatal; in
 * development/test a clearly-insecure fallback is used so the app still boots
 * without a .env file.
 */
export function getJwtSecret(
  value: string | undefined = process.env.JWT_SECRET,
  nodeEnv: string | undefined = process.env.NODE_ENV,
): string {
  if (value && value.trim().length > 0) return value;
  if (nodeEnv === 'production') {
    throw new Error('JWT_SECRET must be set in production');
  }
  return DEV_FALLBACK_SECRET;
}
