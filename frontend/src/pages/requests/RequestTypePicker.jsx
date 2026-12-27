import {
  ArrowLeftRight,
  Banknote,
  CalendarDays,
  ClipboardList,
  Clock,
  FileText,
  Fuel,
  GraduationCap,
  Mail,
  Plane,
  ShoppingCart,
  Wrench,
} from "lucide-react";
import { useLanguage } from "../../context/LanguageContext";
import { translateRequestType } from "../../utils/localization";

const TYPE_ICONS = {
  "Жумуштан суранып чыгуу": Clock,
  "Өргүүгө арыз": CalendarDays,
  "Сабакты алмаштырууга арыз": ArrowLeftRight,
  "Кызматтык кат": Mail,
  "Иш сапарга чыгуу жөнүндө арыз": Plane,
  "Керектүү буюмдарды сатып алууга арыз": ShoppingCart,
  "Аванс же акча каражатын бөлүүгө арыз": Banknote,
  "Оңдоо иштерине арыз (имарат, жабдык, унаа)": Wrench,
  "Күйүүчү май алууга арыз": Fuel,
  "Куратордун билдирүүсү": GraduationCap,
  "Окутуучунун рапорту": ClipboardList,
};

/** First step of a new request: what it is about. */
export function RequestTypePicker({ catalogs, labels, onPick }) {
  const { language } = useLanguage();
  const grouped = new Set(catalogs.groups.flatMap((group) => group.types));
  const groups = [
    { title: labels.typeGroupWork, types: catalogs.types.filter((type) => !grouped.has(type)) },
    ...catalogs.groups.map((group) => ({ title: translateRequestType(group.title, language), types: group.types })),
  ].filter((group) => group.types.length);

  return (
    <div className="request-types">
      {groups.map((group) => (
        <section key={group.title}>
          <h4>{group.title}</h4>
          <div className="request-types__grid">
            {group.types.map((type) => {
              const Icon = TYPE_ICONS[type] || FileText;
              return (
                <button key={type} type="button" className="request-types__item" onClick={() => onPick(type)}>
                  <span aria-hidden="true">
                    <Icon size={18} />
                  </span>
                  {translateRequestType(type, language)}
                </button>
              );
            })}
          </div>
        </section>
      ))}
    </div>
  );
}
