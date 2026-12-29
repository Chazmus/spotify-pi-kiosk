import React from "react";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GuestApp } from "./guestApp.jsx";
import { App, shouldShowUpNext, UpNextCue } from "./main.jsx";

describe("App smoke test", () => {
  beforeEach(() => {
    window.history.replaceState({}, "", "/?demo=library");
    window.scrollTo = vi.fn();
    if (!window.matchMedia) {
      window.matchMedia = vi.fn().mockImplementation(() => ({
        matches: false,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn()
      }));
    }
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it("renders library view and opens the All Playlists grid", () => {
    const { container } = render(<App />);

    const playlistsHeading = screen.getByRole("button", { name: /Your Playlists/i });
    expect(playlistsHeading).toBeInTheDocument();

    fireEvent.click(playlistsHeading);

    expect(screen.getByText(/sorted by recently played/i)).toBeInTheDocument();
    expect(container.querySelector(".playlistsGrid")).not.toBeNull();
  });

  it("opens and closes the Guest Queue QR overlay", () => {
    render(<App />);

    const qrButton = screen.getByRole("button", { name: "Guest Queue" });
    fireEvent.click(qrButton);

    expect(screen.getByRole("dialog", { name: "Add to Queue" })).toBeInTheDocument();
    expect(screen.getByAltText("QR code to open Guest Queue")).toHaveAttribute(
      "src",
      "/api/guest/qr.svg"
    );
    expect(screen.getByText("http://192.168.0.174:4928/guest")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(screen.queryByRole("dialog", { name: "Add to Queue" })).not.toBeInTheDocument();
  });

  it("opens a playlist detail view, lists tracks, and queues a track", async () => {
    render(<App />);

    fireEvent.click(screen.getByRole("button", { name: /Chill Vibes/i }));

    expect(await screen.findByText("Wave")).toBeInTheDocument();
    expect(screen.getByText("Dindi")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Queue Wave" }));

    expect(await screen.findByRole("button", { name: "Queued Wave" })).toBeInTheDocument();
    expect(screen.getByText("Queued Wave")).toBeInTheDocument();
  });

  it("starts Song Radio from the Now Playing screen", async () => {
    window.history.replaceState({}, "", "/?demo=now");
    render(<App />);

    fireEvent.click(screen.getByRole("button", { name: "Song Radio" }));

    expect(await screen.findByText(/Playing from song radio/i)).toBeInTheDocument();
    expect(screen.getByText("Song Radio · My Way Of Life")).toBeInTheDocument();
  });
});

describe("Up Next lower-third cue", () => {
  afterEach(() => {
    cleanup();
  });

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

  it("renders metadata including requester and keeps content mounted while fading out", () => {
    const track = {
      id: "q1",
      name: "Left To Right",
      artists: [{ name: "KRITIKAL" }],
      requestedBy: "Flump",
      album: { images: [] }
    };

    const { container, rerender } = render(<UpNextCue track={track} visible={true} />);
    const cue = container.querySelector(".upNextCue");
    expect(cue).toHaveClass("is-visible");
    expect(cue).toHaveAttribute("aria-hidden", "false");
    expect(screen.getByText("Up next")).toBeInTheDocument();
    expect(screen.getByText("Left To Right")).toBeInTheDocument();
    expect(screen.getByText("KRITIKAL · Requested by Flump")).toBeInTheDocument();

    rerender(<UpNextCue track={null} visible={false} />);
    expect(cue).not.toHaveClass("is-visible");
    expect(cue).toHaveAttribute("aria-hidden", "true");
    expect(screen.getByText("Left To Right")).toBeInTheDocument();
  });
});

describe("GuestApp smoke test", () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it("renders guest status, searches tracks, queues one, and exposes no playback controls", async () => {
    const fetchMock = vi.fn(async (url, options = {}) => {
      const target = String(url);
      if (target.startsWith("/api/guest/status")) {
        return jsonResponse({
          enabled: true,
          authenticated: true,
          deviceName: "Kitchen Cambridge",
          nowPlaying: {
            id: "np-1",
            uri: "spotify:track:np1",
            name: "Around the World",
            artists: "Daft Punk",
            durationMs: 429000,
            image: null,
            isPlaying: true,
            requestedBy: "Sam"
          },
          queue: [
            {
              id: "q-1",
              uri: "spotify:track:q1",
              name: "One More Time",
              artists: "Daft Punk",
              durationMs: 320000,
              image: null,
              requestedBy: "Jo"
            }
          ],
          rateLimit: {
            allowed: true,
            max: 3,
            remaining: 3,
            windowMs: 600000,
            retryAfterMs: 0
          }
        });
      }
      if (target.startsWith("/api/guest/search")) {
        return jsonResponse({
          tracks: [
            {
              id: "t-42",
              uri: "spotify:track:t42",
              name: "Veridis Quo",
              artists: "Daft Punk",
              durationMs: 345000,
              image: null
            }
          ]
        });
      }
      if (target === "/api/guest/queue" && options.method === "POST") {
        return jsonResponse({
          ok: true,
          requestedBy: "Alex",
          rateLimit: {
            allowed: true,
            max: 3,
            remaining: 2,
            windowMs: 600000,
            retryAfterMs: 0
          }
        });
      }
      return jsonResponse({ error: "Not found" }, 404);
    });
    vi.stubGlobal("fetch", fetchMock);

    render(<GuestApp />);

    expect(await screen.findByText("Kitchen Cambridge")).toBeInTheDocument();
    expect(screen.getByText("Requested by Sam")).toBeInTheDocument();
    expect(screen.getByText("Requested by Jo")).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("Your name (optional)"), {
      target: { value: "Alex" }
    });
    fireEvent.change(screen.getByLabelText("Search Spotify tracks"), {
      target: { value: "Veridis" }
    });
    fireEvent.submit(screen.getByRole("button", { name: "Find" }).closest("form"));

    const queueButton = await screen.findByRole("button", { name: "Queue" });
    fireEvent.click(queueButton);

    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Queued" })).toBeInTheDocument();
    });

    const postCall = fetchMock.mock.calls.find(
      ([url, options]) => url === "/api/guest/queue" && options?.method === "POST"
    );
    expect(postCall).toBeTruthy();
    expect(JSON.parse(postCall[1].body)).toEqual({
      uri: "spotify:track:t42",
      guestName: "Alex",
      trackName: "Veridis Quo"
    });

    expect(screen.queryByRole("button", { name: /play|pause|skip|volume/i })).toBeNull();
  });
});

function jsonResponse(body, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    statusText: status === 200 ? "OK" : "Error",
    text: async () => JSON.stringify(body)
  };
}
