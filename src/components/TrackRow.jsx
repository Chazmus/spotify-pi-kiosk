import "./TrackRow.css";

export function TrackRow({
  title,
  subtitle = "",
  requester = "",
  duration = "",
  index = null,
  artUrl = "",
  showArt = Boolean(artUrl),
  artSize = "sm",
  variant = "plain",
  onSelect = null,
  selectTitle = "",
  trailing = null,
  className = ""
}) {
  const rowClasses = [
    "uiTrackRow",
    variant === "card" ? "uiTrackRow--card" : "",
    className
  ].filter(Boolean).join(" ");

  const content = (
    <>
      {index !== null && index !== undefined ? (
        <span className="uiTrackRowIndex">{index}</span>
      ) : null}
      {showArt ? (
        artUrl ? (
          <img
            className={`uiTrackRowArt uiTrackRowArt--${artSize}`}
            src={artUrl}
            alt=""
            loading="lazy"
            draggable={false}
          />
        ) : (
          <div className={`uiTrackRowArt uiTrackRowArt--${artSize} uiTrackRowArt--fallback`} />
        )
      ) : null}
      <div className="uiTrackRowMeta">
        <strong>{title}</strong>
        {subtitle ? <small>{subtitle}</small> : null}
        {requester ? (
          <span className="uiTrackRowRequester">Requested by {requester}</span>
        ) : null}
      </div>
      {duration ? <span className="uiTrackRowDuration">{duration}</span> : null}
    </>
  );

  return (
    <div className={rowClasses}>
      {onSelect ? (
        <button
          type="button"
          className="uiTrackRowMain is-interactive"
          onClick={onSelect}
          title={selectTitle || undefined}
        >
          {content}
        </button>
      ) : (
        <div className="uiTrackRowMain">{content}</div>
      )}
      {trailing ? <div className="uiTrackRowTrailing">{trailing}</div> : null}
    </div>
  );
}
