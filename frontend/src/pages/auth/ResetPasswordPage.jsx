import { useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { KeyRound, Loader2, Lock } from "lucide-react";
import { AuthLayout } from "../../components/layout/AuthLayout";
import { useLanguage } from "../../context/LanguageContext";
import { api } from "../../services/api";

const COPY = {
  ky: {
    title: "Жаңы сырсөз",
    subtitle: "Кеминде 8 белгиден турган жаңы сырсөз жазыңыз.",
    password: "Жаңы сырсөз",
    confirm: "Сырсөздү кайталаңыз",
    mismatch: "Сырсөздөр дал келбейт.",
    submit: "Сырсөздү сактоо",
    done: "Жаңы сырсөз сакталды. Эми ушул сырсөз менен кире аласыз.",
    noToken: "Шилтеме толук эмес. Каттагы шилтемени толугу менен ачыңыз же жаңысын сураңыз.",
    login: "Кирүү барагына өтүү",
    again: "Жаңы шилтеме суроо",
  },
  ru: {
    title: "Новый пароль",
    subtitle: "Введите новый пароль, не короче 8 символов.",
    password: "Новый пароль",
    confirm: "Повторите пароль",
    mismatch: "Пароли не совпадают.",
    submit: "Сохранить пароль",
    done: "Новый пароль сохранён. Теперь вы можете войти с ним.",
    noToken: "Ссылка неполная. Откройте ссылку из письма целиком или запросите новую.",
    login: "Перейти ко входу",
    again: "Запросить новую ссылку",
  },
};

export function ResetPasswordPage() {
  const { language } = useLanguage();
  const copy = COPY[language] || COPY.ky;
  const token = useLocation().hash.slice(1);
  const [form, setForm] = useState({ newPassword: "", confirmPassword: "" });
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();
    if (form.newPassword !== form.confirmPassword) {
      setError(copy.mismatch);
      return;
    }
    setError("");
    setLoading(true);
    try {
      await api.post("/api/auth/reset-password", { token, ...form });
      setDone(true);
    } catch (submitError) {
      setError(submitError.message);
    } finally {
      setLoading(false);
    }
  }

  const fields = [
    ["newPassword", copy.password],
    ["confirmPassword", copy.confirm],
  ];

  return (
    <AuthLayout>
      <div className="auth-heading">
        <h2>{copy.title}</h2>
        <p>{copy.subtitle}</p>
      </div>

      {done ? <p className="form-success" role="status">{copy.done}</p> : null}
      {!done && !token ? <p className="form-error">{copy.noToken}</p> : null}
      {!done && token ? (
        <form className="auth-form" onSubmit={handleSubmit}>
          {fields.map(([name, label]) => (
            <label className="field" key={name}>
              <span className="field-label">{label}</span>
              <span className="input-with-icon">
                <Lock size={18} aria-hidden="true" />
                <input
                  className="input"
                  type="password"
                  required
                  minLength={8}
                  autoComplete="new-password"
                  value={form[name]}
                  onChange={(event) => setForm({ ...form, [name]: event.target.value })}
                />
              </span>
            </label>
          ))}
          {error ? <p className="form-error">{error}</p> : null}
          <button className="btn btn-primary btn-lg btn-block" disabled={loading} type="submit">
            {loading ? <Loader2 className="spin" size={18} /> : <KeyRound size={18} />}
            {copy.submit}
          </button>
        </form>
      ) : null}

      <p className="auth-switch">
        {done ? <Link to="/login">{copy.login}</Link> : <Link to="/forgot-password">{copy.again}</Link>}
      </p>
    </AuthLayout>
  );
}
