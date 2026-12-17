// Acesso a dados com cache local e fila offline.
// Leituras: rede primeiro; sem rede, usa a última cópia salva.
// Escritas: tenta enviar; sem rede, entram numa fila e são reenviadas ao reconectar.

let sb = null;
let uid = "anon";
const listeners = new Set();

export function initStore(client, userId) {
  sb = client;
  uid = userId || "anon";
  emit();
}

export function onQueueChange(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
function emit() {
  for (const fn of listeners) fn(queue().length);
}

const k = (name) => `feira:${uid}:${name}`;
export function cacheGet(name, fallback = null) {
  try {
    const v = localStorage.getItem(k(name));
    return v == null ? fallback : JSON.parse(v);
  } catch {
    return fallback;
  }
}
export function cacheSet(name, value) {
  try {
    localStorage.setItem(k(name), JSON.stringify(value));
  } catch { /* armazenamento cheio: segue sem cache */ }
}

export function isNetErr(error) {
  if (!error) return false;
  if (typeof navigator !== "undefined" && navigator.onLine === false) return true;
  const msg = String(error.message || error);
  return /fetch|network|Load failed|NetworkError|ERR_INTERNET/i.test(msg);
}

/** Lê da rede e guarda no cache; sem rede, devolve o cache. */
export async function read(cacheName, query) {
  try {
    const { data, error } = await query();
    if (error) throw error;
    cacheSet(cacheName, data);
    return { data, offline: false };
  } catch (error) {
    if (isNetErr(error)) return { data: cacheGet(cacheName), offline: true };
    throw error;
  }
}

const queue = () => cacheGet("queue", []);
const saveQueue = (q) => { cacheSet("queue", q); emit(); };
export const pendingCount = () => queue().length;

function run(op) {
  const t = sb.from(op.table);
  if (op.kind === "insert") return t.insert(op.data);
  if (op.kind === "update") return t.update(op.data).eq("id", op.rowId);
  return t.delete().eq("id", op.rowId);
}

/** Junta operações sobre a mesma linha para não repetir envios. */
function enqueue(op) {
  const q = queue();
  const prev = q.findIndex((o) => o.table === op.table && o.rowId === op.rowId);
  if (prev !== -1) {
    const p = q[prev];
    if (op.kind === "update" && (p.kind === "insert" || p.kind === "update")) {
      p.data = { ...p.data, ...op.data };
      return saveQueue(q);
    }
    if (op.kind === "delete" && p.kind === "insert") {
      q.splice(prev, 1);
      return saveQueue(q);
    }
    if (op.kind === "delete") q.splice(prev, 1);
  }
  q.push(op);
  saveQueue(q);
}

/** Escreve agora ou enfileira. Retorna { queued } ; lança erro se o servidor recusar. */
export async function write(table, kind, rowId, data = null) {
  const op = { table, kind, rowId, data };
  if (queue().length) {
    // mantém a ordem: se já há fila, entra nela e tenta esvaziar
    enqueue(op);
    flush();
    return { queued: true };
  }
  try {
    const { error } = await run(op);
    if (error) throw error;
    return { queued: false };
  } catch (error) {
    if (!isNetErr(error)) throw error;
    enqueue(op);
    return { queued: true };
  }
}

let flushing = null;
/** Reenvia a fila em ordem. Para no primeiro erro de rede; descarta operações recusadas pelo servidor.
 *  Se for chamado durante um envio, roda de novo ao terminar (ex.: a rede voltou no meio). */
export function flush() {
  if (!sb) return Promise.resolve({ rejected: 0, left: queue().length });
  if (flushing) {
    return flushing.then(() => flush());
  }
  flushing = (async () => {
    let rejected = 0;
    while (queue().length) {
      const [op] = queue();
      try {
        const { error } = await run(op);
        if (error) throw error;
      } catch (error) {
        if (isNetErr(error)) break;
        rejected++;
      }
      saveQueue(queue().slice(1));
    }
    return { rejected, left: queue().length };
  })().finally(() => (flushing = null));
  return flushing;
}

if (typeof window !== "undefined") window.addEventListener("online", () => flush());
