import { Suspense, lazy, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { AnimatePresence, MotionConfig, motion, useReducedMotion, useScroll, useSpring } from "motion/react";
import {
  ArrowRight,
  BarChart3,
  Bell,
  BookOpen,
  Calculator,
  CheckCircle2,
  Clock,
  Eye,
  FileCheck2,
  GraduationCap,
  Hash,
  History,
  Leaf,
  LogIn,
  Mail,
  MapPin,
  Globe,
  MessagesSquare,
  Phone,
  Search,
  Send,
  Settings,
  ShieldCheck,
  Stamp,
  UserPlus,
  UsersRound,
} from "lucide-react";
import { useLanguage } from "../../context/LanguageContext";
import { LanguageSwitcher } from "../../components/ui/LanguageSwitcher";
import { TelegramIcon, WhatsAppIcon } from "../../components/ui/BrandIcons";
import { ThemeToggle } from "../../components/ui/ThemeToggle";
import { LogoOrbit } from "./LogoOrbit";

// three.js is large, so the 3D background loads separately and only on this page.
// It is decoration only: if it fails to load, the hero simply shows without it.
const HeroScene = lazy(() => import("./HeroScene").catch(() => ({ default: () => null })));

const EASE_OUT = [0.16, 1, 0.3, 1];

const fadeUp = {
  hidden: { opacity: 0, y: 24 },
  visible: { opacity: 1, y: 0, transition: { duration: 0.6, ease: EASE_OUT } },
};

const stagger = (delayChildren = 0, staggerChildren = 0.08) => ({
  hidden: {},
  visible: { transition: { delayChildren, staggerChildren } },
});

const inView = { initial: "hidden", whileInView: "visible", viewport: { once: true, amount: 0.2 } };

const cardHover = { y: -6, boxShadow: "0 16px 32px rgba(16, 24, 40, 0.1)" };

const copyByLanguage = {
  ky: {
    brand: "EduFlow TRK",
    college: "Таш-Көмүр аймактык колледжи",
    nav: { why: "Эмне үчүн", features: "Мүмкүнчүлүктөр", how: "Кантип иштейт", roles: "Ролдор", faq: "Суроолор" },
    login: "Кирүү",
    register: "Катталуу",
    heroBadge: "Колледждин расмий электрондук документ жүгүртүү системасы",
    heroTitle: "Арыздар жана документтер — кагазсыз, кезексиз, бир жерде",
    heroSubtitle:
      "Кызматкерлер арызды онлайн жазат, директор бир баскыч менен ЭЦП коёт, ал эми система фирмалык бланкта расмий PDF даярдайт.",
    heroPrimary: "Системага кирүү",
    heroSecondary: "Кантип иштейт?",
    preview: {
      type: "Тип документа",
      typeValue: "Заявление",
      number: "Регистрационный номер",
      topic: "Тема документа",
      topicValue: "Өргүүгө арыз",
      stamp: "ЭЦП менен бекитилди",
      steps: ["Арыз жөнөтүлдү", "Директордо", "Кол коюлду"],
    },
    logoAlt: "Таш-Көмүр аймактык колледжинин логотиби",
    whyTitle: "Эмне үчүн керек",
    whySubtitle: "Кагаз менен иштөөдөгү күнүмдүк көйгөйлөрдү чечет.",
    why: [
      { icon: Clock, title: "Убакытты үнөмдөйт", text: "Арыз көтөрүп кабинеттен кабинетке басуунун кереги жок. Баары онлайн, бир нече мүнөттө." },
      { icon: Eye, title: "Ачык-айкын", text: "Документ азыр кимде турганы жана кандай абалда экени ар дайым көрүнүп турат." },
      { icon: Search, title: "Тез табылат", text: "Бардык документтер номери, аталышы жана автору боюнча бир архивде изделет." },
      { icon: Leaf, title: "Кагазсыз", text: "Басып чыгаруу азаят, документтер жоголбойт жана бузулбайт." },
    ],
    featuresTitle: "Мүмкүнчүлүктөр",
    featuresSubtitle: "Колледждин күнүмдүк документ иштерине керектүүнүн баары.",
    features: [
      { icon: Send, title: "Онлайн арыздар", text: "Өргүү, жумуштан суранып чыгуу, сабак алмаштыруу, кызматтык кат жана жүйөлүү себеп боюнча арыздар." },
      { icon: Stamp, title: "Директордун ЭЦП'си", text: "Директор арызды бекитет, кайтарат же четке кагат. Бекитилгенде санариптик кол коюлат." },
      { icon: FileCheck2, title: "Фирмалык бланкта PDF", text: "Бекитилген документ колледждин бланкында расмий PDF болуп автоматтык түрдө түзүлөт." },
      { icon: Hash, title: "Автоматтык номерлөө", text: "Ар бир документке катталуу номери (мисалы, №1/4) өзү ыйгарылат, номерлер кайталанбайт." },
      { icon: MessagesSquare, title: "Ички кабарлар", text: "Кызматкерлер ортосундагы жеке кабарлар реалдуу убакытта. Аларды ээлеринен башка эч ким окуй албайт." },
      { icon: Bell, title: "Билдирмелер", text: "Арыз бекитилгенде, кайтарылганда же жаңы тапшырма келгенде дароо билдирме келет." },
      { icon: BarChart3, title: "Отчёттор", text: "Документтер жана арыздар боюнча статистика, Excel үчүн CSV экспорт." },
      { icon: History, title: "Аракеттер журналы", text: "Ким, качан, эмне кылганы жазылып турат. Документтин толук маршрут тарыхы сакталат." },
    ],
    howTitle: "Кантип иштейт",
    howSubtitle: "Арыздан расмий документке чейин — 4 кадам.",
    steps: [
      { title: "Аккаунт алыңыз", text: "Сайтта катталыңыз. Администратор аккаунтуңузду ырастайт же сизге өзү ачып берет." },
      { title: "Арыз жазыңыз", text: "«Арыздар» бөлүмүнөн түрүн тандап, мөөнөтүн жана себебин жазып, жөнөтүңүз." },
      { title: "Директор карайт", text: "Директор арызды бекитет же түшүндүрмө менен кайтарат. Сизге билдирме келет." },
      { title: "Расмий PDF алыңыз", text: "Бекитилген арыз фирмалык бланкта ЭЦП коду менен PDF болуп чыгат. Аны ачып, жүктөп же басып алсаңыз болот." },
    ],
    rolesTitle: "Ким эмне кылат",
    rolesSubtitle: "Ар бир колдонуучу өз ролуна жараша керектүү бөлүмдөрдү гана көрөт.",
    rolesHint: "Ролду тандаңыз",
    roles: [
      { icon: GraduationCap, title: "Окутуучу", text: "Арыз жазат, документ жүктөйт, абалын көзөмөлдөйт, кабар жазышат." },
      { icon: Stamp, title: "Директор", text: "Арыздарды жана документтерди бекитет, ЭЦП коёт, тапшырма берет." },
      { icon: BookOpen, title: "Окуу бөлүмү", text: "Окуу процессине тиешелүү документтер жана отчёттор менен иштейт." },
      { icon: UsersRound, title: "Кадрлар бөлүмү", text: "Кызматкерлердин тизмесин жүргүзөт, кадрдык документтерди иштетет." },
      { icon: Calculator, title: "Бухгалтерия", text: "Каржылык документтерди жана отчётторду карайт." },
      { icon: Settings, title: "Администратор", text: "Колдонуучуларды кошот жана ырастайт, фирмалык бланкты жаңыртат, журналды көрөт." },
    ],
    faqTitle: "Көп берилүүчү суроолор",
    faq: [
      { q: "Аккаунтту кантип алам?", a: "«Катталуу» баскычын басып, маалыматыңызды толтуруңуз. Администратор ырастагандан кийин кире аласыз. Же администратор сизге аккаунт ачып, логин менен сырсөз берет." },
      { q: "Сырсөздү унутуп калсам эмне кылам?", a: "Колледждин системалык администраторуна кайрылыңыз, ал жаңы сырсөз коюп берет." },
      { q: "Расмий PDF кагаз документтин ордуна жүрөбү?", a: "PDF колледждин фирмалык бланкында түзүлүп, директордун ЭЦП коду жана катталуу номери менен чыгат. Керек болсо, аны басып чыгарып колдонсоңуз болот." },
      { q: "Телефондон иштесе болобу?", a: "Ооба. Сайт телефондо да, компьютерде да ачылат, атайын тиркеме орнотуунун кереги жок." },
      { q: "Маалыматым коопсузбу?", a: "Кирүү сырсөз жана ролдор менен корголгон. Жеке кабарларды ээлеринен башка эч ким окуй албайт. База күн сайын автоматтык түрдө сакталат (backup)." },
    ],
    ctaTitle: "Баштоого даярсызбы?",
    ctaText: "Системага кирип, биринчи арызыңызды бир нече мүнөттө жөнөтүңүз.",
    address: "715430, Жалал-Абад обл., Таш-Көмүр ш., Студенттер көч., №5",
    phone: "Тел.: 0771 528 222",
    site: "www.trk.kg",
    footer: "Электрондук документ жүгүртүүнүн расмий системасы",
    guide: "Колдонуу нускамасы (PDF)",
    contacts: "Байланыш",
    developer: "Иштеп чыгуучу",
  },
  ru: {
    brand: "EduFlow TRK",
    college: "Таш-Кумырский региональный колледж",
    nav: { why: "Зачем", features: "Возможности", how: "Как работает", roles: "Роли", faq: "Вопросы" },
    login: "Войти",
    register: "Регистрация",
    heroBadge: "Официальная система электронного документооборота колледжа",
    heroTitle: "Заявления и документы — без бумаги, без очередей, в одном месте",
    heroSubtitle:
      "Сотрудники подают заявления онлайн, директор подписывает их ЭЦП в один клик, а система формирует официальный PDF на фирменном бланке.",
    heroPrimary: "Войти в систему",
    heroSecondary: "Как это работает?",
    preview: {
      type: "Тип документа",
      typeValue: "Заявление",
      number: "Регистрационный номер",
      topic: "Тема документа",
      topicValue: "Заявление на отпуск",
      stamp: "Подписано ЭЦП",
      steps: ["Заявление отправлено", "У директора", "Подписано"],
    },
    logoAlt: "Логотип Таш-Кумырского регионального колледжа",
    whyTitle: "Зачем это нужно",
    whySubtitle: "Система решает повседневные проблемы бумажного документооборота.",
    why: [
      { icon: Clock, title: "Экономит время", text: "Не нужно носить заявление по кабинетам. Всё онлайн, за несколько минут." },
      { icon: Eye, title: "Прозрачность", text: "Всегда видно, у кого сейчас документ и в каком он статусе." },
      { icon: Search, title: "Быстрый поиск", text: "Все документы в одном архиве: поиск по номеру, названию и автору." },
      { icon: Leaf, title: "Без бумаги", text: "Меньше печати, документы не теряются и не портятся." },
    ],
    featuresTitle: "Возможности",
    featuresSubtitle: "Всё необходимое для ежедневной работы с документами колледжа.",
    features: [
      { icon: Send, title: "Онлайн-заявления", text: "Отпуск, отгул, замена занятий, служебная записка и заявления по уважительной причине." },
      { icon: Stamp, title: "ЭЦП директора", text: "Директор утверждает, возвращает или отклоняет заявление. При утверждении ставится цифровая подпись." },
      { icon: FileCheck2, title: "PDF на фирменном бланке", text: "Утверждённый документ автоматически оформляется как официальный PDF на бланке колледжа." },
      { icon: Hash, title: "Автонумерация", text: "Каждому документу присваивается регистрационный номер (например, №1/4), номера не повторяются." },
      { icon: MessagesSquare, title: "Внутренние сообщения", text: "Личная переписка сотрудников в реальном времени. Её не может прочитать никто, кроме участников." },
      { icon: Bell, title: "Уведомления", text: "Мгновенные уведомления об утверждении, возврате заявления или новом поручении." },
      { icon: BarChart3, title: "Отчёты", text: "Статистика по документам и заявлениям, экспорт в CSV для Excel." },
      { icon: History, title: "Журнал действий", text: "Фиксируется, кто, когда и что сделал. Сохраняется полная история маршрута документа." },
    ],
    howTitle: "Как это работает",
    howSubtitle: "От заявления до официального документа — 4 шага.",
    steps: [
      { title: "Получите аккаунт", text: "Зарегистрируйтесь на сайте. Администратор подтвердит аккаунт или создаст его для вас сам." },
      { title: "Подайте заявление", text: "В разделе «Заявления» выберите тип, укажите период и причину и отправьте." },
      { title: "Директор рассматривает", text: "Директор утверждает заявление или возвращает его с комментарием. Вы получите уведомление." },
      { title: "Получите официальный PDF", text: "Утверждённое заявление оформляется в PDF на фирменном бланке с кодом ЭЦП. Его можно открыть, скачать или распечатать." },
    ],
    rolesTitle: "Кто что делает",
    rolesSubtitle: "Каждый пользователь видит только нужные ему разделы в зависимости от роли.",
    rolesHint: "Выберите роль",
    roles: [
      { icon: GraduationCap, title: "Преподаватель", text: "Подаёт заявления, загружает документы, следит за статусом, переписывается." },
      { icon: Stamp, title: "Директор", text: "Утверждает заявления и документы, ставит ЭЦП, даёт поручения." },
      { icon: BookOpen, title: "Учебная часть", text: "Работает с документами и отчётами по учебному процессу." },
      { icon: UsersRound, title: "Отдел кадров", text: "Ведёт список сотрудников, обрабатывает кадровые документы." },
      { icon: Calculator, title: "Бухгалтерия", text: "Работает с финансовыми документами и отчётами." },
      { icon: Settings, title: "Администратор", text: "Добавляет и подтверждает пользователей, обновляет фирменный бланк, просматривает журнал." },
    ],
    faqTitle: "Частые вопросы",
    faq: [
      { q: "Как получить аккаунт?", a: "Нажмите «Регистрация» и заполните данные. После подтверждения администратором вы сможете войти. Либо администратор создаст аккаунт и выдаст логин и пароль." },
      { q: "Что делать, если забыл пароль?", a: "Обратитесь к системному администратору колледжа, он установит новый пароль." },
      { q: "Заменяет ли официальный PDF бумажный документ?", a: "PDF формируется на фирменном бланке колледжа с кодом ЭЦП директора и регистрационным номером. При необходимости его можно распечатать." },
      { q: "Можно ли работать с телефона?", a: "Да. Сайт открывается и на телефоне, и на компьютере, устанавливать приложение не нужно." },
      { q: "Мои данные в безопасности?", a: "Вход защищён паролем и ролями. Личные сообщения доступны только участникам переписки. База автоматически копируется каждый день (backup)." },
    ],
    ctaTitle: "Готовы начать?",
    ctaText: "Войдите в систему и отправьте первое заявление за несколько минут.",
    address: "715430, Жалал-Абадская обл., г. Таш-Кумыр, ул. Студенческая, №5",
    phone: "Тел.: 0771 528 222",
    site: "www.trk.kg",
    footer: "Официальная система электронного документооборота",
    guide: "Инструкция на кыргызском (PDF)",
    contacts: "Контакты",
    developer: "Разработчик",
  },
};

function Brand({ copy }) {
  const [logoFailed, setLogoFailed] = useState(false);

  return (
    <Link to="/" className="landing-brand">
      <span className="sidebar-brand-mark landing-brand-mark">
        {logoFailed ? "ТРК" : <img src="/logo/college-logo-256.webp" alt="" onError={() => setLogoFailed(true)} />}
      </span>
      <span className="sidebar-brand-text">
        <span className="sidebar-brand-name">{copy.brand}</span>
        <span className="sidebar-brand-caption">{copy.college}</span>
      </span>
    </Link>
  );
}

function DocumentPreview({ preview }) {
  return (
    <motion.div
      className="landing-preview"
      aria-hidden="true"
      initial={{ opacity: 0, y: 40, rotate: 4 }}
      animate={{ opacity: 1, y: 0, rotate: 0 }}
      transition={{ duration: 0.9, delay: 0.25, ease: EASE_OUT }}
    >
      <motion.div
        className="landing-sheet"
        style={{ rotate: -1.5 }}
        animate={{ y: [0, -10, 0] }}
        transition={{ duration: 6, repeat: Infinity, ease: "easeInOut" }}
      >
        <div className="landing-sheet-head">
          <span className="landing-sheet-lines">
            <i />
            <i />
            <i />
          </span>
          <img src="/logo/college-logo-256.webp" alt="" />
          <span className="landing-sheet-lines">
            <i />
            <i />
            <i />
          </span>
        </div>
        <motion.div
          className="landing-sheet-rule"
          initial={{ scaleX: 0 }}
          animate={{ scaleX: 1 }}
          transition={{ duration: 0.7, delay: 0.7, ease: EASE_OUT }}
        />
        <motion.dl className="landing-sheet-fields" initial="hidden" animate="visible" variants={stagger(0.9, 0.15)}>
          <motion.div variants={fadeUp}>
            <dt>{preview.type}</dt>
            <dd>{preview.typeValue}</dd>
          </motion.div>
          <motion.div variants={fadeUp}>
            <dt>{preview.number}</dt>
            <dd>№1/4</dd>
          </motion.div>
          <motion.div variants={fadeUp}>
            <dt>{preview.topic}</dt>
            <dd>{preview.topicValue}</dd>
          </motion.div>
        </motion.dl>
        <motion.span
          className="landing-sheet-stamp"
          initial={{ opacity: 0, scale: 2.2, rotate: -20 }}
          animate={{ opacity: 1, scale: 1, rotate: -6 }}
          transition={{ type: "spring", stiffness: 260, damping: 14, delay: 2.3 }}
        >
          <Stamp size={16} />
          {preview.stamp}
        </motion.span>
      </motion.div>

      <motion.ol className="landing-route" initial="hidden" animate="visible" variants={stagger(1.2, 0.35)}>
        {preview.steps.map((step, index) => (
          <motion.li
            key={index}
            className={index === preview.steps.length - 1 ? "is-done" : ""}
            variants={{
              hidden: { opacity: 0, x: -16 },
              visible: { opacity: 1, x: 0, transition: { duration: 0.4, ease: EASE_OUT } },
            }}
          >
            <CheckCircle2 size={16} />
            {step}
          </motion.li>
        ))}
      </motion.ol>
    </motion.div>
  );
}

function SectionHead({ title, subtitle }) {
  return (
    <motion.div className="landing-section-head" {...inView} variants={stagger(0, 0.1)}>
      <motion.h2 variants={fadeUp}>{title}</motion.h2>
      {subtitle ? <motion.p variants={fadeUp}>{subtitle}</motion.p> : null}
    </motion.div>
  );
}

function CardGrid({ items, className }) {
  return (
    <motion.div className={`landing-grid ${className}`} {...inView} variants={stagger(0, 0.07)}>
      {items.map(({ icon: Icon, title, text }, index) => (
        <motion.article className="landing-card" key={index} variants={fadeUp} whileHover={cardHover}>
          <motion.span
            className="landing-card-icon"
            variants={{
              hidden: { scale: 0.4, rotate: -30 },
              visible: { scale: 1, rotate: 0, transition: { type: "spring", stiffness: 300, damping: 15 } },
            }}
          >
            <Icon size={20} />
          </motion.span>
          <h3>{title}</h3>
          <p>{text}</p>
        </motion.article>
      ))}
    </motion.div>
  );
}

const ROLE_ROTATE_MS = 4500;

function RolesOrbit({ copy }) {
  const [active, setActive] = useState(0);
  const [paused, setPaused] = useState(false);
  const reduceMotion = useReducedMotion();
  const roles = copy.roles;
  const role = roles[active] || roles[0];
  const RoleIcon = role.icon;

  // Walk through the roles on its own until the visitor picks one.
  useEffect(() => {
    if (paused || reduceMotion) return undefined;
    const timer = setInterval(() => setActive((index) => (index + 1) % roles.length), ROLE_ROTATE_MS);
    return () => clearInterval(timer);
  }, [paused, reduceMotion, roles.length]);

  const select = (index) => {
    setPaused(true);
    setActive(index);
  };

  return (
    <div className="landing-roles-orbit">
      <LogoOrbit items={roles} activeIndex={active} onSelect={select} logoAlt={copy.logoAlt} label={copy.rolesTitle} />
      <div className="landing-role-detail" aria-live="polite">
        <span className="landing-eyebrow">{copy.rolesHint}</span>
        <AnimatePresence mode="wait" initial={false}>
          <motion.article
            key={role.title}
            className="landing-role-card"
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -12 }}
            transition={{ duration: 0.3, ease: EASE_OUT }}
          >
            <span className="landing-card-icon">
              <RoleIcon size={22} />
            </span>
            <h3>{role.title}</h3>
            <p>{role.text}</p>
          </motion.article>
        </AnimatePresence>
        <div className="landing-role-dots">
          {roles.map((item, index) => (
            <button
              key={index}
              type="button"
              className={index === active ? "is-active" : ""}
              aria-label={item.title}
              aria-pressed={index === active}
              onClick={() => select(index)}
            />
          ))}
        </div>
      </div>
    </div>
  );
}

