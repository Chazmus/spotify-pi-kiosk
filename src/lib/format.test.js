import { describe, expect, it } from "vitest";
import {
  artists,
  contextName,
  formatMs,
  formatShortWait,
  largestImage,
  readableType
} from "./format.js";

describe("format helpers", () => {
  it("formats milliseconds and short waits", () => {
    expect(formatMs(0)).toBe("0:00");
    expect(formatMs(187900)).toBe("3:07");
    expect(formatMs(-5000)).toBe("0:00");
    expect(formatShortWait(1000)).toBe("1s");
    expect(formatShortWait(59000)).toBe("59s");
    expect(formatShortWait(61000)).toBe("2m");
  });

  it("selects the largest image and formats artists and types", () => {
    const images = [
      { url: "small.jpg", width: 64 },
      { url: "large.jpg", width: 640 },
      { url: "mid.jpg", width: 300 }
    ];
    expect(largestImage(images)).toEqual({ url: "large.jpg", width: 640 });
    expect(largestImage([])).toBeNull();
    expect(artists({ artists: [{ name: "A" }, { name: "B" }] })).toBe("A, B");
    expect(readableType({ type: "track" })).toBe("Track");
  });

  it("resolves contextName from explicit labels and fallbacks", () => {
    expect(
      contextName({ context_label: { type: "song radio", name: "Wave" } }, {})
    ).toEqual({ type: "song radio", name: "Wave" });
    expect(
      contextName({ context: { type: "album" } }, { album: { name: "Cycles" } })
    ).toEqual({ type: "album", name: "Cycles" });
    expect(
      contextName({ context: { type: "collection" } }, {})
    ).toEqual({ type: "your library", name: "Liked Songs" });
    expect(
      contextName({ device: { name: "Kitchen" } }, {})
    ).toEqual({ type: "Spotify", name: "Kitchen" });
  });
});
