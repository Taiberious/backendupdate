// Simple in-memory cache with TTL (Time To Live) support
const store = new Map();

module.exports = {
  get: (key) => {
    if (!store.has(key)) return null;

    const record = store.get(key);
    const now = Date.now();

    // Check if the cache entry has expired
    if (now > record.expiresAt) {
      store.delete(key);
      return null;
    }

    return record.value;
  },

  set: (key, value, ttlMs = 15000) => {
    const expiresAt = Date.now() + ttlMs;
    store.set(key, { value, expiresAt });
  },

  delete: (key) => {
    store.delete(key);
  },

  clear: () => {
    store.clear();
  }
};
