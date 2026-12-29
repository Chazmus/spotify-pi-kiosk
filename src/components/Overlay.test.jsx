import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Overlay } from "./Overlay.jsx";

describe("Overlay", () => {
  afterEach(() => {
    cleanup();
  });

  it("closes on backdrop click and Escape key", () => {
    const onClose = vi.fn();
    render(
      <Overlay open label="Add to Queue" onClose={onClose}>
        <div>Modal body</div>
      </Overlay>
    );

    expect(screen.getByRole("dialog", { name: "Add to Queue" })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Close Add to Queue" }));
    expect(onClose).toHaveBeenCalledTimes(1);

    fireEvent.keyDown(window, { key: "Escape" });
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it("unmounts when closed by default", () => {
    const { container } = render(
      <Overlay open={false} label="Hidden" onClose={vi.fn()}>
        <div>Hidden body</div>
      </Overlay>
    );

    expect(container).toBeEmptyDOMElement();
  });

  it("stays mounted with aria-hidden and ignores Escape when keepMounted is true", () => {
    const onClose = vi.fn();
    const { container } = render(
      <Overlay open={false} keepMounted align="drawer" label="Up next" onClose={onClose}>
        <div>Drawer body</div>
      </Overlay>
    );

    const dialog = container.querySelector(".overlay");
    expect(dialog).not.toBeNull();
    expect(dialog).toHaveAttribute("aria-hidden", "true");
    expect(screen.getByText("Drawer body")).toBeInTheDocument();

    fireEvent.keyDown(window, { key: "Escape" });
    expect(onClose).not.toHaveBeenCalled();
  });
});