const GUIDE_URL = "/guide/eduflow-trk-nuskama.pdf";

const DEVELOPER = {
  name: "Бактыбек уулу Байэл",
  links: [
    { icon: WhatsAppIcon, label: "WhatsApp", href: "https://wa.me/996508185838" },
    { icon: TelegramIcon, label: "Telegram", href: "https://t.me/baiel044" },
    { icon: Mail, label: "Email", href: "mailto:baiel290304@gmail.com" },
  ],
};

function ScrollProgress() {
  const { scrollYProgress } = useScroll();
  const scaleX = useSpring(scrollYProgress, { stiffness: 120, damping: 30, restDelta: 0.001 });
  return <motion.div className="landing-progress" style={{ scaleX }} />;
}

export function LandingPage() {
  const { language } = useLanguage();
  const copy = copyByLanguage[language] || copyByLanguage.ky;

  return (
    <MotionConfig reducedMotion="user">
      <div className="landing">
        <ScrollProgress />
        <motion.header
          className="landing-header"
          initial={{ y: -24, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          transition={{ duration: 0.5, ease: EASE_OUT }}
        >
          <div className="landing-container landing-header-inner">
            <Brand copy={copy} />
            <nav className="landing-nav">
              {Object.entries(copy.nav).map(([id, label]) => (
                <a key={id} href={`#${id}`}>
                  {label}
                </a>
              ))}
            </nav>
            <div className="landing-header-actions">
              <ThemeToggle />
              <LanguageSwitcher compact />
              <Link to="/login" className="btn btn-primary btn-sm">
                <LogIn size={16} />
                {copy.login}
              </Link>
            </div>
          </div>
        </motion.header>

        <main>
          <section className="landing-hero">
            <Suspense fallback={null}>
              <HeroScene />
            </Suspense>
            <div className="landing-container landing-hero-inner">
              <motion.div className="landing-hero-copy" initial="hidden" animate="visible" variants={stagger(0.1, 0.12)}>
                <motion.span className="landing-badge" variants={fadeUp}>
                  <ShieldCheck size={14} />
                  {copy.heroBadge}
                </motion.span>
                <motion.h1 variants={fadeUp}>{copy.heroTitle}</motion.h1>
                <motion.p variants={fadeUp}>{copy.heroSubtitle}</motion.p>
                <motion.div className="landing-hero-actions" variants={fadeUp}>
                  <motion.span whileHover={{ scale: 1.04 }} whileTap={{ scale: 0.97 }}>
                    <Link to="/login" className="btn btn-primary btn-lg landing-hero-primary">
                      {copy.heroPrimary}
                      <ArrowRight size={18} />
                    </Link>
                  </motion.span>
                  <motion.span whileHover={{ scale: 1.04 }} whileTap={{ scale: 0.97 }}>
                    <a href="#how" className="btn btn-secondary btn-lg">
                      {copy.heroSecondary}
                    </a>
                  </motion.span>
                </motion.div>
              </motion.div>
              <DocumentPreview preview={copy.preview} />
            </div>
          </section>

          <section id="why" className="landing-section">
            <div className="landing-container">
              <SectionHead title={copy.whyTitle} subtitle={copy.whySubtitle} />
              <CardGrid items={copy.why} className="landing-grid--4" />
            </div>
          </section>

          <section id="features" className="landing-section landing-section--muted">
            <div className="landing-container">
              <SectionHead title={copy.featuresTitle} subtitle={copy.featuresSubtitle} />
              <CardGrid items={copy.features} className="landing-grid--4" />
            </div>
          </section>

          <section id="how" className="landing-section">
            <div className="landing-container">
              <SectionHead title={copy.howTitle} subtitle={copy.howSubtitle} />
              <motion.ol className="landing-steps" {...inView} variants={stagger(0, 0.25)}>
                {copy.steps.map(({ title, text }, index) => (
                  <motion.li key={index} variants={fadeUp}>
                    <motion.span
                      className="landing-step-number"
                      variants={{
                        hidden: { scale: 0 },
                        visible: { scale: 1, transition: { type: "spring", stiffness: 320, damping: 14 } },
                      }}
                    >
                      {index + 1}
                    </motion.span>
                    {index < copy.steps.length - 1 ? (
                      <motion.span
                        className="landing-step-line"
                        variants={{
                          hidden: { scaleX: 0 },
                          visible: { scaleX: 1, transition: { duration: 0.6, delay: 0.2, ease: EASE_OUT } },
                        }}
                      />
                    ) : null}
                    <h3>{title}</h3>
                    <p>{text}</p>
                  </motion.li>
                ))}
              </motion.ol>
              <p className="landing-guide">
                <a className="btn btn-secondary btn-lg" href={GUIDE_URL} target="_blank" rel="noopener noreferrer">
                  <BookOpen size={18} aria-hidden="true" />
                  {copy.guide}
                </a>
              </p>
            </div>
          </section>

          <section id="roles" className="landing-section landing-orbit-section">
            <div className="landing-container">
              <SectionHead title={copy.rolesTitle} subtitle={copy.rolesSubtitle} />
              <RolesOrbit copy={copy} />
            </div>
          </section>

          <section id="faq" className="landing-section">
            <div className="landing-container landing-faq-wrap">
              <SectionHead title={copy.faqTitle} />
              <motion.div className="landing-faq" {...inView} variants={stagger(0, 0.06)}>
                {copy.faq.map(({ q, a }, index) => (
                  <motion.details key={index} variants={fadeUp}>
                    <summary>{q}</summary>
                    <p>{a}</p>
                  </motion.details>
                ))}
              </motion.div>
            </div>
          </section>

          <section className="landing-section">
            <div className="landing-container">
              <motion.div
                className="landing-cta"
                initial={{ opacity: 0, scale: 0.94, y: 30 }}
                whileInView={{ opacity: 1, scale: 1, y: 0 }}
                viewport={{ once: true, amount: 0.4 }}
                transition={{ duration: 0.7, ease: EASE_OUT }}
              >
                <div>
                  <h2>{copy.ctaTitle}</h2>
                  <p>{copy.ctaText}</p>
                </div>
                <div className="landing-hero-actions">
                  <motion.span whileHover={{ scale: 1.05 }} whileTap={{ scale: 0.97 }}>
                    <Link to="/login" className="btn btn-lg landing-cta-primary">
                      <LogIn size={18} />
                      {copy.login}
                    </Link>
                  </motion.span>
                  <motion.span whileHover={{ scale: 1.05 }} whileTap={{ scale: 0.97 }}>
                    <Link to="/register" className="btn btn-lg landing-cta-secondary">
                      <UserPlus size={18} />
                      {copy.register}
                    </Link>
                  </motion.span>
                </div>
              </motion.div>
            </div>
          </section>
        </main>

        <footer className="landing-footer">
          <div className="landing-container landing-footer-inner">
            <div>
              <Brand copy={copy} />
              <p>{copy.footer}</p>
              <a className="landing-footer-guide" href={GUIDE_URL} target="_blank" rel="noopener noreferrer">
                <BookOpen size={18} aria-hidden="true" />
                {copy.guide}
              </a>
            </div>
            <div>
              <h3>{copy.contacts}</h3>
              <ul>
                <li>
                  <MapPin size={18} aria-hidden="true" />
                  {copy.address}
                </li>
                <li>
                  <Phone size={18} aria-hidden="true" />
                  {copy.phone}
                </li>
                <li>
                  <Globe size={18} aria-hidden="true" />
                  <a href="https://www.trk.kg" target="_blank" rel="noopener noreferrer">
                    {copy.site}
                  </a>
                </li>
              </ul>
            </div>
            <div>
              <h3>{copy.developer}</h3>
              <strong className="landing-developer-name">{DEVELOPER.name}</strong>
              <div className="landing-developer-links">
                {DEVELOPER.links.map(({ icon: Icon, label, href }) => (
                  <a key={label} href={href} target="_blank" rel="noopener noreferrer" aria-label={label} title={label}>
                    <Icon size={18} aria-hidden="true" />
                  </a>
                ))}
              </div>
            </div>
          </div>
          <div className="landing-container landing-footer-bottom">
            © {new Date().getFullYear()} {copy.college}
          </div>
        </footer>
      </div>
    </MotionConfig>
  );
}
