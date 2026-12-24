import { useState } from "react";
import { Moon, Sun } from "lucide-react";
import { useLanguage } from "../../context/LanguageContext";
import { getTheme, setTheme } from "../../utils/theme";

const COPY = {
  ky: { dark: "Түнкү теманы күйгүзүү", light: "Күндүзгү теманы күйгүзүү" },
  ru: { dark: "Включить тёмную тему", light: "Включить светлую тему" },
};

export function ThemeToggle() {
  const { language } = useLanguage();
  const [theme, setThemeState] = useState(getTheme);
  const nextTheme = theme === "dark" ? "light" : "dark";
  const label = (COPY[language] || COPY.ky)[nextTheme];

  function toggle() {
    setTheme(nextTheme);
    setThemeState(nextTheme);
  }

  return (
    <button className="header-icon-btn theme-toggle" type="button" onClick={toggle} aria-label={label} title={label}>
      {theme === "dark" ? <Sun size={18} aria-hidden="true" /> : <Moon size={18} aria-hidden="true" />}
    </button>
  );
}
