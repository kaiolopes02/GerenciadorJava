import { api } from "./api";

export interface QueuedTx {
  id: string;
  payload: Record<string, unknown>;
}

const KEY = "mf-outbox-v1";

function read(): QueuedTx[] {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as QueuedTx[]) : [];
  } catch {
    return [];
  }
}

let items = read();
const listeners = new Set<() => void>();

function commit(next: QueuedTx[]) {
  items = next;
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    // armazenamento cheio ou bloqueado: a fila segue só em memória
  }
  listeners.forEach((listener) => listener());
}

export const outbox = {
  subscribe(listener: () => void) {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  },
  count() {
    return items.length;
  },
  enqueue(payload: Record<string, unknown>) {
    commit([...items, { id: crypto.randomUUID(), payload }]);
  },
  remove(id: string) {
    commit(items.filter((item) => item.id !== id));
  },
  /** Some com os dados financeiros pendentes deste aparelho (sair ou apagar conta). */
  clear() {
    commit([]);
  }
};

/** Envia a fila em ordem. Para no primeiro erro para não duplicar lançamentos. */
let draining = false;

export async function drain(): Promise<number> {
  if (draining) return 0;
  draining = true;
  let sent = 0;
  try {
    for (const item of items) {
      try {
        await api("/transactions", { method: "POST", body: JSON.stringify(item.payload) });
        outbox.remove(item.id);
        sent++;
      } catch {
        break;
      }
    }
  } finally {
    draining = false;
  }
  return sent;
}
