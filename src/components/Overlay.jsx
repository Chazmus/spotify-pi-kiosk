import { useEffect } from "react";
import "./Overlay.css";

export function Overlay({
  open = true,
  keepMounted = false,
  as = "div",
  layer = "overlay",
  align = "center",
  label = "",
  backdropLabel = "",
  onClose,
  className = "",
  children,
  ...rest
}) {
  useEffect(() => {
    if (!open || !onClose) return undefined;
    const handleKeyDown = (event) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [open, onClose]);

  if (!open && !keepMounted) return null;

  const Tag = as;
  const classes = [
    "overlay",
    `overlay--layer-${layer}`,
    `overlay--${align}`,
    open ? "is-open" : "",
    className
  ].filter(Boolean).join(" ");

  return (
    <Tag
      className={classes}
      role="dialog"
      aria-modal={open ? "true" : undefined}
      aria-label={label || undefined}
      aria-hidden={!open || undefined}
      {...rest}
    >
      <button
        type="button"
        className="overlayBackdrop"
        aria-label={backdropLabel || (label ? `Close ${label}` : "Close")}
        tabIndex={open ? 0 : -1}
        onClick={onClose}
      />
      {children}
    </Tag>
  );
}
