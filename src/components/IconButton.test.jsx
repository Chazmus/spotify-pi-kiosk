import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { IconButton } from "./IconButton.jsx";

describe("IconButton", () => {
  afterEach(() => {
    cleanup();
  });

  it("defaults to type='button' and resting monochrome classes across variants", () => {
    const { rerender } = render(<IconButton aria-label="Action" />);
    const button = screen.getByRole("button", { name: "Action" });
    expect(button).toHaveAttribute("type", "button");
    expect(button).toHaveClass("iconBtn", "iconBtn--glass", "iconBtn--md");
    expect(button).not.toHaveClass("is-active");

    rerender(<IconButton variant="glyph" aria-label="Action" />);
    expect(button).toHaveClass("iconBtn--glyph");
    expect(button).not.toHaveClass("is-active");

    rerender(<IconButton variant="rail" aria-label="Action" />);
    expect(button).toHaveClass("iconBtn--rail");
    expect(button).not.toHaveClass("is-active");
  });

  it("applies solid-white is-active state consistently across glyph, glass, and rail variants", () => {
    const { rerender } = render(
      <IconButton variant="glyph" active aria-label="Shuffle" />
    );
    const button = screen.getByRole("button", { name: "Shuffle" });
    expect(button).toHaveClass("is-active");
    expect(button).not.toHaveClass("is-toggle-active");

    rerender(<IconButton variant="glass" active aria-label="Shuffle" />);
    expect(button).toHaveClass("is-active");
    expect(button).not.toHaveClass("is-toggle-active");

    rerender(<IconButton variant="rail" active aria-label="Shuffle" />);
    expect(button).toHaveClass("is-active");
    expect(button).not.toHaveClass("is-toggle-active");
  });

  it("handles clicks and disabled state", () => {
    const onClick = vi.fn();
    const { rerender } = render(
      <IconButton aria-label="Play" onClick={onClick} />
    );
    const button = screen.getByRole("button", { name: "Play" });
    fireEvent.click(button);
    expect(onClick).toHaveBeenCalledTimes(1);

    rerender(<IconButton aria-label="Play" onClick={onClick} disabled />);
    expect(button).toBeDisabled();
    fireEvent.click(button);
    expect(onClick).toHaveBeenCalledTimes(1);
  });
});
