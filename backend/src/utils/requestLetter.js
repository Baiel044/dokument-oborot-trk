const crypto = require("crypto");
const { COLLEGE_TIME_ZONE, formatSignerName } = require("./signatureStamp");

// Status of a request the author has sent to the director.
const SENT_TO_DIRECTOR = "Директор карап жатат";

// Kyrgyz suffix vowel by the last vowel of the word: back а/о, front е/ө.
const SUFFIX_VOWEL = {
  а: "а", ы: "а", у: "а", я: "а", ю: "а",
  о: "о", ё: "о",
  е: "е", э: "е", и: "е",
  ө: "ө", ү: "ө",
};
const VOICELESS = new Set([..."кпстфхцчшщ"]);
// "уулу" / "кызы" already end in the possessive suffix, so the case ending takes "н".
const POSSESSIVE_ENDINGS = /(уулу|кызы)$/i;

const REQUEST_HEADINGS = {
  "Кызматтык кат": "КЫЗМАТТЫК КАТ",
  "Куратордун билдирүүсү": "БИЛДИРҮҮ",
  "Окутуучунун рапорту": "РАПОРТ",
};
const DEFAULT_HEADING = "АРЫЗ";

function splitLastWord(text) {
  const value = String(text || "").trim();
  const index = value.lastIndexOf(" ");
  return [value.slice(0, index + 1), value.slice(index + 1)];
}

function getSuffixVowel(word) {
  const letters = [...word.toLowerCase()].reverse();
  const vowel = letters.find((letter) => SUFFIX_VOWEL[letter]);
  return vowel ? SUFFIX_VOWEL[vowel] : "";
}

/** Adds a case ending to the last word, or leaves the text as it is when the word is not Kyrgyz Cyrillic. */
function addCaseEnding(text, buildEnding) {
  const [head, word] = splitLastWord(text);
  const vowel = getSuffixVowel(word);
  if (!word || !vowel) {
    return String(text || "").trim();
  }
  const lastLetter = word.slice(-1).toLowerCase();
  return `${head}${word}${buildEnding({ word, vowel, lastLetter })}`;
}

/** "К.Р. Дуйшенов" → "К.Р. Дуйшеновго" (кимге?). */
function toDative(text) {
  return addCaseEnding(text, ({ word, vowel, lastLetter }) => {
    if (POSSESSIVE_ENDINGS.test(word)) {
      return `н${vowel}`;
    }
    return `${VOICELESS.has(lastLetter) ? "к" : "г"}${vowel}`;
  });
}

/** "Б. Бактыбек уулу" → "Б. Бактыбек уулунан" (кимден?). */
function toAblative(text) {
  return addCaseEnding(text, ({ word, vowel, lastLetter }) => {
    if (POSSESSIVE_ENDINGS.test(word)) {
      return `н${vowel}н`;
    }
    return `${VOICELESS.has(lastLetter) ? "т" : "д"}${vowel}н`;
  });
}

/** Title in the middle of the letter: "АРЫЗ", "КЫЗМАТТЫК КАТ" for a service letter, "БИЛДИРҮҮ" for a curator's notice, "РАПОРТ" for a teacher's report. */
function getRequestHeading(type) {
  return REQUEST_HEADINGS[String(type || "").trim()] || DEFAULT_HEADING;
}

/** The creation time → "25.11.2026-ж." in college time, as Kyrgyz letters write dates. */
function formatLetterDate(createdAt) {
  if (!createdAt) {
    return "";
  }
  return `${new Date(createdAt).toLocaleDateString("ru-RU", { timeZone: COLLEGE_TIME_ZONE })}-ж.`;
}

/** "№1/12" and the creation time → "25.11.2026-ж. № 1/12". */
function formatNumberAndDate(documentNumber, createdAt) {
  const number = String(documentNumber || "").trim().replace(/^№\s*/, "№ ");
  return [formatLetterDate(createdAt), number].filter(Boolean).join(" ");
}

/** "2026-11-25", "2026-11-27" → "25.11.2026 – 27.11.2026"; one day is shown once. */
function formatPeriod(startDate, endDate) {
  const toLocal = (value) => String(value || "").split("-").reverse().join(".");
  const start = toLocal(startDate);
  const end = toLocal(endDate);
  return !end || end === start ? start : `${start} – ${end}`;
}

const COLLEGE_DIRECTOR = "Таш-Көмүр аймактык колледжинин директору";

/** "Окутуучу" → "окутуучу" in the middle of the address; "IT адиси" and "ТАКтын ..." stay as typed. */
function lowerFirstLetter(text) {
  const value = String(text || "").trim();
  return /^\p{Lu}\p{Ll}/u.test(value) ? value[0].toLocaleLowerCase("ky") + value.slice(1) : value;
}

/** Right-hand block under the letterhead: to the director, an empty line, then from the author. */
function buildAddressLines({ director, author }) {
  const directorName = formatSignerName(director?.fullName);
  const authorName = formatSignerName(author?.fullName);
  return [
    ...(directorName ? [COLLEGE_DIRECTOR, toDative(directorName)] : [`${COLLEGE_DIRECTOR}на`]),
    "",
    ...(author?.position ? [lowerFirstLetter(author.position)] : []),
    ...(authorName ? [toAblative(authorName)] : []),
  ];
}

/**
 * The author's electronic signature: signing in and sending the request is the signature.
 * Its time is the latest send to the director (a returned request is signed again when resent),
 * and its code is derived from the request, the author and that time, so it never changes.
 */
function buildAuthorSignature(request) {
  if (!request?.id || !request?.userId) {
    return null;
  }
  const sends = (request.routeHistory || []).filter(
    (step) => step.actorUserId === request.userId && step.status === SENT_TO_DIRECTOR && step.createdAt
  );
  const signedAt = sends.length ? sends[sends.length - 1].createdAt : request.createdAt;
  if (!signedAt) {
    return null;
  }
  const code = crypto
    .createHash("sha256")
    .update(`author|${request.id}|${request.userId}|${signedAt}`)
    .digest("hex")
    .slice(0, 8)
    .toUpperCase();
  return { signedAt, code };
}

module.exports = {
  buildAddressLines,
  buildAuthorSignature,
  formatLetterDate,
  formatNumberAndDate,
  formatPeriod,
  getRequestHeading,
  toAblative,
  toDative,
};
