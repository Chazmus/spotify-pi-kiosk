const TRACK_URI_RE = /^spotify:track:([A-Za-z0-9]+)$/;
const GUEST_ID_RE = /^[A-Za-z0-9_-]{8,64}$/;
// eslint-disable-next-line no-control-regex
const CONTROL_CHARS_RE = /[\u0000-\u001F\u007F]/g;

export function parseTrackUri(uri) {
  const value = String(uri || "").trim();
  const match = TRACK_URI_RE.exec(value);
  if (!match) return null;
  return { uri: value, trackId: match[1] };
}

export function sanitizeGuestName(name) {
  return String(name || "")
    .replace(CONTROL_CHARS_RE, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 24);
}

export function sanitizeTrackName(name) {
  return String(name || "")
    .replace(CONTROL_CHARS_RE, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 120);
}

export function resolveGuestKey(req) {
  const rawHeader = req?.get?.("x-guest-id") ?? req?.headers?.["x-guest-id"];
  const guestId = String(Array.isArray(rawHeader) ? rawHeader[0] : rawHeader || "").trim();
  if (GUEST_ID_RE.test(guestId)) {
    return `guest:${guestId}`;
  }
  const address = String(req?.socket?.remoteAddress || "unknown").replace(/^::ffff:/, "");
  return `ip:${address || "unknown"}`;
}

export class GuestQueueManager {
  constructor({
    maxRequests = 3,
    windowMs = 600_000,
    attributionTtlMs = 2 * 60 * 60 * 1000,
    nowFn = () => Date.now()
  } = {}) {
    this.maxRequests = Math.max(1, Number(maxRequests) || 3);
    this.windowMs = Math.max(10_000, Number(windowMs) || 600_000);
    this.attributionTtlMs = Math.max(60_000, Number(attributionTtlMs) || 2 * 60 * 60 * 1000);
    this.nowFn = nowFn;
    this.requestLog = new Map();
    this.pendingByTrackId = new Map();
    this.activeTrack = null;
    this.lastObservedPlayingId = null;
  }

  now() {
    return this.nowFn();
  }

  pruneExpiredPending(now = this.now()) {
    const cutoff = now - this.attributionTtlMs;
    for (const [trackId, entries] of this.pendingByTrackId.entries()) {
      const fresh = entries.filter((entry) => entry.queuedAt > cutoff);
      if (fresh.length) {
        this.pendingByTrackId.set(trackId, fresh);
      } else {
        this.pendingByTrackId.delete(trackId);
      }
    }
  }

  getRateLimitStatus(guestKey, now = this.now()) {
    const cutoff = now - this.windowMs;
    const recent = (this.requestLog.get(guestKey) || []).filter((ts) => ts > cutoff);
    if (recent.length) {
      this.requestLog.set(guestKey, recent);
    } else {
      this.requestLog.delete(guestKey);
    }
    const remaining = Math.max(0, this.maxRequests - recent.length);
    const allowed = remaining > 0;
    const retryAfterMs = allowed || !recent.length
      ? 0
      : Math.max(0, recent[0] + this.windowMs - now);
    return {
      allowed,
      max: this.maxRequests,
      remaining,
      windowMs: this.windowMs,
      retryAfterMs
    };
  }

  isTrackBlockedAsDuplicate(trackId) {
    if (!trackId) return false;
    this.pruneExpiredPending();
    if (this.lastObservedPlayingId === trackId) return true;
    return Boolean(this.pendingByTrackId.get(trackId)?.length);
  }

  recordQueuedTrack({ guestKey, trackId, requestedBy }) {
    const now = this.now();
    this.pruneExpiredPending(now);
    const statusBefore = this.getRateLimitStatus(guestKey, now);
    const existingLog = this.requestLog.get(guestKey) || [];
    existingLog.push(now);
    this.requestLog.set(guestKey, existingLog);

    if (trackId) {
      const entries = this.pendingByTrackId.get(trackId) || [];
      entries.push({
        requestedBy: sanitizeGuestName(requestedBy) || "Guest",
        queuedAt: now
      });
      this.pendingByTrackId.set(trackId, entries);
    }

    const remaining = Math.max(0, this.maxRequests - existingLog.length);
    const retryAfterMs = remaining > 0
      ? 0
      : Math.max(0, existingLog[0] + this.windowMs - now);
    return {
      allowed: remaining > 0,
      max: statusBefore.max,
      remaining,
      windowMs: statusBefore.windowMs,
      retryAfterMs
    };
  }

  syncNowPlaying(currentTrackId) {
    const now = this.now();
    this.pruneExpiredPending(now);
    if (!currentTrackId || currentTrackId === this.lastObservedPlayingId) {
      return;
    }
    this.lastObservedPlayingId = currentTrackId;
    const entries = this.pendingByTrackId.get(currentTrackId);
    if (entries?.length) {
      const next = entries.shift();
      if (!entries.length) {
        this.pendingByTrackId.delete(currentTrackId);
      }
      this.activeTrack = {
        trackId: currentTrackId,
        requestedBy: next.requestedBy,
        startedAt: now
      };
    } else {
      this.activeTrack = null;
    }
  }

  enrichState(state) {
    const trackId = state?.item?.id;
    if (!trackId) return state;
    this.syncNowPlaying(trackId);
    if (this.activeTrack?.trackId === trackId) {
      return {
        ...state,
        item: {
          ...state.item,
          requestedBy: this.activeTrack.requestedBy
        }
      };
    }
    return state;
  }

  enrichQueue(queueData) {
    if (!queueData) return queueData;
    const now = this.now();
    this.pruneExpiredPending(now);

    if (queueData.currently_playing?.id) {
      this.syncNowPlaying(queueData.currently_playing.id);
    }

    const currentlyPlaying =
      queueData.currently_playing?.id &&
      this.activeTrack?.trackId === queueData.currently_playing.id
        ? {
            ...queueData.currently_playing,
            requestedBy: this.activeTrack.requestedBy
          }
        : queueData.currently_playing;

    const cursors = new Map();
    const queue = Array.isArray(queueData.queue)
      ? queueData.queue.map((track) => {
          if (!track?.id) return track;
          const entries = this.pendingByTrackId.get(track.id);
          if (!entries?.length) return track;
          const cursor = cursors.get(track.id) || 0;
          if (cursor >= entries.length) return track;
          cursors.set(track.id, cursor + 1);
          return {
            ...track,
            requestedBy: entries[cursor].requestedBy
          };
        })
      : queueData.queue;

    return {
      ...queueData,
      ...(currentlyPlaying !== undefined ? { currently_playing: currentlyPlaying } : {}),
      queue
    };
  }
}
