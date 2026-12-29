import "./EmptyState.css";

export function EmptyState({
  variant = "hero",
  icon = null,
  eyebrow = "",
  title,
  description = null,
  action = null,
  className = ""
}) {
  if (variant === "panel") {
    const classes = ["emptyPanel", className].filter(Boolean).join(" ");
    return (
      <section className={classes}>
        {eyebrow ? <p className="emptyPanelEyebrow">{eyebrow}</p> : null}
        <h1>{title}</h1>
        {description ? <p>{description}</p> : null}
        {action}
      </section>
    );
  }

  const classes = [
    "readyHero",
    variant === "compact" ? "small" : "",
    className
  ].filter(Boolean).join(" ");

  return (
    <div className={classes}>
      {icon ? <div className="placeholderDisc">{icon}</div> : null}
      <div>
        {eyebrow ? <p>{eyebrow}</p> : null}
        <h1>{title}</h1>
        {description ? <span>{description}</span> : null}
        {action}
      </div>
    </div>
  );
}
