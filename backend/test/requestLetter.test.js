const test = require("node:test");
const assert = require("node:assert/strict");
const {
  toDative,
  toAblative,
  getRequestHeading,
  formatNumberAndDate,
  formatPeriod,
  buildAddressLines,
  formatLetterDate,
  buildAuthorSignature,
} = require("../src/utils/requestLetter");

test("dative suffix follows Kyrgyz vowel harmony and the last sound", () => {
  assert.equal(toDative("К.Р. Дуйшенов"), "К.Р. Дуйшеновго");
  assert.equal(toDative("К.Б. Асанова"), "К.Б. Асановага");
  assert.equal(toDative("А. Мамыт"), "А. Мамытка");
  assert.equal(toDative("Б. Эшимкул"), "Б. Эшимкулга");
  assert.equal(toDative("А. Үсөнбек"), "А. Үсөнбекке");
  assert.equal(toDative("Б. Бактыбек уулу"), "Б. Бактыбек уулуна");
});

test("ablative suffix follows Kyrgyz vowel harmony and the last sound", () => {
  assert.equal(toAblative("Б. Бактыбек уулу"), "Б. Бактыбек уулунан");
  assert.equal(toAblative("А. Асан кызы"), "А. Асан кызынан");
  assert.equal(toAblative("К.Р. Дуйшенов"), "К.Р. Дуйшеновдон");
  assert.equal(toAblative("К.Б. Асанова"), "К.Б. Асановадан");
  assert.equal(toAblative("А. Мамыт"), "А. Мамыттан");
  assert.equal(toAblative("Н. Темирбекова"), "Н. Темирбековадан");
  assert.equal(toAblative("Т. Сыдыкбаев"), "Т. Сыдыкбаевден");
  assert.equal(toAblative("А. Төлөн"), "А. Төлөндөн");
  assert.equal(toAblative("А. Бөрүбаев"), "А. Бөрүбаевден");
});

test("names without Cyrillic letters are left without a suffix", () => {
  assert.equal(toAblative("Nuris Tilekbergiev"), "Nuris Tilekbergiev");
  assert.equal(toDative(""), "");
});

test("heading depends on the request type", () => {
  assert.equal(getRequestHeading("Кызматтык кат"), "КЫЗМАТТЫК КАТ");
  assert.equal(getRequestHeading("Окутуучунун рапорту"), "РАПОРТ");
  assert.equal(getRequestHeading("Өргүүгө арыз"), "АРЫЗ");
  assert.equal(getRequestHeading("Жумуштан суранып чыгуу"), "АРЫЗ");
  assert.equal(getRequestHeading(undefined), "АРЫЗ");
});

test("date comes first with the -ж. suffix, then the number, in college time", () => {
  assert.equal(formatNumberAndDate("№1/12", "2026-11-25T20:30:00.000Z"), "26.11.2026-ж. № 1/12");
  assert.equal(formatNumberAndDate("", "2026-11-25T05:00:00.000Z"), "25.11.2026-ж.");
  assert.equal(formatLetterDate("2026-11-25T20:30:00.000Z"), "26.11.2026-ж.");
  assert.equal(formatLetterDate(""), "");
});

test("period uses day.month.year and shows one day once", () => {
  assert.equal(formatPeriod("2026-11-25", "2026-11-27"), "25.11.2026 – 27.11.2026");
  assert.equal(formatPeriod("2026-11-25", "2026-11-25"), "25.11.2026");
  assert.equal(formatPeriod("2026-11-25", ""), "25.11.2026");
});

test("address block names the director and the author", () => {
  assert.deepEqual(
    buildAddressLines({
      director: { fullName: "Дуйшенов Канат Райымбекович" },
      author: { fullName: "Бактыбек уулу Байэл", position: "Информатика мугалими" },
    }),
    ["Таш-Көмүр аймактык колледжинин директору", "К.Р. Дуйшеновго", "", "информатика мугалими", "Б. Бактыбек уулунан"]
  );
  assert.deepEqual(
    buildAddressLines({
      director: { fullName: "Канат Райымбекович Дуйшенов" },
      author: { fullName: "Байэл Бактыбек уулу", position: "компьютердик технологиянын адиси" },
    }),
    ["Таш-Көмүр аймактык колледжинин директору", "К.Р. Дуйшеновго", "", "компьютердик технологиянын адиси", "Б. Бактыбек уулунан"]
  );
  assert.deepEqual(
    buildAddressLines({ director: null, author: { fullName: "Асанова Канышай Бабатаевна" } }),
    ["Таш-Көмүр аймактык колледжинин директоруна", "", "К.Б. Асановадан"]
  );
});

test("a position keeps its abbreviations but starts with a small letter", () => {
  const lines = (position) =>
    buildAddressLines({ director: null, author: { fullName: "Асанова Канышай Бабатаевна", position } });
  assert.equal(lines("Окутуучу")[2], "окутуучу");
  assert.equal(lines("IT адиси")[2], "IT адиси");
  assert.equal(lines("ТАКтын окутуучусу")[2], "ТАКтын окутуучусу");
});

test("the author's electronic signature is the latest time they sent the request", () => {
  const request = {
    id: "req_1",
    userId: "user_teacher",
    createdAt: "2026-11-27T04:00:00.000Z",
    routeHistory: [
      { actorUserId: "user_teacher", status: "Директор карап жатат", createdAt: "2026-11-27T04:00:00.000Z" },
      { actorUserId: "user_director", status: "Окутуучуга кайтарылды", createdAt: "2026-11-27T06:00:00.000Z" },
      { actorUserId: "user_teacher", status: "Директор карап жатат", createdAt: "2026-11-27T08:30:00.000Z" },
      { actorUserId: "user_director", status: "Директор кол койду", createdAt: "2026-11-28T09:00:00.000Z" },
    ],
  };
  const signature = buildAuthorSignature(request);
  assert.equal(signature.signedAt, "2026-11-27T08:30:00.000Z");
  assert.match(signature.code, /^[0-9A-F]{8}$/);
  assert.equal(buildAuthorSignature(request).code, signature.code, "the code does not change");

  const otherRequest = buildAuthorSignature({ ...request, id: "req_2" });
  assert.notEqual(otherRequest.code, signature.code);

  // Old requests without a route history fall back to the creation time.
  assert.equal(buildAuthorSignature({ id: "req_3", userId: "u", createdAt: "2026-11-20T04:00:00.000Z" }).signedAt, "2026-11-20T04:00:00.000Z");
  assert.equal(buildAuthorSignature({ id: "req_4" }), null);
});
