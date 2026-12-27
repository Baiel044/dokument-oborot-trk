const test = require("node:test");
const assert = require("node:assert/strict");
const { amountInWords, amountWithWords, formatMoney } = require("../src/utils/numberWords");
const { getRequestFields, parseRequestDetails } = require("../src/utils/requestDetails");

test("amounts are written in Kyrgyz words", () => {
  assert.equal(amountInWords(5000), "беш миң сом");
  assert.equal(amountInWords(1), "бир сом");
  assert.equal(amountInWords(100), "жүз сом");
  assert.equal(amountInWords(1000), "миң сом");
  assert.equal(amountInWords(12345), "он эки миң үч жүз кырк беш сом");
  assert.equal(amountInWords(250000), "эки жүз элүү миң сом");
  assert.equal(amountInWords(1600000), "бир миллион алты жүз миң сом");
  assert.equal(amountInWords(90.5), "токсон сом элүү тыйын");
  assert.equal(amountInWords(0), "нөл сом");
});

test("the amount is printed as figures, words in brackets, then the currency", () => {
  assert.equal(amountWithWords(8200), "8 200 (сегиз миң эки жүз) сом");
  assert.equal(amountWithWords(90.5), "90,50 (токсон сом элүү тыйын)");
});

test("money is shown with thousands separated by spaces", () => {
  assert.equal(formatMoney(5000), "5 000");
  assert.equal(formatMoney(1234567.5), "1 234 567,50");
});

test("each request type has its own fields", () => {
  assert.deepEqual(getRequestFields("Өргүүгө арыз"), ["period"]);
  assert.deepEqual(getRequestFields("Иш сапарга чыгуу жөнүндө арыз"), ["period", "trip"]);
  assert.deepEqual(getRequestFields("Керектүү буюмдарды сатып алууга арыз"), ["amount", "items"]);
  assert.deepEqual(getRequestFields("Күйүүчү май алууга арыз"), ["amount"]);
  assert.deepEqual(getRequestFields("Кызматтык кат"), []);
  assert.deepEqual(getRequestFields("Куратордун билдирүүсү"), ["student", "period"]);
});

test("period is kept only for absence and trip requests", () => {
  const body = { startDate: "2026-11-25", endDate: "2026-11-27", absenceTime: "Толук күн" };
  assert.deepEqual(parseRequestDetails("Өргүүгө арыз", body).values, {
    startDate: "2026-11-25",
    endDate: "2026-11-27",
    absenceTime: "Толук күн",
    amount: null,
    items: [],
    destination: "",
    purpose: "",
    studentGroup: "",
    studentName: "",
    studentReason: "",
    students: [],
    eventDate: "",
  });
  const letter = parseRequestDetails("Кызматтык кат", body).values;
  assert.equal(letter.startDate, "");
  assert.equal(letter.absenceTime, "");
});

test("amount is required and must be a positive number", () => {
  const type = "Аванс же акча каражатын бөлүүгө арыз";
  assert.match(parseRequestDetails(type, {}).message, /сумма/i);
  assert.match(parseRequestDetails(type, { amount: "-5" }).message, /сумма/i);
  assert.match(parseRequestDetails(type, { amount: "abc" }).message, /сумма/i);
  assert.equal(parseRequestDetails(type, { amount: "5000" }).values.amount, 5000);
  assert.equal(parseRequestDetails(type, { amount: "12,5" }).values.amount, 12.5);
});

test("purchase amount is the total of the items table", () => {
  const type = "Керектүү буюмдарды сатып алууга арыз";
  const items = JSON.stringify([
    { name: "Кышкы дөңгөлөк", quantity: "4", price: "1250" },
    { name: "Кагаз", quantity: 2, price: 450.5 },
  ]);
  const { values, message } = parseRequestDetails(type, { items, amount: "1" });
  assert.equal(message, undefined);
  assert.equal(values.amount, 5901);
  assert.deepEqual(values.items[1], { name: "Кагаз", quantity: 2, price: 450.5 });

  assert.match(parseRequestDetails(type, { items: "[]" }).message, /буюм/i);
  assert.match(parseRequestDetails(type, { items: "not json" }).message, /буюм/i);
  assert.match(
    parseRequestDetails(type, { items: JSON.stringify([{ name: "", quantity: 1, price: 1 }]) }).message,
    /буюм/i
  );
  assert.match(
    parseRequestDetails(type, { items: JSON.stringify([{ name: "x", quantity: 0, price: 1 }]) }).message,
    /буюм/i
  );
});

