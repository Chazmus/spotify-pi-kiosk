import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { TrackRow } from "./TrackRow.jsx";

describe("TrackRow", () => {
  afterEach(() => {
    cleanup();
  });

  it("renders sibling buttons with no nested <button> elements when interactive", () => {
    const onSelect = vi.fn();
    const onQueue = vi.fn();
    const { container } = render(
      <TrackRow
        title="Wave"
        subtitle="Antonio Carlos Jobim"
        duration="2:56"
        onSelect={onSelect}
        trailing={
          <button type="button" onClick={onQueue}>
            Queue Wave
          </button>
        }
      />
    );

    expect(container.querySelector("button button")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: /Wave.*Antonio Carlos Jobim/i }));
    expect(onSelect).toHaveBeenCalledTimes(1);
    expect(onQueue).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "Queue Wave" }));
    expect(onQueue).toHaveBeenCalledTimes(1);
    expect(onSelect).toHaveBeenCalledTimes(1);
  });

  it("renders non-interactive main content when onSelect is omitted", () => {
    const onQueue = vi.fn();
    const { container } = render(
      <TrackRow
        variant="card"
        title="Veridis Quo"
        subtitle="Daft Punk"
        onSelect={null}
        trailing={
          <button type="button" onClick={onQueue}>
            Queue
          </button>
        }
      />
    );

    const buttons = screen.getAllByRole("button");
    expect(buttons).toHaveLength(1);
    expect(buttons[0]).toHaveTextContent("Queue");
    expect(container.querySelector("button.uiTrackRowMain")).toBeNull();
  });

  it("renders index, duration, requester label, and fallback artwork", () => {
    const { container } = render(
      <TrackRow
        index={1}
        showArt
        artUrl=""
        artSize="md"
        title="One More Time"
        subtitle="Daft Punk"
        duration="5:20"
        requester="Jo"
      />
    );

    expect(screen.getByText("1")).toBeInTheDocument();
    expect(screen.getByText("5:20")).toBeInTheDocument();
    expect(screen.getByText("Requested by Jo")).toBeInTheDocument();
    expect(container.querySelector(".uiTrackRowArt--fallback")).not.toBeNull();
  });
});
