import "./IconButton.css";

export function IconButton({
  variant = "glass",
  size = "md",
  round = false,
  active = false,
  toggleActive = false,
  className = "",
  type = "button",
  children,
  ...rest
}) {
  const isToggleActive = variant === "glyph" && Boolean(toggleActive);
  const classes = [
    "iconBtn",
    `iconBtn--${variant}`,
    `iconBtn--${size}`,
    round ? "iconBtn--round" : "",
    active ? "is-active" : "",
    isToggleActive ? "is-toggle-active" : "",
    className
  ].filter(Boolean).join(" ");

  return (
    <button type={type} className={classes} {...rest}>
      {children}
    </button>
  );
}
