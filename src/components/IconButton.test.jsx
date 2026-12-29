import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { IconButton } from "./IconButton.jsx";

describe("IconButton", () => {
  afterEach(() => {
    cleanup();
  });

  it("defaults to type='button' and monochrome styling across variants", () => {
    const { rerender } = render(<IconButton aria-label="Action" />);
    const button = screen.getByRole("button", { name: "Action" });
    expect(button).toHaveAttribute("type", "button");
    expect(button).toHaveClass("iconBtn", "iconBtn--glass", "iconBtn--md");
    expect(button).not.toHaveClass("is-toggle-active");

    rerender(<IconButton variant="glyph" aria-label="Action" />);
    expect(button).toHaveClass("iconBtn--glyph");
    expect(button).not.toHaveClass("is-toggle-active");

    rerender(<IconButton variant="rail" aria-label="Action" />);
    expect(button).toHaveClass("iconBtn--rail");
    expect(button).not.toHaveClass("is-toggle-active");
  });

  it("applies toggle-active green class only on variant='glyph'", () => {
    const { rerender } = render(
      <IconButton variant="glyph" toggleActive aria-label="Shuffle" />
    );
    const button = screen.getByRole("button", { name: "Shuffle" });
    expect(button).toHaveClass("is-toggle-active");

    rerender(<IconButton variant="glass" toggleActive aria-label="Shuffle" />);
    expect(button).not.toHaveClass("is-toggle-active");

    rerender(<IconButton variant="rail" toggleActive aria-label="Shuffle" />);
    expect(button).not.toHaveClass("is-toggle-active");
  });

  it("uses monochrome is-active state on glass and rail variants", () => {
    const { rerender } = render(
      <IconButton variant="glass" active aria-label="Queue" />
    );
    const button = screen.getByRole("button", { name: "Queue" });
    expect(button).toHaveClass("is-active");
    expect(button).not.toHaveClass("is-toggle-active");

    rerender(<IconButton variant="rail" active aria-label="Queue" />);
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
