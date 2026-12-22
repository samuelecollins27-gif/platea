/** In-memory localStorage for unit tests, with an optional size limit like a full phone. */
export function fakeStorage(limit = Infinity): Storage {
  const m = new Map<string, string>()
  const size = () => [...m].reduce((n, [k, v]) => n + k.length + v.length, 0)
  return {
    get length() { return m.size },
    key: (i) => [...m.keys()][i] ?? null,
    getItem: (k) => m.get(k) ?? null,
    setItem: (k, v) => {
      const before = m.get(k)
      m.set(k, String(v))
      if (size() <= limit) return
      if (before === undefined) m.delete(k); else m.set(k, before)
      throw new Error('QuotaExceededError')
    },
    removeItem: (k) => { m.delete(k) },
    clear: () => m.clear(),
  }
}
