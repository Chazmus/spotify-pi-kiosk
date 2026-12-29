import "@testing-library/jest-dom/vitest";

function createMemoryStorage() {
  const store = new Map();
  return {
    get length() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    getItem(key) {
      const k = String(key);
      return store.has(k) ? store.get(k) : null;
    },
    key(index) {
      return Array.from(store.keys())[index] ?? null;
    },
    removeItem(key) {
      store.delete(String(key));
    },
    setItem(key, value) {
      store.set(String(key), String(value));
    }
  };
}

if (typeof window !== "undefined") {
  let hasWorkingStorage = false;
  try {
    hasWorkingStorage =
      typeof window.localStorage?.getItem === "function" &&
      typeof window.localStorage?.setItem === "function" &&
      typeof window.localStorage?.clear === "function";
  } catch {
    hasWorkingStorage = false;
  }

  if (!hasWorkingStorage) {
    const storage = createMemoryStorage();
    Object.defineProperty(window, "localStorage", {
      value: storage,
      configurable: true,
      writable: true
    });
    if (globalThis !== window) {
      Object.defineProperty(globalThis, "localStorage", {
        value: storage,
        configurable: true,
        writable: true
      });
    }
  }
}
