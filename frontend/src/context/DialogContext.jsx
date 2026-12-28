import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { useLanguage } from "./LanguageContext";

const DialogContext = createContext(null);
const CANCEL = { ky: "Жокко чыгаруу", ru: "Отмена" };

function AskDialog({ request, onClose }) {
  const { language } = useLanguage();
  const dialogRef = useRef(null);
  const { title, text, confirmLabel, tone, noCancel, steps = [], fields = [] } = request;
  const [values, setValues] = useState(() => Object.fromEntries(fields.map((field) => [field.name, field.value || ""])));

  useEffect(() => {
    // A native modal dialog keeps the keyboard focus inside and closes on Escape.
    const dialog = dialogRef.current;
    dialog.showModal();
    return () => dialog.close();
  }, []);

  return (
    <dialog
      ref={dialogRef}
      className="ask-dialog"
      aria-labelledby="ask-dialog-title"
      onCancel={(event) => {
        event.preventDefault();
        onClose(null);
      }}
    >
      <form
        onSubmit={(event) => {
          event.preventDefault();
          onClose(values);
        }}
      >
        <h2 id="ask-dialog-title">{title}</h2>
        {text ? <p>{text}</p> : null}
        {steps.length ? (
          <ol>
            {steps.map((step) => (
              <li key={step}>{step}</li>
            ))}
          </ol>
        ) : null}
        {fields.map((field) => {
          const Control = field.multiline ? "textarea" : "input";
          return (
            <label className="field" key={field.name}>
              <span className="field-label">{field.label}</span>
              <Control
                className="input"
                {...(field.password ? { type: "password", autoComplete: "current-password", required: true } : {})}
                value={values[field.name]}
                onChange={(event) => {
                  const { value } = event.target;
                  setValues((current) => ({ ...current, [field.name]: value }));
                }}
              />
            </label>
          );
        })}
        <div className="document-confirm-modal__actions">
          {noCancel ? null : (
            <button className="ghost-button" type="button" onClick={() => onClose(null)}>
              {CANCEL[language] || CANCEL.ky}
            </button>
          )}
          <button className={tone === "danger" ? "danger-button" : "primary-button"} type="submit">
            {confirmLabel}
          </button>
        </div>
      </form>
    </dialog>
  );
}

/**
 * Replaces window.prompt and window.confirm. useDialog() gives ask({ title, text, confirmLabel, tone,
 * steps, noCancel, fields: [{ name, label, value, multiline, password }] }); it resolves to the field values, or to null when cancelled.
 */
export function DialogProvider({ children }) {
  const [request, setRequest] = useState(null);
  const resolver = useRef(null);

  const close = useCallback((result) => {
    resolver.current?.(result);
    resolver.current = null;
    setRequest(null);
  }, []);

  const ask = useCallback(
    (options) =>
      new Promise((resolve) => {
        resolver.current?.(null);
        resolver.current = resolve;
        setRequest(options);
      }),
    []
  );

  return (
    <DialogContext.Provider value={ask}>
      {children}
      {request ? <AskDialog request={request} onClose={close} /> : null}
    </DialogContext.Provider>
  );
}

export function useDialog() {
  return useContext(DialogContext);
}
