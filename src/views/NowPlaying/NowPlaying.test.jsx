import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { NowPlaying } from "./NowPlaying.jsx";

function renderNowPlaying(disallows = {}) {
  return render(
    <NowPlaying
      item={{
        id: "t1",
        uri: "spotify:track:t1",
        name: "Wave",
        duration_ms: 180000,
        artists: [{ name: "Lisa Ono" }],
        album: { name: "Pretty World", images: [] },
        saved: false
      }}
      image={null}
      player={{
        is_playing: true,
        shuffle_state: false,
        repeat_state: "off",
        device: { name: "Kitchen", volume_percent: 50 },
        actions: { disallows }
      }}
      progress={30000}
      isDemo
      isPlaying
      focused={false}
      deviceName="Kitchen"
      deviceHintEnabled={false}
      deviceHintIntervalMs={300000}
      guestEnabled={false}
      guestQrOpen={false}
      queueRefreshTick={0}
      radioEnabled
      radioLoading={false}
      onOpenGuestQr={vi.fn()}
      onStartRadio={vi.fn()}
      onCommand={vi.fn()}
      onPlayTrack={vi.fn()}
      onToggleSaved={vi.fn()}
      onLibrary={vi.fn()}
    />
  );
}

describe("NowPlaying disallowed actions", () => {
  afterEach(() => {
    cleanup();
  });

  it("enables Shuffle and Repeat when not disallowed", () => {
    renderNowPlaying({});
    expect(screen.getByRole("button", { name: "Shuffle" })).not.toBeDisabled();
    expect(screen.getByRole("button", { name: "Repeat" })).not.toBeDisabled();
  });

  it("disables Shuffle when toggling_shuffle is disallowed", () => {
    renderNowPlaying({ toggling_shuffle: true });
    expect(screen.getByRole("button", { name: "Shuffle" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Shuffle" })).toHaveAttribute(
      "title",
      "Shuffle unavailable"
    );
    expect(screen.getByRole("button", { name: "Repeat" })).not.toBeDisabled();
  });

  it("disables Repeat only when both repeat toggles are disallowed", () => {
    renderNowPlaying({ toggling_repeat_context: true });
    expect(screen.getByRole("button", { name: "Repeat" })).not.toBeDisabled();

    cleanup();
    renderNowPlaying({
      toggling_repeat_context: true,
      toggling_repeat_track: true
    });
    expect(screen.getByRole("button", { name: "Repeat" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Repeat" })).toHaveAttribute(
      "title",
      "Repeat unavailable"
    );
  });
});
