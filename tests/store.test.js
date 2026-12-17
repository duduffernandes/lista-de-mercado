import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";

const mem = new Map();
globalThis.localStorage = {
  getItem: (k) => (mem.has(k) ? mem.get(k) : null),
  setItem: (k, v) => mem.set(k, String(v)),
};
const { initStore, write, flush, pendingCount } = await import("../js/store.js");

function fakeSb(state) {
  return {
    from(table) {
      const call = (kind, data, id) => {
        if (state.offline) return Promise.reject(new TypeError("Failed to fetch"));
        state.calls.push({ table, kind, data, id });
        return Promise.resolve({ error: null });
      };
      return {
        insert: (data) => call("insert", data),
        update: (data) => ({ eq: (_c, id) => call("update", data, id) }),
        delete: () => ({ eq: (_c, id) => call("delete", null, id) }),
      };
    },
  };
}

let s;
beforeEach(() => {
  mem.clear();
  s = { offline: false, calls: [] };
  initStore(fakeSb(s), "u1");
});

test("online: envia direto", async () => {
  const r = await write("items", "update", "a", { checked: true });
  assert.equal(r.queued, false);
  assert.equal(s.calls.length, 1);
});

test("offline: enfileira, junta marcações e envia ao reconectar", async () => {
  s.offline = true;
  await write("items", "insert", "a", { id: "a", name: "Banana" });
  await write("items", "update", "a", { checked: true });
  await write("items", "update", "b", { checked: true });
  await write("items", "update", "b", { checked: false });
  assert.equal(pendingCount(), 2);
  s.offline = false;
  await flush();
  assert.equal(pendingCount(), 0);
  assert.deepEqual(s.calls.map((c) => [c.kind, c.data?.checked]), [["insert", true], ["update", false]]);
});

test("offline: inserir e excluir o mesmo item não envia nada", async () => {
  s.offline = true;
  await write("items", "insert", "x", { id: "x" });
  await write("items", "delete", "x");
  assert.equal(pendingCount(), 0);
});
