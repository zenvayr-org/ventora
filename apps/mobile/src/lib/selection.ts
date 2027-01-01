export type Selection = { seatIds: string[]; ga: Record<string, number> };
export const emptySelection: Selection = { seatIds: [], ga: {} };
export function toggleSeat(sel: Selection, seatId: string, max: number): Selection {
  if (sel.seatIds.includes(seatId)) return { ...sel, seatIds: sel.seatIds.filter((x) => x !== seatId) };
  if (totalCount(sel) >= max) return sel;
  return { ...sel, seatIds: [...sel.seatIds, seatId] };
}
export function setGa(sel: Selection, typeId: string, qty: number, max: number, available: number): Selection {
  const others = totalCount(sel) - (sel.ga[typeId] ?? 0);
  const clamped = Math.max(0, Math.min(qty, available, max - others));
  return { ...sel, ga: { ...sel.ga, [typeId]: clamped } };
}
export function totalCount(sel: Selection): number {
  return sel.seatIds.length + Object.values(sel.ga).reduce((a, b) => a + b, 0);
}
export function pruneUnavailable(sel: Selection, availableSeatIds: Set<string>): { sel: Selection; lost: string[] } {
  const lost = sel.seatIds.filter((id) => !availableSeatIds.has(id));
  return { sel: { ...sel, seatIds: sel.seatIds.filter((id) => availableSeatIds.has(id)) }, lost };
}
