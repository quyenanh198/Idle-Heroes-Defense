import assert from 'node:assert/strict';
import { STORAGE_KEY, encodeSave, decodeSave, saveLocal, watchExternalSave } from '../js/storage.js';

let passed = 0;
function ok(name, f) {
  f();
  passed++;
  console.log('ok', name);
}

ok('encodeSave and decodeSave round-trip UTF-8 Vietnamese and emoji', () => {
  const input = { v: 1, levels: { noi: 5 }, note: 'Cổng Cổ Tích 🏰' };
  const encoded = encodeSave(input);
  assert.equal(typeof encoded, 'string');
  assert(encoded.length > 0);
  const decoded = decodeSave(encoded);
  assert.deepEqual(decoded, input);
});

ok('decodeSave reads legacy plain btoa ASCII JSON', () => {
  const legacy = { v: 1, gold: 99, levels: { noi: 2 } };
  const encoded = btoa(JSON.stringify(legacy));
  assert.deepEqual(decodeSave(encoded), legacy);
});

ok('decodeSave returns null on empty, corrupt or invalid saves', () => {
  assert.equal(decodeSave(''), null);
  assert.equal(decodeSave('not-base64!!!'), null);
  assert.equal(decodeSave(btoa('not-json')), null);
  assert.equal(decodeSave(encodeSave({ v: 1, gold: 10 })), null);
  assert.equal(decodeSave(encodeSave({ v: 99, levels: { noi: 1 } })), null);
  assert.equal(decodeSave(encodeSave({ v: 1, levels: [] })), null);
  // Invalid UTF-8 continuation byte inside a JSON string literal.
  const badUtf8 = btoa('{"v":1,"levels":{"noi":1},"note":"\xff"}');
  assert.equal(decodeSave(badUtf8), null);
});

ok('saveLocal does not mutate save.last when localStorage.setItem throws', () => {
  const prevStorage = globalThis.localStorage;
  globalThis.localStorage = /** @type {any} */ ({
    setItem() {
      throw new Error('QuotaExceededError');
    },
  });
  try {
    const s = { v: 1, last: 12345 };
    assert.equal(saveLocal(s), false);
    assert.equal(s.last, 12345);
  } finally {
    globalThis.localStorage = prevStorage;
  }
});

await (async () => {
  const prev = globalThis.localStorage;
  globalThis.localStorage = /** @type {any} */ ({ setItem() {} });
  const seen = [];
  const unsub = watchExternalSave((v) => seen.push(v));
  const other = new BroadcastChannel('cong-co-tich-sync');
  try {
    saveLocal({ v: 1, gold: 1 });
    await new Promise((r) => setTimeout(r, 60));
    ok('a page does not take its own save for one from another tab', () => assert.deepEqual(seen, []));
    other.postMessage({ key: STORAGE_KEY, payload: '{"v":1}', page: 'another tab' });
    await new Promise((r) => setTimeout(r, 60));
    ok('a save from another tab is still noticed', () => assert.deepEqual(seen, ['{"v":1}']));
  } finally {
    unsub();
    other.close();
    globalThis.localStorage = prev;
  }
})();

ok('watchExternalSave filters STORAGE_KEY, ignores empty newValue, and unsubscribes', () => {
  const prevWindow = globalThis.window;
  const listeners = new Map();
  globalThis.window = /** @type {any} */ ({
    addEventListener(type, fn) {
      listeners.set(type, fn);
    },
    removeEventListener(type, fn) {
      if (listeners.get(type) === fn) listeners.delete(type);
    },
  });

  try {
    const seen = [];
    const unsub = watchExternalSave((val) => seen.push(val));
    const handler = listeners.get('storage');
    assert.equal(typeof handler, 'function');

    handler({ key: 'other-key', newValue: '{"v":1}' });
    handler({ key: STORAGE_KEY, newValue: null });
    handler({ key: STORAGE_KEY, newValue: '' });
    handler({ key: STORAGE_KEY, newValue: '{"v":1,"gold":5}' });
    assert.deepEqual(seen, ['{"v":1,"gold":5}']);

    unsub();
    assert.equal(listeners.has('storage'), false);
  } finally {
    globalThis.window = prevWindow;
  }
});

console.log(`${passed} storage checks passed`);
process.exit(0); // the broadcast channel would keep Node waiting
