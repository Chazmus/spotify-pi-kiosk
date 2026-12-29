import { X } from "lucide-react";
import "./Toast.css";

export function Toast({
  message,
  tone = "notice",
  inline = false,
  onDismiss,
  className = ""
}) {
  if (!message) return null;

  const isError = tone === "error";
  const classes = [
    "uiToast",
    inline ? "uiToast--inline" : "uiToast--floating",
    isError ? "uiToast--error" : "uiToast--notice",
    className
  ].filter(Boolean).join(" ");

  return (
    <div
      className={classes}
      role={isError ? "alert" : "status"}
      aria-live={isError ? undefined : "polite"}
    >
      <span className="uiToastMessage">{message}</span>
      {onDismiss ? (
        <button
          type="button"
          className="uiToastDismiss"
          onClick={onDismiss}
          aria-label="Dismiss"
        >
          <X size={inline ? 14 : 16} />
        </button>
      ) : null}
    </div>
  );
}
