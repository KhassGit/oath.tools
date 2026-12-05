import test from 'node:test';
import assert from 'node:assert/strict';
import { createScanHandler } from '../pricecheck/scanEvents.js';

function setup() {
  const ref = (value) => ({ value });
  const state = {
    item: ref(null),
    mods: ref([]),
    showPicker: ref(false),
    status: ref(''),
    wideRows: ref(null),
    catalog: ref(null),
    searchBase: ref(''),
    requestRows: () => {},
    gameNotice: ref(''),
    resolveItem: (x) => x,
    resetForItem: () => {},
  };
  state.finishGameSearch = ({ message }) => {
    state.gameNotice.value = message;
  };
  state.resetGameNotice = () => {
    state.gameNotice.value = '';
  };
  return [state, createScanHandler(state)];
}

test('failed scan replaces an in-game search notice and offers manual search', () => {
  const [state, receive] = setup();
  receive({ kind: 'game-search-result', message: 'Open Market' });
  assert.equal(state.gameNotice.value, 'Open Market');
  receive({ kind: 'scanning' });
  assert.equal(state.gameNotice.value, '');
  receive({ kind: 'unreadable', message: 'No readable item was copied' });
  assert.equal(state.status.value, 'No readable item was copied');
  assert.equal(state.showPicker.value, true);
  assert.equal(state.item.value, null);
});

test('a late renderer can receive the unreadable result without a scanning event', () => {
  const [state, receive] = setup();
  state.gameNotice.value = 'Open Market';
  receive({ kind: 'unreadable', message: 'Unsupported item export' });
  assert.equal(state.gameNotice.value, '');
  assert.equal(state.showPicker.value, true);
  assert.equal(state.status.value, 'Unsupported item export');
});
