/** Manual payload guards (ack-friendly, no exceptions). */

const MAX_ID = 64;
const MAX_SDP = 200_000;
const MAX_CANDIDATE = 4_096;

export type SignalPayload =
  | { type: 'offer' | 'answer'; sdp: string }
  | { type: 'ice'; candidate: unknown };

function isObj(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function isId(v: unknown): v is string {
  return typeof v === 'string' && v.length > 0 && v.length <= MAX_ID;
}

export function parseTicketId(body: unknown): string | null {
  return isObj(body) && isId(body.ticketId) ? body.ticketId : null;
}

export function parseSessionId(body: unknown): string | null {
  return isObj(body) && isId(body.sessionId) ? body.sessionId : null;
}

export function parseSessionWithControl(
  body: unknown,
): { sessionId: string; allowControl: boolean } | null {
  if (!isObj(body) || !isId(body.sessionId)) return null;
  if (typeof body.allowControl !== 'boolean') return null;
  return { sessionId: body.sessionId, allowControl: body.allowControl };
}

export function parseSignal(
  body: unknown,
): { sessionId: string; signal: SignalPayload } | null {
  if (!isObj(body) || !isId(body.sessionId) || !isObj(body.signal)) return null;
  const s = body.signal;
  if (s.type === 'offer' || s.type === 'answer') {
    if (
      typeof s.sdp !== 'string' ||
      s.sdp.length === 0 ||
      s.sdp.length > MAX_SDP
    ) {
      return null;
    }
    return { sessionId: body.sessionId, signal: { type: s.type, sdp: s.sdp } };
  }
  if (s.type === 'ice') {
    // null = end-of-candidates; otherwise an RTCIceCandidateInit-like object.
    const c = s.candidate;
    if (c !== null && !isObj(c)) return null;
    if (c !== null && JSON.stringify(c).length > MAX_CANDIDATE) return null;
    return { sessionId: body.sessionId, signal: { type: 'ice', candidate: c } };
  }
  return null;
}
