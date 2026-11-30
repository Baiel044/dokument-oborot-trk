import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { AlertCircle, CheckCircle2, Info, Stamp, X } from "lucide-react";
import { useLanguage } from "./LanguageContext";

const ToastContext = createContext(null);

const DURATION = { success: 4000, info: 4000, error: 6500 };
const EXIT_MS = 200;
const STAMP_MS = 1700;
const MAX_TOASTS = 4;
const ICONS = { success: CheckCircle2, error: AlertCircle, info: Info };

let nextId = 0;

function prefersReducedMotion() {
  return typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
}

function ToastItem({ toast, onDismiss, closeLabel }) {
  const timer = useRef(null);
  const Icon = ICONS[toast.type] || Info;

  const start = useCallback(() => {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => onDismiss(toast.id), DURATION[toast.type] || DURATION.info);
  }, [onDismiss, toast.id, toast.type]);

  useEffect(() => {
    start();
    return () => clearTimeout(timer.current);
  }, [start]);

  return (
    <div
      className={`toast toast--${toast.type}${toast.leaving ? " is-leaving" : ""}`}
      role={toast.type === "error" ? "alert" : "status"}
      onMouseEnter={() => clearTimeout(timer.current)}
      onMouseLeave={start}
    >
      <Icon className="toast__icon" size={20} aria-hidden="true" />
      <p className="toast__text">{toast.text}</p>
      <button type="button" className="toast__close" aria-label={closeLabel} onClick={() => onDismiss(toast.id)}>
        <X size={16} aria-hidden="true" />
      </button>
      <span
        className="toast__timer"
        style={{ animationDuration: `${DURATION[toast.type] || DURATION.info}ms` }}
        aria-hidden="true"
      />
    </div>
  );
}

function StampOverlay({ stamp }) {
  const date = new Date().toLocaleDateString("ru-RU");
  return (
    <div className="stamp-overlay" aria-hidden="true">
      <div className="stamp-mark" key={stamp.id}>
        <Stamp size={34} />
        <strong>{stamp.text}</strong>
        <span>{date}</span>
      </div>
    </div>
  );
}

/**
 * App-wide toasts. useToast() gives success/error/info(text) and stamp(text, message):
 * stamp() plays the "signed" stamp animation once and then shows a success toast.
 */
export function ToastProvider({ children }) {
  const { t } = useLanguage();
  const [toasts, setToasts] = useState([]);
  const [stamp, setStamp] = useState(null);
  const stampTimer = useRef(null);

  const dismiss = useCallback((id) => {
    setToasts((current) => current.map((item) => (item.id === id ? { ...item, leaving: true } : item)));
    setTimeout(() => setToasts((current) => current.filter((item) => item.id !== id)), EXIT_MS);
  }, []);

  const push = useCallback((type, text) => {
    if (!text) return;
    const id = ++nextId;
    setToasts((current) => [...current.slice(-(MAX_TOASTS - 1)), { id, type, text }]);
  }, []);

  const showStamp = useCallback(
    (text, message) => {
      if (prefersReducedMotion()) {
        push("success", message || text);
        return;
      }
      clearTimeout(stampTimer.current);
      setStamp({ id: ++nextId, text });
      stampTimer.current = setTimeout(() => setStamp(null), STAMP_MS);
      // The toast lands as the stamp finishes, so the two do not compete for attention.
      setTimeout(() => push("success", message || text), STAMP_MS - 500);
    },
    [push]
  );

  useEffect(() => () => clearTimeout(stampTimer.current), []);

  const api = useMemo(
    () => ({
      success: (text) => push("success", text),
      error: (text) => push("error", text),
      info: (text) => push("info", text),
      stamp: showStamp,
    }),
    [push, showStamp]
  );

  return (
    <ToastContext.Provider value={api}>
      {children}
      {stamp ? <StampOverlay stamp={stamp} /> : null}
      <section className="toast-region" aria-label={t("toast.notifications")}>
        {toasts.map((toast) => (
          <ToastItem key={toast.id} toast={toast} onDismiss={dismiss} closeLabel={t("toast.close")} />
        ))}
      </section>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const context = useContext(ToastContext);
  if (!context) {
    throw new Error("useToast must be used inside ToastProvider");
  }
  return context;
}