test("business trip needs a destination and a purpose", () => {
  const type = "Иш сапарга чыгуу жөнүндө арыз";
  assert.match(parseRequestDetails(type, { purpose: "Семинар" }).message, /кайда/i);
  assert.match(parseRequestDetails(type, { destination: "Бишкек" }).message, /максат/i);
  const { values } = parseRequestDetails(type, { destination: " Бишкек ", purpose: "Семинар" });
  assert.equal(values.destination, "Бишкек");
  assert.equal(values.purpose, "Семинар");
});

test("fields of other types are dropped", () => {
  const { values } = parseRequestDetails("Кызматтык кат", { amount: "100", destination: "Ош" });
  assert.equal(values.amount, null);
  assert.equal(values.destination, "");
});

test("curator notice needs the group, the student, the reason and the start date", () => {
  const type = "Куратордун билдирүүсү";
  const full = {
    studentGroup: " ИТУ-23 ",
    studentName: " Асанов Бекзат ",
    studentReason: " Ооруп калды ",
    startDate: "2026-12-01",
    endDate: "2026-12-03",
    absenceTime: "Толук күн",
  };
  assert.match(parseRequestDetails(type, { ...full, studentGroup: "" }).message, /тайпа/i);
  assert.match(parseRequestDetails(type, { ...full, studentName: " " }).message, /студент/i);
  assert.match(parseRequestDetails(type, { ...full, studentReason: "" }).message, /себеб/i);
  assert.match(parseRequestDetails(type, { ...full, startDate: "" }).message, /мөөнөт/i);
  assert.match(parseRequestDetails(type, { ...full, endDate: "2026-11-30" }).message, /аяктоо/i);

  const { values, message } = parseRequestDetails(type, full);
  assert.equal(message, undefined);
  assert.equal(values.studentGroup, "ИТУ-23");
  assert.equal(values.studentName, "Асанов Бекзат");
  assert.equal(values.studentReason, "Ооруп калды");
  assert.equal(values.startDate, "2026-12-01");
  assert.equal(values.endDate, "2026-12-03");
  // A student's absence has no "time away" of the curator.
  assert.equal(values.absenceTime, "");
});

test("student request types are listed under their own group", () => {
  const { REQUEST_TYPES, REQUEST_TYPE_GROUPS } = require("../src/utils/catalogs");
  assert.ok(REQUEST_TYPES.includes("Куратордун билдирүүсү"));
  assert.ok(REQUEST_TYPES.includes("Окутуучунун рапорту"));
  const group = REQUEST_TYPE_GROUPS.find((item) => item.title === "Студенттер боюнча");
  assert.deepEqual(group?.types, ["Куратордун билдирүүсү", "Окутуучунун рапорту"]);
});

test("student fields are dropped from other types", () => {
  const { values } = parseRequestDetails("Кызматтык кат", { studentName: "Асанов", studentGroup: "ИТУ-23" });
  assert.equal(values.studentName, "");
  assert.equal(values.studentGroup, "");
});

test("teacher report needs the group, the students, the reason and a past date", () => {
  const type = "Окутуучунун рапорту";
  const full = {
    studentGroup: " ПОВ-1-24 ",
    students: JSON.stringify([" Асанов Бакыт ", "", "Эсенова Айгүл"]),
    studentReason: " Тартип бузуу ",
    eventDate: "2026-12-01",
    startDate: "2026-12-01",
  };
  assert.match(parseRequestDetails(type, { ...full, studentGroup: "" }).message, /тайпа/i);
  for (const students of [undefined, "[]", '["  "]', "not json", '{"a":1}', JSON.stringify(Array(51).fill("А"))]) {
    assert.match(parseRequestDetails(type, { ...full, students }).message, /студент/i);
  }
  assert.match(parseRequestDetails(type, { ...full, studentReason: "" }).message, /себеб/i);
  for (const eventDate of ["", "01.12.2026", "2026-02-31", "2999-01-01"]) {
    assert.match(parseRequestDetails(type, { ...full, eventDate }).message, /күн/i);
  }

  const { values, message } = parseRequestDetails(type, full);
  assert.equal(message, undefined);
  assert.equal(values.studentGroup, "ПОВ-1-24");
  assert.deepEqual(values.students, ["Асанов Бакыт", "Эсенова Айгүл"]);
  assert.equal(values.studentReason, "Тартип бузуу");
  assert.equal(values.eventDate, "2026-12-01");
  assert.equal(values.startDate, "");

  const other = parseRequestDetails("Кызматтык кат", full).values;
  assert.deepEqual(other.students, []);
  assert.equal(other.eventDate, "");
});
