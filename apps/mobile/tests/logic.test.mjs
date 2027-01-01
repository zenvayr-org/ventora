import test from 'node:test';
import assert from 'node:assert/strict';
import { totalCount, toggleSeat, setGa, pruneUnavailable } from '../src/lib/selection.ts';

test('selection cap counts seats + GA', () => {
  assert.equal(totalCount({ seatIds: ['a', 'b'], ga: { t: 3 } }), 5);
  let sel = { seatIds: [], ga: {} };
  for (let i = 0; i < 10; i++) sel = toggleSeat(sel, `s${i}`, 8);
  assert.equal(sel.seatIds.length, 8);
});
test('GA clamped by availability and cap', () => {
  const sel = setGa({ seatIds: ['a'], ga: {} }, 't', 20, 8, 5);
  assert.equal(sel.ga.t, 5);
});
test('prune lost seats keeps valid picks', () => {
  const { sel, lost } = pruneUnavailable({ seatIds: ['a', 'b'], ga: {} }, new Set(['a']));
  assert.deepEqual(sel.seatIds, ['a']); assert.deepEqual(lost, ['b']);
});
