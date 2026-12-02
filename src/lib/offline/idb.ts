/**
 * Petite couche IndexedDB pour l'usage hors connexion : une file d'envois en attente (« outbox ») et un magasin
 * clé → valeur (« kv », la copie des écrans consultés). Si IndexedDB manque (navigation privée stricte), tout retombe
 * en mémoire : l'application marche, mais rien ne survit à la fermeture de l'onglet.
 */
const DB_NAME = "buildflow-offline";
const DB_VERSION = 1;
export type StoreName = "outbox" | "kv";

let dbPromise: Promise<IDBDatabase | null> | null = null;
const memory: Record<StoreName, Map<string, unknown>> = { outbox: new Map(), kv: new Map() };

function open(): Promise<IDBDatabase | null> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve) => {
    try {
      if (typeof indexedDB === "undefined") return resolve(null);
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains("outbox")) db.createObjectStore("outbox");
        if (!db.objectStoreNames.contains("kv")) db.createObjectStore("kv");
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
      req.onblocked = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
  return dbPromise;
}

function request<T>(store: StoreName, mode: IDBTransactionMode, work: (s: IDBObjectStore) => IDBRequest<T>, fallback: () => T): Promise<T> {
  return open().then(
    (db) =>
      new Promise<T>((resolve) => {
        if (!db) return resolve(fallback());
        try {
          const req = work(db.transaction(store, mode).objectStore(store));
          req.onsuccess = () => resolve(req.result);
          req.onerror = () => resolve(fallback());
        } catch {
          resolve(fallback());
        }
      }),
  );
}

export const idbGet = <T>(store: StoreName, key: string) => request<T | undefined>(store, "readonly", (s) => s.get(key) as IDBRequest<T | undefined>, () => memory[store].get(key) as T | undefined);

export const idbAll = <T>(store: StoreName) => request<T[]>(store, "readonly", (s) => s.getAll() as IDBRequest<T[]>, () => [...memory[store].values()] as T[]);

export function idbPut(store: StoreName, key: string, value: unknown): Promise<void> {
  return request<unknown>(store, "readwrite", (s) => s.put(value, key) as IDBRequest<unknown>, () => void memory[store].set(key, value)).then(() => undefined);
}

export function idbDelete(store: StoreName, key: string): Promise<void> {
  return request<unknown>(store, "readwrite", (s) => s.delete(key) as IDBRequest<unknown>, () => void memory[store].delete(key)).then(() => undefined);
}

export function idbClear(store: StoreName): Promise<void> {
  return request<unknown>(store, "readwrite", (s) => s.clear() as IDBRequest<unknown>, () => void memory[store].clear()).then(() => undefined);
}
