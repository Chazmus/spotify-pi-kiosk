import { useCallback, useEffect, useRef, useState } from "react";

export function useToast({
  durationMs = 4500,
  errorDurationMs = 8000,
  dedupeWindowMs = 0
} = {}) {
  const [toast, setToast] = useState(null);
  const dismissTimer = useRef(null);
  const lastShownRef = useRef({ message: "", tone: "", at: 0 });

  const clearToast = useCallback(() => {
    clearTimeout(dismissTimer.current);
    setToast(null);
  }, []);

  const showToast = useCallback(
    (message, tone = "notice") => {
      if (!message) return;
      const normalizedTone = tone === "error" ? "error" : "notice";
      const now = Date.now();
      if (
        dedupeWindowMs > 0 &&
        message === lastShownRef.current.message &&
        normalizedTone === lastShownRef.current.tone &&
        now - lastShownRef.current.at < dedupeWindowMs
      ) {
        return;
      }
      lastShownRef.current = { message, tone: normalizedTone, at: now };
      setToast({ message, tone: normalizedTone });
      clearTimeout(dismissTimer.current);
      const timeout = normalizedTone === "error" ? errorDurationMs : durationMs;
      dismissTimer.current = setTimeout(() => setToast(null), timeout);
    },
    [dedupeWindowMs, durationMs, errorDurationMs]
  );

  useEffect(() => () => clearTimeout(dismissTimer.current), []);

  return { toast, showToast, clearToast };
}
