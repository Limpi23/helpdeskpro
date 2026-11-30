import {
  buildIceServers,
  createTurnCredentials,
  DEFAULT_STUN_URL,
  parseUrlList,
} from './turn-credentials';

describe('turn-credentials', () => {
  const now = 1_700_000_000_000; // ms

  it('creates coturn REST credentials (vector cross-checked with openssl)', () => {
    const c = createTurnCredentials('s3cr3t', 'user-1', 3600, now);
    expect(c.username).toBe('1700003600:user-1');
    expect(c.credential).toBe('bjEG5jmu3SZmLv22wGfqFIJp0eo=');
    expect(c.expiresAt).toBe(1700003600);
  });

  it('parses comma separated url lists', () => {
    expect(parseUrlList(' a, ,b ,')).toEqual(['a', 'b']);
    expect(parseUrlList(undefined)).toEqual([]);
  });

  it('returns only default STUN when nothing is configured', () => {
    expect(buildIceServers({}, 'u', now)).toEqual([
      { urls: [DEFAULT_STUN_URL] },
    ]);
  });

  it('uses configured STUN urls', () => {
    expect(
      buildIceServers({ stunUrls: 'stun:a:1,stun:b:2' }, 'u', now),
    ).toEqual([{ urls: ['stun:a:1', 'stun:b:2'] }]);
  });

  it('omits TURN without secret or without urls', () => {
    expect(buildIceServers({ turnUrls: 'turn:x:3478' }, 'u', now)).toHaveLength(
      1,
    );
    expect(buildIceServers({ turnSecret: 's' }, 'u', now)).toHaveLength(1);
  });

  it('adds TURN with temporary credentials and TTL', () => {
    const servers = buildIceServers(
      {
        turnUrls: 'turn:x:3478,turns:x:5349',
        turnSecret: 's3cr3t',
        turnTtl: '3600',
      },
      'user-1',
      now,
    );
    expect(servers[1]).toEqual({
      urls: ['turn:x:3478', 'turns:x:5349'],
      username: '1700003600:user-1',
      credential: 'bjEG5jmu3SZmLv22wGfqFIJp0eo=',
    });
  });

  it('falls back to 3600s TTL on invalid values', () => {
    for (const ttl of ['abc', '-5', 0, undefined]) {
      const s = buildIceServers(
        { turnUrls: 'turn:x', turnSecret: 'k', turnTtl: ttl },
        'u',
        now,
      );
      expect(s[1].username).toBe('1700003600:u');
    }
    const custom = buildIceServers(
      { turnUrls: 'turn:x', turnSecret: 'k', turnTtl: 60 },
      'u',
      now,
    );
    expect(custom[1].username).toBe('1700000060:u');
  });
});
