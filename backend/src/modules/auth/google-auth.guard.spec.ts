import { loopbackPortFromState, parseLoopbackPort } from './google-auth.guard';

describe('google loopback helpers', () => {
  it('accepts valid unprivileged ports', () => {
    expect(parseLoopbackPort('54321')).toBe(54321);
    expect(loopbackPortFromState('loopback:8123')).toBe(8123);
  });
  it('rejects anything that is not a plain port', () => {
    for (const v of ['80', '70000', '12ab', '', 'evil.com:80', undefined, ['5000'], '1234/x']) {
      expect(parseLoopbackPort(v as any)).toBeNull();
    }
    expect(loopbackPortFromState('5000')).toBeNull();
    expect(loopbackPortFromState('loopback:evil.com')).toBeNull();
  });
});
