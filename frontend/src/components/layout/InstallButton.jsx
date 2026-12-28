import { useSyncExternalStore } from "react";
import { Smartphone } from "lucide-react";
import { useDialog } from "../../context/DialogContext";
import { useLanguage } from "../../context/LanguageContext";
import { canOfferInstall, isAppleMobile, promptInstall, subscribeInstall } from "../../services/install";

const COPY = {
  ky: {
    label: "Телефонго орнотуу",
    title: "Телефонго орнотуу",
    text: "EduFlow TRK телефондун экранында иконка болуп турат жана колдонмодой ачылат.",
    close: "Түшүндүм",
    apple: [
      "Сайтты Safari браузеринен ачыңыз.",
      "«Бөлүшүү» (Поделиться) белгисин басыңыз: жогору караган жебеси бар чарчы.",
      "«На экран „Домой“» дегенди тандап, «Добавить» басыңыз.",
    ],
    android: [
      "Сайтты Chrome браузеринен ачыңыз.",
      "Жогорку оң бурчтагы үч чекитти (⋮) басыңыз.",
      "«Добавить на главный экран» же «Установить приложение» дегенди тандаңыз.",
    ],
  },
  ru: {
    label: "Установить на телефон",
    title: "Установить на телефон",
    text: "EduFlow TRK появится на экране телефона значком и будет открываться как приложение.",
    close: "Понятно",
    apple: [
      "Откройте сайт в браузере Safari.",
      "Нажмите «Поделиться»: квадрат со стрелкой вверх.",
      "Выберите «На экран „Домой“» и нажмите «Добавить».",
    ],
    android: [
      "Откройте сайт в браузере Chrome.",
      "Нажмите три точки (⋮) в правом верхнем углу.",
      "Выберите «Добавить на главный экран» или «Установить приложение».",
    ],
  },
};

/** Phones and tablets only, and only until the site is opened from its icon. */
export function InstallButton({ onOpen }) {
  const { language } = useLanguage();
  const ask = useDialog();
  const copy = COPY[language] || COPY.ky;
  const isOffered = useSyncExternalStore(subscribeInstall, canOfferInstall);

  if (!isOffered) {
    return null;
  }

  async function install() {
    onOpen();
    if (await promptInstall()) {
      return;
    }
    ask({
      title: copy.title,
      text: copy.text,
      steps: isAppleMobile() ? copy.apple : copy.android,
      confirmLabel: copy.close,
      noCancel: true,
    });
  }

  return (
    <button className="sidebar-link" type="button" onClick={install}>
      <Smartphone size={18} aria-hidden="true" />
      <span className="sidebar-link-label">{copy.label}</span>
    </button>
  );
}
