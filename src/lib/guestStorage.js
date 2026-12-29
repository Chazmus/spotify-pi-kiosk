export const GUEST_ID_STORAGE_KEY = "jukebox_guest_id";
export const GUEST_NAME_STORAGE_KEY = "jukebox_guest_name";

export function loadOrCreateGuestId() {
  const existing = readStorage(GUEST_ID_STORAGE_KEY);
  if (existing && /^[A-Za-z0-9_-]{8,64}$/.test(existing)) {
    return existing;
  }
  const next =
    typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
      ? crypto.randomUUID().replace(/-/g, "")
      : `g_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 12)}`;
  writeStorage(GUEST_ID_STORAGE_KEY, next);
  return next;
}

export function readStorage(key) {
  try {
    return window.localStorage.getItem(key) || "";
  } catch (_error) {
    return "";
  }
}

export function writeStorage(key, value) {
  try {
    window.localStorage.setItem(key, value);
  } catch (_error) {
  }
}
