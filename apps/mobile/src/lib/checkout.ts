// Pure checkout helpers (unit-tested).
export type PendingOrder = { holdId: string; orderId?: string; attemptId?: string;
  idempotencyKey: string };
export function pendingKey(userId: string) { return `ventora.pendingOrder.${userId}`; }
export function orderIdempotencyKey(holdId: string) { return `mobile-order-${holdId}`; }
export function parsePending(raw: string | null): PendingOrder | null {
  if (!raw) return null;
  try {
    const p = JSON.parse(raw);
    if (typeof p?.holdId === 'string' && typeof p?.idempotencyKey === 'string') return p;
  } catch { /* corrupted storage */ }
  return null;
}
export function ticketStatusLabel(state: string, checkinBlocked: boolean): string {
  if (state === 'USED') return 'Used — already admitted';
  if (state === 'REVOKED') return 'Revoked — not valid for entry';
  if (checkinBlocked) return 'On hold — not valid for entry right now';
  return 'Valid for entry';
}
export function checkinOutcomeCopy(outcome: string): { title: string; body: string; ok: boolean } {
  switch (outcome) {
    case 'ACCEPTED': return { title: 'Admit', body: 'Ticket accepted. Welcome in.', ok: true };
    case 'ALREADY_USED': return { title: 'Already used', body: 'This ticket was already admitted. Do not admit again.', ok: false };
    case 'WRONG_EVENT': return { title: 'Wrong event', body: 'This ticket is for a different event or time.', ok: false };
    case 'REVOKED': return { title: 'Revoked', body: 'This ticket was revoked or is blocked. Do not admit.', ok: false };
    case 'NOT_YET_VALID': return { title: 'Not yet valid', body: 'Check-in has not opened for this event yet.', ok: false };
    default: return { title: 'Invalid ticket', body: 'This code could not be verified. Do not admit.', ok: false };
  }
}
