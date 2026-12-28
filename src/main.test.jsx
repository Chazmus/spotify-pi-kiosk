import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { App } from "./main.jsx";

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

  it("renders library view and opens the All Playlists grid", () => {
    const { container } = render(<App />);

    const playlistsHeading = screen.getByRole("button", { name: /Your Playlists/i });
    expect(playlistsHeading).toBeInTheDocument();

    fireEvent.click(playlistsHeading);

    expect(screen.getByText(/sorted by recently played/i)).toBeInTheDocument();
    expect(container.querySelector(".playlistsGrid")).not.toBeNull();
  });
});
