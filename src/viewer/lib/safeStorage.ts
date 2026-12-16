/** localStorage that never throws (sandboxed frames may deny it). Falls back to memory. */
const memory = new Map<string, string>();
const PREFIX = 'rootline:';

export const safeStorage = {
  get(key: string): string | null {
    try {
      const v = window.localStorage.getItem(PREFIX + key);
      return v ?? memory.get(key) ?? null;
    } catch {
      return memory.get(key) ?? null;
    }
  },
  set(key: string, value: string) {
    memory.set(key, value);
    try {
      window.localStorage.setItem(PREFIX + key, value);
    } catch {
      /* storage unavailable: memory only */
    }
  },
  /** for this visit only (sessionStorage), as get and set */
  sessionGet(key: string): string | null {
    try {
      return window.sessionStorage.getItem(PREFIX + key) ?? memory.get(`session:${key}`) ?? null;
    } catch {
      return memory.get(`session:${key}`) ?? null;
    }
  },
  sessionSet(key: string, value: string) {
    memory.set(`session:${key}`, value);
    try {
      window.sessionStorage.setItem(PREFIX + key, value);
    } catch {
      /* storage unavailable: memory only */
    }
  },
  getJSON<T>(key: string, fallback: T): T {
    const raw = this.get(key);
    if (!raw) return fallback;
    try {
      return JSON.parse(raw) as T;
    } catch {
      return fallback;
    }
  },
};
// marker for the artifact budget check: storage goes through this wrapper
(globalThis as Record<string, unknown>).__rootlineSafeStorage = true;
