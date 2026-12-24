import { useState } from "react";
import { Link } from "react-router-dom";
import { Loader2, Mail, Send } from "lucide-react";
import { AuthLayout } from "../../components/layout/AuthLayout";
import { useLanguage } from "../../context/LanguageContext";
import { api } from "../../services/api";

const COPY = {
  ky: {
    title: "Сырсөздү калыбына келтирүү",
    subtitle: "Аккаунтуңуздагы email даректи жазыңыз. Жаңы сырсөздү администратор коюп берет.",
    email: "Email",
    submit: "Жөнөтүү",
    sent: "Суроо кабыл алынды. Эгер бул email системада болсо, администраторго билдирме барат. Жаңы сырсөздү администратордон алыңыз.",
    back: "Кирүү барагына кайтуу",
  },
  ru: {
    title: "Восстановление пароля",
    subtitle: "Введите email, указанный в вашем аккаунте. Новый пароль задаст администратор.",
    email: "Email",
    submit: "Отправить",
    sent: "Запрос принят. Если этот email есть в системе, администратор получит уведомление. Новый пароль возьмите у администратора.",
    back: "Вернуться ко входу",
  },
};

export function ForgotPasswordPage() {
  const { language } = useLanguage();
  const copy = COPY[language] || COPY.ky;
  const [email, setEmail] = useState("");
  const [error, setError] = useState("");
  const [sent, setSent] = useState(false);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");
    setLoading(true);
    try {
      await api.post("/api/auth/forgot-password", { email });
      setSent(true);
    } catch (submitError) {
      setError(submitError.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthLayout festive>
      <div className="auth-heading">
        <h2>{copy.title}</h2>
        <p>{copy.subtitle}</p>
      </div>

      {sent ? (
        <p className="form-success" role="status">{copy.sent}</p>
      ) : (
        <form className="auth-form" onSubmit={handleSubmit}>
          <label className="field">
            <span className="field-label">{copy.email}</span>
            <span className="input-with-icon">
              <Mail size={18} aria-hidden="true" />
              <input
                className="input"
                type="email"
                required
                autoFocus
                autoComplete="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
              />
            </span>
          </label>
          {error ? <p className="form-error">{error}</p> : null}
          <button className="btn btn-primary btn-lg btn-block" disabled={loading} type="submit">
            {loading ? <Loader2 className="spin" size={18} /> : <Send size={18} />}
            {copy.submit}
          </button>
        </form>
      )}

      <p className="auth-switch">
        <Link to="/login">{copy.back}</Link>
      </p>
    </AuthLayout>
  );
}
