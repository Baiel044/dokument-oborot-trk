const { REQUEST_TYPE_FIELDS } = require("./catalogs");
const { COLLEGE_TIME_ZONE } = require("./signatureStamp");

const MAX_ITEMS = 50;
const MAX_STUDENTS = 50;
const MAX_AMOUNT = 1e9;
const MAX_TEXT = 300;

/** Extra fields of a request type: "period", "amount", "items", "trip", "student", "report". */
function getRequestFields(type) {
  return REQUEST_TYPE_FIELDS[String(type || "").trim()] || [];
}

/** "12,5" and "12.5" are both accepted. Returns NaN for anything that is not a number. */
function parseNumber(value) {
  const text = String(value ?? "").trim().replace(/\s/g, "").replace(",", ".");
  return /^\d+(\.\d+)?$/.test(text) ? Number(text) : NaN;
}

function roundMoney(value) {
  return Math.round(value * 100) / 100;
}

function parseItems(rawItems) {
  let items = rawItems;
  if (typeof items === "string") {
    try {
      items = JSON.parse(items);
    } catch {
      return null;
    }
  }
  if (!Array.isArray(items) || !items.length || items.length > MAX_ITEMS) {
    return null;
  }

  const parsed = items.map((item) => ({
    name: String(item?.name || "").trim().slice(0, MAX_TEXT),
    quantity: parseNumber(item?.quantity),
    price: parseNumber(item?.price),
  }));
  const valid = parsed.every((item) => item.name && item.quantity > 0 && item.price >= 0);
  return valid ? parsed : null;
}

/** Names of the students in a report, without empty rows. Returns null when there are none or too many. */
function parseStudents(rawStudents) {
  let students = rawStudents;
  if (typeof students === "string") {
    try {
      students = JSON.parse(students);
    } catch {
      return null;
    }
  }
  if (!Array.isArray(students)) {
    return null;
  }
  const names = students.map((name) => String(name ?? "").trim().slice(0, MAX_TEXT)).filter(Boolean);
  return names.length && names.length <= MAX_STUDENTS ? names : null;
}

/** A real "YYYY-MM-DD" date that is not later than today in college time. */
function isPastOrToday(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }
  const date = new Date(`${value}T00:00:00Z`);
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value) {
    return false;
  }
  return value <= new Date().toLocaleDateString("en-CA", { timeZone: COLLEGE_TIME_ZONE });
}

/**
 * Reads the type-specific fields of a request from a form body.
 * Fields the type does not use are cleared, so a request never keeps data of another type.
 * Returns { values } or { message } with the error to show.
 */
function parseRequestDetails(type, body = {}) {
  const fields = getRequestFields(type);
  const values = {
    startDate: "",
    endDate: "",
    absenceTime: "",
    amount: null,
    items: [],
    destination: "",
    purpose: "",
    studentGroup: "",
    studentName: "",
    studentReason: "",
    students: [],
    eventDate: "",
  };

  if (fields.includes("student")) {
    values.studentGroup = String(body.studentGroup || "").trim().slice(0, 60);
    values.studentName = String(body.studentName || "").trim().slice(0, MAX_TEXT);
    values.studentReason = String(body.studentReason || "").trim().slice(0, MAX_TEXT);
    if (!values.studentGroup) {
      return { message: "Тайпаны жазыңыз." };
    }
    if (!values.studentName) {
      return { message: "Студенттин аты-жөнүн жазыңыз." };
    }
    if (!values.studentReason) {
      return { message: "Себебин жазыңыз." };
    }
    if (!String(body.startDate || "").trim()) {
      return { message: "Мөөнөтүн көрсөтүңүз: кайсы күндөн баштап." };
    }
  }

  if (fields.includes("report")) {
    const students = parseStudents(body.students);
    values.studentGroup = String(body.studentGroup || "").trim().slice(0, 60);
    values.studentReason = String(body.studentReason || "").trim().slice(0, MAX_TEXT);
    values.eventDate = String(body.eventDate || "").trim();
    if (!values.studentGroup) {
      return { message: "Тайпаны жазыңыз." };
    }
    if (!students) {
      return { message: `Студенттердин аты-жөнүн жазыңыз: 1ден ${MAX_STUDENTS}гө чейин.` };
    }
    if (!values.studentReason) {
      return { message: "Рапорттун себебин көрсөтүңүз." };
    }
    if (!isPastOrToday(values.eventDate)) {
      return { message: "Болгон күнүн туура көрсөтүңүз: бүгүнкү же мурунку күн." };
    }
    values.students = students;
  }

  if (fields.includes("period")) {
    values.startDate = String(body.startDate || "").trim();
    values.endDate = String(body.endDate || "").trim() || values.startDate;
    // A curator's notice is about the student, so the curator's own time away does not apply.
    values.absenceTime = fields.includes("student") ? "" : String(body.absenceTime || "").trim();
    if (values.startDate && values.endDate && values.endDate < values.startDate) {
      return { message: "Аяктоо күнү башталыш күндөн эрте боло албайт." };
    }
  }

  if (fields.includes("items")) {
    const items = parseItems(body.items);
    if (!items) {
      return { message: "Ар бир буюмдун аталышын, санын жана баасын толтуруңуз." };
    }
    values.items = items;
    values.amount = roundMoney(items.reduce((sum, item) => sum + item.quantity * item.price, 0));
  } else if (fields.includes("amount")) {
    const amount = parseNumber(body.amount);
    if (!(amount > 0) || amount > MAX_AMOUNT) {
      return { message: "Сумманы туура жазыңыз: нөлдөн чоң сан." };
    }
    values.amount = roundMoney(amount);
  }

  if (fields.includes("trip")) {
    values.destination = String(body.destination || "").trim().slice(0, MAX_TEXT);
    values.purpose = String(body.purpose || "").trim().slice(0, MAX_TEXT);
    if (!values.destination) {
      return { message: "Иш сапарга кайда бараарыңызды жазыңыз." };
    }
    if (!values.purpose) {
      return { message: "Иш сапардын максатын жазыңыз." };
    }
  }

  return { values };
}

module.exports = { getRequestFields, parseRequestDetails };
