import { describe, expect, it } from "vitest";
import {
  GuestQueueManager,
  parseTrackUri,
  resolveGuestKey,
  sanitizeGuestName,
  sanitizeTrackName
} from "./guestQueue.js";

describe("guestQueue helpers", () => {
  it("validates track URIs strictly", () => {
    expect(parseTrackUri("spotify:track:4uLU6hMCjMI75M1A2tKUQC")).toEqual({
      uri: "spotify:track:4uLU6hMCjMI75M1A2tKUQC",
      trackId: "4uLU6hMCjMI75M1A2tKUQC"
    });
    expect(parseTrackUri("spotify:album:12345")).toBeNull();
    expect(parseTrackUri("spotify:playlist:12345")).toBeNull();
    expect(parseTrackUri("spotify:track:abc?si=1")).toBeNull();
    expect(parseTrackUri("https://open.spotify.com/track/123")).toBeNull();
    expect(parseTrackUri("")).toBeNull();
  });

  it("sanitizes guest and track names", () => {
    expect(sanitizeGuestName("  Sam\t\n  Smith \u0007 ")).toBe("Sam Smith");
    expect(sanitizeGuestName("A".repeat(40))).toHaveLength(24);
    expect(sanitizeGuestName("   ")).toBe("");
    expect(sanitizeTrackName("Track\u0000\nName")).toBe("Track Name");
  });

  it("resolves guest key from header or falls back to remote IP", () => {
    expect(
      resolveGuestKey({
        headers: { "x-guest-id": "guest_12345678" },
        socket: { remoteAddress: "::ffff:192.168.0.50" }
      })
    ).toBe("guest:guest_12345678");

    expect(
      resolveGuestKey({
        headers: { "x-guest-id": "bad" },
        socket: { remoteAddress: "::ffff:192.168.0.50" }
      })
    ).toBe("ip:192.168.0.50");
  });
});

describe("GuestQueueManager", () => {
  it("enforces sliding-window rate limits and recovers after the window elapses", () => {
    let clock = 1_000_000;
    const manager = new GuestQueueManager({
      maxRequests: 3,
      windowMs: 600_000,
      nowFn: () => clock
    });

    expect(manager.getRateLimitStatus("guest:one")).toMatchObject({
      allowed: true,
      remaining: 3,
      retryAfterMs: 0
    });

    manager.recordQueuedTrack({ guestKey: "guest:one", trackId: "t1", requestedBy: "Sam" });
    clock += 10_000;
    manager.recordQueuedTrack({ guestKey: "guest:one", trackId: "t2", requestedBy: "Sam" });
    clock += 10_000;
    const third = manager.recordQueuedTrack({
      guestKey: "guest:one",
      trackId: "t3",
      requestedBy: "Sam"
    });
    expect(third.allowed).toBe(false);
    expect(third.remaining).toBe(0);
    expect(third.retryAfterMs).toBe(580_000);

    const blocked = manager.getRateLimitStatus("guest:one");
    expect(blocked.allowed).toBe(false);
    expect(blocked.retryAfterMs).toBe(580_000);

    clock += 580_001;
    const recovered = manager.getRateLimitStatus("guest:one");
    expect(recovered.allowed).toBe(true);
    expect(recovered.remaining).toBe(1);
    expect(recovered.retryAfterMs).toBe(0);
  });

  it("blocks duplicate tracks that are pending or currently playing", () => {
    const manager = new GuestQueueManager();
    manager.recordQueuedTrack({ guestKey: "g1", trackId: "t1", requestedBy: "Alex" });
    expect(manager.isTrackBlockedAsDuplicate("t1")).toBe(true);
    expect(manager.isTrackBlockedAsDuplicate("t2")).toBe(false);

    manager.enrichState({ item: { id: "t1", name: "Song 1" } });
    expect(manager.isTrackBlockedAsDuplicate("t1")).toBe(true);

    manager.enrichState({ item: { id: "t2", name: "Song 2" } });
    expect(manager.isTrackBlockedAsDuplicate("t1")).toBe(false);
    expect(manager.isTrackBlockedAsDuplicate("t2")).toBe(true);
  });

  it("promotes attribution from queue to now playing and clears it on next track", () => {
    let clock = 1_000_000;
    const manager = new GuestQueueManager({
      attributionTtlMs: 300_000,
      nowFn: () => clock
    });

    manager.recordQueuedTrack({ guestKey: "g1", trackId: "track-a", requestedBy: "Sam" });
    manager.recordQueuedTrack({ guestKey: "g2", trackId: "track-b", requestedBy: "Jo" });

    const queueBefore = manager.enrichQueue({
      currently_playing: { id: "host-track", name: "Host Song" },
      queue: [
        { id: "track-a", name: "Song A" },
        { id: "other", name: "Other" },
        { id: "track-b", name: "Song B" }
      ]
    });
    expect(queueBefore.queue[0].requestedBy).toBe("Sam");
    expect(queueBefore.queue[1].requestedBy).toBeUndefined();
    expect(queueBefore.queue[2].requestedBy).toBe("Jo");

    // Repeated queue polls remain non-destructive.
    const queueAgain = manager.enrichQueue({
      queue: [{ id: "track-a", name: "Song A" }]
    });
    expect(queueAgain.queue[0].requestedBy).toBe("Sam");

    // When track-a begins playing, attribution stays pinned across repeated polls.
    const playingA1 = manager.enrichState({ item: { id: "track-a", name: "Song A" } });
    const playingA2 = manager.enrichState({ item: { id: "track-a", name: "Song A" } });
    expect(playingA1.item.requestedBy).toBe("Sam");
    expect(playingA2.item.requestedBy).toBe("Sam");

    // Expired pending attribution is cleaned up before track-b plays.
    clock += 300_001;
    const playingB = manager.enrichState({ item: { id: "track-b", name: "Song B" } });
    expect(playingB.item.requestedBy).toBeUndefined();

    // And a normal host track clears active attribution.
    const playingHost = manager.enrichState({ item: { id: "host-2", name: "Host 2" } });
    expect(playingHost.item.requestedBy).toBeUndefined();
  });
});
