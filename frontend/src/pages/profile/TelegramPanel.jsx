import { useEffect, useRef, useState } from "react";
import { CheckCircle2, Send, ShieldCheck } from "lucide-react";
import { useDialog } from "../../context/DialogContext";
import { useLanguage } from "../../context/LanguageContext";
import { useToast } from "../../context/ToastContext";
import { api } from "../../services/api";

const POLL_MS = 3000;
// The link from the server works for 15 minutes.
const WAIT_LIMIT_MS = 15 * 60 * 1000;

/** Links the user's Telegram so that every notification and deadline reminder also arrives there. */
export function TelegramPanel() {
  const { t } = useLanguage();
  const toast = useToast();
  const ask = useDialog();
  const [status, setStatus] = useState(null);
  const [waiting, setWaiting] = useState(false);
  const [busy, setBusy] = useState(false);
  const pollTimer = useRef(null);

  async function loadStatus() {
    try {
      const data = await api.get("/api/telegram");
      setStatus(data);
      return data;
    } catch {
      return null;
    }
  }

  useEffect(() => {
    loadStatus();
    return () => clearInterval(pollTimer.current);
  }, []);

  // While the user is in Telegram, check every few seconds whether the bot has linked the chat.
  function waitForLink() {
    clearInterval(pollTimer.current);
    setWaiting(true);
    const startedAt = Date.now();
    pollTimer.current = setInterval(async () => {
      const data = await loadStatus();
      if (data?.linked || Date.now() - startedAt > WAIT_LIMIT_MS) {
        clearInterval(pollTimer.current);
        setWaiting(false);
        if (data?.linked) {
          toast.success(t("telegram.connected"));
        }
      }
    }, POLL_MS);
  }

  async function connect() {
    // Opened before the request so that the browser does not block it as a pop-up.
    const tab = window.open("", "_blank");
    setBusy(true);
    try {
      const { url } = await api.post("/api/telegram/link", {});
      if (tab) {
        tab.location.href = url;
      } else {
        window.location.href = url;
      }
      waitForLink();
    } catch (error) {
      tab?.close();
      toast.error(error.message);
    } finally {
      setBusy(false);
    }
  }

  async function disconnect() {
    setBusy(true);
    try {
      await api.delete("/api/telegram/link");
      await loadStatus();
      toast.success(t("telegram.disconnected"));
    } catch (error) {
      toast.error(error.message);
    } finally {
      setBusy(false);
    }
  }

  async function toggleTwoFactor() {
    const enabled = !status.twoFactorEnabled;
    const label = t(enabled ? "telegram.twoFactorOn" : "telegram.twoFactorOff");
    const answer = await ask({
      title: label,
      text: enabled ? t("telegram.twoFactorText") : "",
      confirmLabel: label,
      fields: [{ name: "password", label: t("telegram.password"), password: true }],
    });
    if (!answer) {
      return;
    }

    setBusy(true);
    try {
      await api.put("/api/telegram/two-factor", { enabled, password: answer.password });
      await loadStatus();
      toast.success(t(enabled ? "telegram.twoFactorEnabled" : "telegram.twoFactorDisabled"));
    } catch (error) {
      toast.error(error.message);
    } finally {
      setBusy(false);
    }
  }

  if (!status) {
    return null;
  }

  return (
    <section className="panel telegram-panel">
      <div className="panel__header">
        <div>
          <h3>{t("telegram.title")}</h3>
          <p className="muted-text">{t("telegram.text")}</p>
        </div>
      </div>
      {!status.enabled ? (
        <p className="muted-text">{t("telegram.disabled")}</p>
      ) : status.linked ? (
        <>
          <p className="telegram-panel__status is-linked">
            <CheckCircle2 size={18} aria-hidden="true" />
            {t("telegram.linked")}
          </p>
          {status.twoFactorEnabled ? (
            <p className="telegram-panel__status is-linked">
              <ShieldCheck size={18} aria-hidden="true" />
              {t("telegram.twoFactorEnabled")}
            </p>
          ) : (
            <p className="muted-text">{t("telegram.twoFactorText")}</p>
          )}
          <div className="inline-actions">
            <button
              className={status.twoFactorEnabled ? "ghost-button" : "primary-button"}
              type="button"
              onClick={toggleTwoFactor}
              disabled={busy}
            >
              {t(status.twoFactorEnabled ? "telegram.twoFactorOff" : "telegram.twoFactorOn")}
            </button>
            {status.twoFactorEnabled ? null : (
              <button className="ghost-button" type="button" onClick={disconnect} disabled={busy}>
                {t("telegram.disconnect")}
              </button>
            )}
          </div>
        </>
      ) : (
        <>
          {waiting ? <p className="telegram-panel__status">{t("telegram.waiting")}</p> : null}
          <button className="primary-button" type="button" onClick={connect} disabled={busy}>
            <Send size={16} aria-hidden="true" />
            {t("telegram.connect")}
          </button>
        </>
      )}
    </section>
  );
}
