import "./IconButton.css";

export function IconButton({
  variant = "glass",
  size = "md",
  round = false,
  active = false,
  className = "",
  type = "button",
  children,
  ...rest
}) {
  const classes = [
    "iconBtn",
    `iconBtn--${variant}`,
    `iconBtn--${size}`,
    round ? "iconBtn--round" : "",
    active ? "is-active" : "",
    className
  ].filter(Boolean).join(" ");

  return (
    <button type={type} className={classes} {...rest}>
      {children}
    </button>
  );
}
