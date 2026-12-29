import { describe, expect, it } from "vitest";
import {
  applyLocalPlayerHint,
  applyPlayerOptimistic,
  mergePlayerState,
  nextRepeat,
  normalizeQueueEntries,
  shouldOpenNowPlaying,
  shouldShowUpNext
} from "./playerState.js";

describe("shouldShowUpNext", () => {
  it("shows only during the final 15 seconds of idle focus mode", () => {
    const base = {
      focusActive: true,
      isPlaying: true,
      repeat: "off",
      deviceHintVisible: false,
      nextTrack: { id: "q1", name: "Left To Right" },
      duration: 180000,
      progress: 165000
    };

    expect(shouldShowUpNext(base)).toBe(true);
    expect(shouldShowUpNext({ ...base, progress: 179500 })).toBe(true);
    expect(shouldShowUpNext({ ...base, progress: 164999 })).toBe(false);
    expect(shouldShowUpNext({ ...base, focusActive: false })).toBe(false);
    expect(shouldShowUpNext({ ...base, isPlaying: false })).toBe(false);
    expect(shouldShowUpNext({ ...base, repeat: "track" })).toBe(false);
    expect(shouldShowUpNext({ ...base, deviceHintVisible: true })).toBe(false);
    expect(shouldShowUpNext({ ...base, duration: 29000, progress: 25000 })).toBe(false);
    expect(shouldShowUpNext({ ...base, nextTrack: null })).toBe(false);
  });
});

describe("mergePlayerState", () => {
  const current = { item: { id: "t1" }, is_playing: false };

  it("accepts incoming state when it has an item or is playing", () => {
    const withItem = { item: { id: "t2" }, is_playing: false };
    expect(mergePlayerState(current, withItem, 1000, 2000)).toBe(withItem);

    const playing = { item: null, is_playing: true };
    expect(mergePlayerState(current, playing, 1000, 2000)).toBe(playing);
  });

  it("preserves current item within the grace window when incoming is empty", () => {
    const empty = { item: null, is_playing: false };
    expect(mergePlayerState(current, empty, 1000, 5000)).toBe(current);
    expect(mergePlayerState(current, empty, 1000, 9000)).toBe(empty);
  });
});

describe("applyPlayerOptimistic", () => {
  const base = {
    is_playing: false,
    shuffle_state: false,
    repeat_state: "off",
    progress_ms: 0,
    device: { volume_percent: 40 }
  };

  it("updates play, pause, shuffle, repeat, seek, and clamped volume", () => {
    expect(applyPlayerOptimistic(base, "/api/player/play").is_playing).toBe(true);
    expect(applyPlayerOptimistic({ ...base, is_playing: true }, "/api/player/pause").is_playing).toBe(false);
    expect(applyPlayerOptimistic(base, "/api/player/shuffle", { state: true }).shuffle_state).toBe(true);
    expect(applyPlayerOptimistic(base, "/api/player/repeat", { state: "track" }).repeat_state).toBe("track");
    expect(applyPlayerOptimistic(base, "/api/player/seek", { positionMs: 12345 }).progress_ms).toBe(12345);
    expect(applyPlayerOptimistic(base, "/api/player/volume", { percent: 140 }).device.volume_percent).toBe(100);
    expect(applyPlayerOptimistic(base, "/api/player/volume", { percent: -5 }).device.volume_percent).toBe(0);
    expect(applyPlayerOptimistic(null, "/api/player/play")).toBeNull();
  });

  it("matches only the /play command endpoint, not /api/player/* siblings", () => {
    expect(shouldOpenNowPlaying("/api/player/play")).toBe(true);
    expect(shouldOpenNowPlaying("/api/player/play?foo=1")).toBe(true);
    expect(shouldOpenNowPlaying("/api/player/pause")).toBe(false);
    expect(shouldOpenNowPlaying("/api/player/shuffle")).toBe(false);
    expect(shouldOpenNowPlaying("/api/player/repeat")).toBe(false);
    expect(shouldOpenNowPlaying("/api/player/volume")).toBe(false);
  });
});

describe("applyLocalPlayerHint", () => {
  const base = {
    is_playing: false,
    progress_ms: 1000,
    item: { id: "t1" },
    device: { volume_percent: 50 }
  };

  it("handles playback lifecycle and volume hints safely", () => {
    expect(applyLocalPlayerHint(base, null)).toBe(base);
    expect(applyLocalPlayerHint(base, { PLAYER_EVENT: "playing", POSITION_MS: "2500" })).toMatchObject({
      is_playing: true,
      progress_ms: 2500
    });
    expect(applyLocalPlayerHint({ ...base, is_playing: true }, { PLAYER_EVENT: "paused" }).is_playing).toBe(false);
    expect(applyLocalPlayerHint({ ...base, is_playing: true }, { PLAYER_EVENT: "stopped" }).is_playing).toBe(false);
    expect(applyLocalPlayerHint(base, { PLAYER_EVENT: "changed" }).is_playing).toBe(true);
    expect(applyLocalPlayerHint(base, { PLAYER_EVENT: "volume_set", VOLUME: "120" }).device.volume_percent).toBe(100);
  });
});

describe("nextRepeat and normalizeQueueEntries", () => {
  it("cycles repeat states off -> context -> track -> off", () => {
    expect(nextRepeat("off")).toBe("context");
    expect(nextRepeat("context")).toBe("track");
    expect(nextRepeat("track")).toBe("off");
  });

  it("dedupes queue entries, excludes current track, and caps at 15", () => {
    const queue = [
      { id: "current" },
      { id: "t1" },
      { id: "t1" },
      { id: "" },
      ...Array.from({ length: 20 }, (_, i) => ({ id: `x-${i}` }))
    ];
    const result = normalizeQueueEntries({ queue }, "current");
    expect(result).toHaveLength(15);
    expect(result[0].id).toBe("t1");
    expect(result.some((t) => t.id === "current")).toBe(false);
  });
});
