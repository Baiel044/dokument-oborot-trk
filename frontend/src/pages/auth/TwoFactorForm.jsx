import { useState } from "react";
import { KeyRound, Loader2, LogIn } from "lucide-react";
import { useLanguage } from "../../context/LanguageContext";

const COPY = {
  ky: {
    title: "Кодду жазыңыз",
    subtitle: "Telegram'ыңызга 6 орундуу код жөнөттүк. Ал 5 мүнөт жарактуу.",
    code: "Кирүү коду",
    submit: "Кирүү",
    back: "Артка кайтуу",
  },
  ru: {
    title: "Введите код",
    subtitle: "Мы отправили 6-значный код в ваш Telegram. Он действует 5 минут.",
    code: "Код для входа",
    submit: "Войти",
    back: "Вернуться назад",
  },
};

/** The second sign-in step: the code the bot sent to the user's Telegram. */
export function TwoFactorForm({ onSubmit, onBack }) {
  const { language } = useLanguage();
  const copy = COPY[language] || COPY.ky;
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");
    setLoading(true);
    try {
      await onSubmit(code);
    } catch (submitError) {
      setError(submitError.message);
      setCode("");
      setLoading(false);
    }
  }

  return (
    <>
      <div className="auth-heading">
        <h2>{copy.title}</h2>
        <p>{copy.subtitle}</p>
      </div>
      <form className="auth-form" onSubmit={handleSubmit}>
        <label className="field">
          <span className="field-label">{copy.code}</span>
          <span className="input-with-icon">
            <KeyRound size={18} aria-hidden="true" />
            <input
              className="input two-factor-code"
              autoFocus
              required
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="[0-9]{6}"
              maxLength={6}
              value={code}
              onChange={(event) => setCode(event.target.value.replace(/\D/g, ""))}
            />
          </span>
        </label>
        {error ? <p className="form-error" role="alert">{error}</p> : null}
        <button className="btn btn-primary btn-lg btn-block" disabled={loading || code.length !== 6} type="submit">
          {loading ? <Loader2 className="spin" size={18} /> : <LogIn size={18} />}
          {copy.submit}
        </button>
      </form>
      <p className="auth-switch">
        <button className="link-button" type="button" onClick={onBack}>
          {copy.back}
        </button>
      </p>
    </>
  );
}
