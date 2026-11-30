import { getJwtSecret } from './jwt-secret';

describe('getJwtSecret', () => {
  it('returns the configured secret', () => {
    expect(getJwtSecret('abc', 'production')).toBe('abc');
  });
  it('throws in production when missing', () => {
    expect(() => getJwtSecret(undefined, 'production')).toThrow();
    expect(() => getJwtSecret('  ', 'production')).toThrow();
  });
  it('uses a dev fallback outside production', () => {
    expect(getJwtSecret(undefined, 'development')).toMatch(/dev-only/);
  });
});
