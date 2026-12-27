import { getLocale } from "../../utils/localization";
import { emptyItem } from "./RequestTypeFields";

export const DIRECTOR_REVIEW_STATUS = "Директор карап жатат";
export const DRAFT_STATUS = "Долбоор";
export const STATUS_TO_ACADEMIC_OFFICE = "Окуу бөлүмүнө жөнөтүлдү";
export const STATUS_TO_HR = "Кадрлар бөлүмүнө жөнөтүлдү";
export const STATUS_TO_ACCOUNTING = "Бухгалтерияга жөнөтүлдү";
export const STATUS_RETURNED = "Окутуучуга кайтарылды";
export const STATUS_REJECTED = "Четке кагылды";
export const STATUS_SIGNED = "Директор кол койду";
export const STATUS_COMPLETED = "Аткарылды";
export const REQUEST_RECIPIENT_FILTERS = ["DIRECTOR", "ACADEMIC_OFFICE", "HR", "ACCOUNTANT", "TEACHER"];
export const DOCUMENT_ACCEPT =
  ".pdf,.doc,.docx,.xls,.xlsx,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
export const DEFAULT_ABSENCE_TIME = {
  ky: "Толук күн",
  ru: "Полный день",
};

export function createInitialForm(language, user) {
  return {
    type: "",
    documentTitle: "",
    reason: "",
    comment: "",
    startDate: "",
    endDate: "",
    absenceTime: DEFAULT_ABSENCE_TIME[language] || DEFAULT_ABSENCE_TIME.ky,
    amount: "",
    items: [emptyItem()],
    destination: "",
    purpose: "",
    // A curator's notice starts with the group from the curator's profile.
    studentGroup: user?.curatorGroup || "",
    studentName: "",
    studentReason: "",
    students: [""],
    eventDate: "",
    status: DIRECTOR_REVIEW_STATUS,
    attachment: null,
  };
}

export function createEditForm(requestItem) {
  return {
    type: requestItem.type || "",
    documentTitle: requestItem.documentTitle || "",
    reason: requestItem.reason || "",
    comment: requestItem.comment || "",
    startDate: requestItem.startDate || "",
    endDate: requestItem.endDate || "",
    absenceTime: requestItem.absenceTime || "",
    amount: typeof requestItem.amount === "number" ? String(requestItem.amount) : "",
    items: requestItem.items?.length
      ? requestItem.items.map((item) => ({ name: item.name, quantity: String(item.quantity), price: String(item.price) }))
      : [emptyItem()],
    destination: requestItem.destination || "",
    purpose: requestItem.purpose || "",
    studentGroup: requestItem.studentGroup || "",
    studentName: requestItem.studentName || "",
    studentReason: requestItem.studentReason || "",
    students: requestItem.students?.length ? requestItem.students : [""],
    eventDate: requestItem.eventDate || "",
    attachment: null,
  };
}

function isUnreadableText(value) {
  const text = String(value || "").trim();
  const questionMarks = text.match(/\?/g) || [];
  const mojibakePairs = text.match(/[РС][\u0400-\u04ff]/g) || [];
  const readablePart = text.replace(/[?\s.,:;!"'()\-вЂ“вЂ”>В«В»/\\]+/g, "");
  return (questionMarks.length >= 3 && !readablePart) || mojibakePairs.length >= 3;
}

export function readableText(value, fallback) {
  const text = String(value || "").trim();
  return text && !isUnreadableText(text) ? text : fallback;
}

const STATUS_LABELS = {
  review: { ky: "Таанышуу үчүн", ru: "Для ознакомления" },
  execution: { ky: "Аткаруу үчүн", ru: "К исполнению" },
  approved: { ky: "Бекитилди", ru: "Одобрено" },
  returned: { ky: "Кайтарылды", ru: "Возвращено" },
  rejected: { ky: "Четке кагылды", ru: "Отклонено" },
  completed: { ky: "Аткарылды", ru: "Исполнено" },
  draft: { ky: "Долбоор", ru: "Черновик" },
  pending: { ky: "Күтүүдө", ru: "Ожидание" },
};

export const STATUS_TONES = {
  review: "tag--blue",
  execution: "tag--blue",
  approved: "tag--green",
  completed: "tag--green",
  returned: "tag--red",
  rejected: "tag--red",
  draft: "",
  pending: "tag--orange",
};

/** Reads a stored status (Kyrgyz, Russian or English, old or new wording) as one of the keys above. */
function statusKey(status) {
  const text = String(status || "").toLowerCase();
  if (text === "долбоор" || text === "черновик" || text === "draft") return "draft";
  if (text.includes("ознаком") || text.includes("тааныш")) return "review";
  if (text.includes("к исполн") || text.includes("execution")) return "execution";
  if (text.includes("кол кой") || text.includes("одоб") || text.includes("approved")) return "approved";
  if (text.includes("четке") || text.includes("отклон") || text.includes("reject")) return "rejected";
  if (text.includes("кайтар") || text.includes("возвра") || text.includes("returned")) return "returned";
  if (text.includes("исполн") || text.includes("аткар") || text.includes("complete")) return "completed";
  return "pending";
}

export function readableStatus(status, language) {
  const labels = STATUS_LABELS[statusKey(status)];
  return labels[language] || labels.ky;
}

export function statusToneClass(status) {
  return STATUS_TONES[statusKey(status)];
}

/** First letters of the surname and the name. */
export function initials(name) {
  return String(name || "")
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part.charAt(0))
    .join("")
    .toUpperCase();
}

/**
 * Steps of the way (sent, director, department, completed) that are behind and the one it stands at.
 * Null for a rejected request: its way is over.
 */
export function requestProgress(status) {
  if (status === STATUS_REJECTED) return null;
  if ([DRAFT_STATUS, STATUS_RETURNED].includes(status)) return { done: 0, current: 0 };
  if (status === DIRECTOR_REVIEW_STATUS) return { done: 1, current: 1 };
  if (status === STATUS_SIGNED) return { done: 2, current: -1 };
  if (status === STATUS_COMPLETED) return { done: 4, current: -1 };
  return { done: 2, current: 2 };
}

export function formatShortDate(value) {
  if (!value) {
    return "-";
  }

  return new Date(value).toLocaleDateString(getLocale());
}
