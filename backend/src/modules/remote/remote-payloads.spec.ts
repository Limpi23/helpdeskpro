import {
  parseSessionId,
  parseSessionWithControl,
  parseSignal,
  parseTicketId,
} from './remote-payloads';

describe('remote payload validation', () => {
  it('validates ids', () => {
    expect(parseTicketId({ ticketId: 't1' })).toBe('t1');
    expect(parseTicketId({ ticketId: '' })).toBeNull();
    expect(parseTicketId({ ticketId: 5 })).toBeNull();
    expect(parseTicketId(null)).toBeNull();
    expect(parseSessionId({ sessionId: 'x'.repeat(65) })).toBeNull();
  });

  it('requires boolean allowControl', () => {
    expect(
      parseSessionWithControl({ sessionId: 's', allowControl: true }),
    ).toEqual({
      sessionId: 's',
      allowControl: true,
    });
    expect(
      parseSessionWithControl({ sessionId: 's', allowControl: 'yes' }),
    ).toBeNull();
    expect(parseSessionWithControl({ sessionId: 's' })).toBeNull();
  });

  it('validates signals and strips unknown fields', () => {
    expect(
      parseSignal({
        sessionId: 's',
        signal: { type: 'offer', sdp: 'v=0', extra: 1 },
      }),
    ).toEqual({ sessionId: 's', signal: { type: 'offer', sdp: 'v=0' } });
    expect(
      parseSignal({
        sessionId: 's',
        signal: { type: 'ice', candidate: { candidate: 'c' } },
      }),
    ).toEqual({
      sessionId: 's',
      signal: { type: 'ice', candidate: { candidate: 'c' } },
    });
    expect(
      parseSignal({ sessionId: 's', signal: { type: 'ice', candidate: null } }),
    ).not.toBeNull();
    expect(
      parseSignal({ sessionId: 's', signal: { type: 'answer' } }),
    ).toBeNull();
    expect(
      parseSignal({ sessionId: 's', signal: { type: 'bogus', sdp: 'x' } }),
    ).toBeNull();
    expect(
      parseSignal({
        sessionId: 's',
        signal: { type: 'ice', candidate: 'str' },
      }),
    ).toBeNull();
  });
});
