const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const { PDFDocument, StandardFonts, rgb } = require("pdf-lib");
const fontkit = require("@pdf-lib/fontkit");
const QRCode = require("qrcode");
const { SERIF_FONT_PATHS, getPdfFontCandidates } = require("./pdfFonts");
const { UPLOAD_DIR } = require("./config");
const {
  LETTERHEAD_IMAGE_PATH: LETTERHEAD_IMAGE,
  getLetterheadTemplatePath,
  getTemplateContentBox,
} = require("./letterhead");
const {
  STAMP_HEIGHT,
  drawSignatureStamp,
  formatFullName,
  formatSignedAt,
  formatSignerName,
} = require("./signatureStamp");
const {
  buildAddressLines,
  buildAuthorSignature,
  formatLetterDate,
  formatNumberAndDate,
  formatPeriod,
  getRequestHeading,
} = require("./requestLetter");
const { getRequestFields } = require("./requestDetails");
const { amountWithWords, formatMoney } = require("./numberWords");
const { buildVerificationUrl } = require("./verification");

// Leaves room for the footer line and note at the bottom of every page.
const PDF_BOTTOM_MARGIN = 62;
const SIGNATURE_BOTTOM_MARGIN = 50;

function buildSafePdfName(title) {
  const safeBaseName = String(title || "official-document")
    .normalize("NFKD")
    .replace(/[^\x00-\x7F]/g, "")
    .replace(/[^a-zA-Z0-9_-]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "")
    .toLowerCase();

  return `${Date.now()}-${safeBaseName || "official-document"}.pdf`;
}

function wrapText(text, font, fontSize, maxWidth) {
  const words = String(text || "").split(/\s+/).filter(Boolean);
  if (!words.length) {
    return [""];
  }

  const lines = [];
  let current = words[0];

  for (let index = 1; index < words.length; index += 1) {
    const candidate = `${current} ${words[index]}`;
    if (font.widthOfTextAtSize(candidate, fontSize) <= maxWidth) {
      current = candidate;
    } else {
      lines.push(current);
      current = words[index];
    }
  }

  lines.push(current);
  return lines;
}

function transliterate(text) {
  const map = {
    А: "A",
    Б: "B",
    В: "V",
    Г: "G",
    Д: "D",
    Е: "E",
    Ё: "Yo",
    Ж: "Zh",
    З: "Z",
    И: "I",
    Й: "Y",
    К: "K",
    Л: "L",
    М: "M",
    Н: "N",
    О: "O",
    П: "P",
    Р: "R",
    С: "S",
    Т: "T",
    У: "U",
    Ф: "F",
    Х: "Kh",
    Ц: "Ts",
    Ч: "Ch",
    Ш: "Sh",
    Щ: "Sch",
    Ъ: "",
    Ы: "Y",
    Ь: "",
    Э: "E",
    Ю: "Yu",
    Я: "Ya",
    Ң: "N",
    Ү: "U",
    Ө: "O",
    Қ: "K",
    Һ: "H",
    Ұ: "U",
    а: "a",
    б: "b",
    в: "v",
    г: "g",
    д: "d",
    е: "e",
    ё: "yo",
    ж: "zh",
    з: "z",
    и: "i",
    й: "y",
    к: "k",
    л: "l",
    м: "m",
    н: "n",
    о: "o",
    п: "p",
    р: "r",
    с: "s",
    т: "t",
    у: "u",
    ф: "f",
    х: "kh",
    ц: "ts",
    ч: "ch",
    ш: "sh",
    щ: "sch",
    ъ: "",
    ы: "y",
    ь: "",
    э: "e",
    ю: "yu",
    я: "ya",
    ң: "n",
    ү: "u",
    ө: "o",
    қ: "k",
    һ: "h",
    ұ: "u",
  };

  return String(text || "")
    .split("")
    .map((symbol) => map[symbol] ?? symbol)
    .join("");
}


async function embedPdfFont(pdfDoc) {
  pdfDoc.registerFontkit(fontkit);
  const fontPath = getPdfFontCandidates().find((candidate) => fs.existsSync(candidate));

  if (fontPath) {
    const fontBytes = fs.readFileSync(fontPath);
    const font = await pdfDoc.embedFont(fontBytes, { subset: true });
    return {
      font,
      toPdfText: (text) => String(text || ""),
    };
  }

  const font = await pdfDoc.embedFont(StandardFonts.Helvetica);
  return {
    font,
    toPdfText: (text) => transliterate(text),
  };
}

// Every letter text is 14 pt, as the college prints its paper documents.
const TEXT_SIZE = 14;
const LINE_HEIGHT = 17;
const QR_GAP = 16;
// Official letters are printed in black; only the stamp and the QR code stand out.
const TEXT_COLOR = rgb(0, 0, 0);
const MUTED_COLOR = rgb(0.3, 0.3, 0.3);
const SMALL_SIZE = 11;
const FOOTER_SIZE = 9;
const FOOTER_Y = 30;
const PARAGRAPH_INDENT = 36;

// Spacing of the usual layout and of the tighter one used when the stamp would end up alone on a page.
const REGULAR_LAYOUT = { labelGap: 2, paragraphGap: 8, addressGap: 14, headingGap: 22, cellPadding: 5, tableGap: 18, stampGap: 16 };
const COMPACT_LAYOUT = { labelGap: 0, paragraphGap: 3, addressGap: 8, headingGap: 14, cellPadding: 3, tableGap: 14, stampGap: 12 };

/** Liberation Serif has the same letter widths as Times New Roman and is free to ship with the code. */
async function embedLetterFonts(pdfDoc) {
  if (fs.existsSync(SERIF_FONT_PATHS.regular) && fs.existsSync(SERIF_FONT_PATHS.bold)) {
    pdfDoc.registerFontkit(fontkit);
    const font = await pdfDoc.embedFont(fs.readFileSync(SERIF_FONT_PATHS.regular), { subset: true });
    const bold = await pdfDoc.embedFont(fs.readFileSync(SERIF_FONT_PATHS.bold), { subset: true });
    return { font, bold, toPdfText: (text) => String(text || "") };
  }
  const fallback = await embedPdfFont(pdfDoc);
  return { ...fallback, bold: fallback.font };
}

/**
 * Draws the request letter. Returns the PDF, the signature code and whether the stamp
 * had to start a new page.
 */
async function buildOfficialRequestPdf({ request, author, director, addressee = director }, layout) {
  const templatePdf = fs.existsSync(getLetterheadTemplatePath())
    ? await PDFDocument.load(fs.readFileSync(getLetterheadTemplatePath()))
    : null;
  const pdfDoc = await PDFDocument.create();

  async function addPage() {
    if (templatePdf) {
      const [templatePage] = await pdfDoc.copyPages(templatePdf, [0]);
      return pdfDoc.addPage(templatePage);
    }
    return pdfDoc.addPage([595.28, 841.89]);
  }

  let page = await addPage();
  const { font, bold, toPdfText } = await embedLetterFonts(pdfDoc);

  const pageWidth = page.getWidth();
  // On the letterhead the text lines up with the ends of its separator line.
  const contentBox = templatePdf
    ? getTemplateContentBox(page, 52)
    : { startY: page.getHeight() - 70, left: 52, right: pageWidth - 52 };
  const margin = contentBox.left;
  const contentWidth = contentBox.right - contentBox.left;
  const pageStartY = contentBox.startY;
  let cursorY = pageStartY;
  let bottomMargin = PDF_BOTTOM_MARGIN;

  if (!templatePdf && fs.existsSync(LETTERHEAD_IMAGE)) {
    const letterheadImage = await pdfDoc.embedPng(fs.readFileSync(LETTERHEAD_IMAGE));
    const bannerWidth = 170;
    const bannerHeight = (letterheadImage.height / letterheadImage.width) * bannerWidth;
    page.drawImage(letterheadImage, {
      x: pageWidth - margin - bannerWidth,
      y: page.getHeight() - margin - bannerHeight + 10,
      width: bannerWidth,
      height: bannerHeight,
    });
    page.drawLine({
      start: { x: margin, y: page.getHeight() - margin - bannerHeight - 12 },
      end: { x: pageWidth - margin, y: page.getHeight() - margin - bannerHeight - 12 },
      thickness: 1,
      color: rgb(0.78, 0.83, 0.9),
    });
    cursorY = page.getHeight() - margin - bannerHeight - 36;
  }

  function drawFallbackFrame() {
    if (templatePdf) {
      return;
    }

    page.drawRectangle({
      x: 36,
      y: 36,
      width: page.getWidth() - 72,
      height: page.getHeight() - 72,
      borderWidth: 1,
      borderColor: rgb(0.74, 0.8, 0.9),
    });
  }

  async function ensureSpace(height) {
    if (cursorY - height > bottomMargin) {
      return;
    }

    page = await addPage();
    cursorY = pageStartY;
    drawFallbackFrame();
  }

  async function drawLines(lines, { color = TEXT_COLOR, gap = 0, x = margin, lineFont = font, size = TEXT_SIZE } = {}) {
    const lineHeight = size === TEXT_SIZE ? LINE_HEIGHT : Math.round(size * 1.3);
    for (const line of lines) {
      await ensureSpace(lineHeight + 4);
      page.drawText(toPdfText(line), { x, y: cursorY, size, font: lineFont, color });
      cursorY -= lineHeight + gap;
    }
  }

  function wrap(text, width = contentWidth, lineFont = font, size = TEXT_SIZE) {
    return wrapText(toPdfText(text), lineFont, size, width);
  }

  /** Splits text so that the first line can be narrower than the rest (indent or a label before it). */
  function wrapWithFirstWidth(text, firstWidth, width = contentWidth) {
    const [first = "", ...restWords] = String(text || "").split(/\s+/).filter(Boolean).reduce(
      (lines, word) => {
        const current = lines[lines.length - 1];
        const limit = lines.length === 1 ? firstWidth : width;
        const candidate = current ? `${current} ${word}` : word;
        if (!current || font.widthOfTextAtSize(toPdfText(candidate), TEXT_SIZE) <= limit) {
          lines[lines.length - 1] = candidate;
        } else {
          lines.push(word);
        }
        return lines;
      },
      [""]
    );
    return [first, ...restWords].map(toPdfText);
  }

  /** The letter text: paragraphs with an indented first line, as on a typed letter. */
  async function drawBody(text) {
    const paragraphs = String(text || "").split(/\n+/).map((item) => item.trim()).filter(Boolean);
    for (const paragraph of paragraphs) {
      const lines = wrapWithFirstWidth(paragraph, contentWidth - PARAGRAPH_INDENT);
      for (const [index, line] of lines.entries()) {
        await ensureSpace(LINE_HEIGHT + 4);
        page.drawText(line, { x: margin + (index === 0 ? PARAGRAPH_INDENT : 0), y: cursorY, size: TEXT_SIZE, font, color: TEXT_COLOR });
        cursorY -= LINE_HEIGHT + layout.labelGap;
      }
      cursorY -= layout.paragraphGap;
    }
  }

  /** "Мөөнөтү: 01.12.2026 – 03.12.2026" with the label in bold; nothing is printed for an empty value. */
  async function drawField(label, value) {
    if (!String(value ?? "").trim()) {
      return;
    }
    const labelText = toPdfText(`${label}: `);
    const labelWidth = bold.widthOfTextAtSize(labelText, TEXT_SIZE);
    const lines = wrapWithFirstWidth(value, contentWidth - labelWidth);
    await ensureSpace((LINE_HEIGHT + layout.labelGap) * Math.min(lines.length, 3) + 4);
    page.drawText(labelText, { x: margin, y: cursorY, size: TEXT_SIZE, font: bold, color: TEXT_COLOR });
    for (const [index, line] of lines.entries()) {
      await ensureSpace(LINE_HEIGHT + 4);
      page.drawText(line, { x: margin + (index === 0 ? labelWidth : 0), y: cursorY, size: TEXT_SIZE, font, color: TEXT_COLOR });
      cursorY -= LINE_HEIGHT + layout.labelGap;
    }
  }

  /**
   * One line closing the letter: on the right the author's electronic signature (they signed by
   * sending the request from their own account), on the left when they signed and its code.
   */
  async function drawAuthorSignature(date, name, signature) {
    await ensureSpace(LINE_HEIGHT * 3);
    cursorY -= LINE_HEIGHT;
    const right = margin + contentWidth;
    const signedLine = toPdfText(`Электрондук кол койду: ${name}`);
    const when = signature ? toPdfText(`${formatSignedAt(signature.signedAt)} · код ${signature.code}`) : toPdfText(date);
    const whenSize = signature ? SMALL_SIZE : TEXT_SIZE;
    page.drawText(when, { x: margin, y: cursorY, size: whenSize, font, color: signature ? MUTED_COLOR : TEXT_COLOR });
    page.drawText(signedLine, { x: right - font.widthOfTextAtSize(signedLine, TEXT_SIZE), y: cursorY, size: TEXT_SIZE, font, color: TEXT_COLOR });
    cursorY -= LINE_HEIGHT + layout.paragraphGap * 2;
  }

  /** "Чечими: Макулдашылды." followed by the director's comment. */
  async function drawDecision(comment) {
    const text = ["Макулдашылды.", String(comment || "").trim()].filter(Boolean).join(" ");
    await drawField("Чечими", text);
    cursorY -= layout.paragraphGap;
  }

  // Purchase table: № | Аталышы | Саны | Баасы | Жалпы, with the grand total in the last row.
  async function drawItemsTable(items, total) {
    const padding = layout.cellPadding;
    const widths = [30, contentWidth - 30 - 72 - 92 - 104, 72, 92, 104];
    const lineColor = rgb(0.45, 0.45, 0.45);

    async function drawRow(cells, { header = false, align = [] } = {}) {
      const wrapped = cells.map((cell, index) => wrap(cell, widths[index] - padding * 2));
      const height = Math.max(...wrapped.map((lines) => lines.length)) * LINE_HEIGHT + padding * 2;
      await ensureSpace(height + 4);
      let x = margin;
      wrapped.forEach((lines, index) => {
        page.drawRectangle({
          x,
          y: cursorY - height,
          width: widths[index],
          height,
          borderWidth: 0.75,
          borderColor: lineColor,
          color: header ? rgb(0.93, 0.93, 0.93) : undefined,
        });
        lines.forEach((line, lineIndex) => {
          const cellFont = header ? bold : font;
          const lineWidth = cellFont.widthOfTextAtSize(line, TEXT_SIZE);
          const textX = align[index] === "right" ? x + widths[index] - padding - lineWidth : x + padding;
          page.drawText(line, {
            x: textX,
            y: cursorY - padding - TEXT_SIZE - lineIndex * LINE_HEIGHT + 3,
            size: TEXT_SIZE,
            font: cellFont,
            color: TEXT_COLOR,
          });
        });
        x += widths[index];
      });
      cursorY -= height;
    }

    await drawLines(["Сатып алынуучу буюмдар:"], { lineFont: bold, gap: 4 });
    await drawRow(["№", "Аталышы", "Саны", "Баасы", "Жалпы"], {
      header: true,
    });
    const align = ["left", "left", "right", "right", "right"];
    for (const [index, item] of items.entries()) {
      await drawRow(
        [
          String(index + 1),
          item.name,
          formatMoney(item.quantity),
          formatMoney(item.price),
          formatMoney(item.quantity * item.price),
        ],
        { align }
      );
    }

    // The total row spans the first four columns.
    const totalWidth = widths.slice(0, 4).reduce((sum, width) => sum + width, 0);
    const height = LINE_HEIGHT + padding * 2;
    await ensureSpace(height + 4);
    page.drawRectangle({ x: margin, y: cursorY - height, width: totalWidth, height, borderWidth: 0.75, borderColor: lineColor });
    page.drawRectangle({ x: margin + totalWidth, y: cursorY - height, width: widths[4], height, borderWidth: 0.75, borderColor: lineColor });
    const label = toPdfText("Жалпы сумма");
    const totalText = toPdfText(formatMoney(total));
    const textY = cursorY - padding - TEXT_SIZE + 3;
    page.drawText(label, { x: margin + totalWidth - padding - bold.widthOfTextAtSize(label, TEXT_SIZE), y: textY, size: TEXT_SIZE, font: bold, color: TEXT_COLOR });
    page.drawText(totalText, { x: margin + contentWidth - padding - bold.widthOfTextAtSize(totalText, TEXT_SIZE), y: textY, size: TEXT_SIZE, font: bold, color: TEXT_COLOR });
    cursorY -= height + layout.tableGap;
  }

  /** QR code with the public check page of this document, drawn as vector squares. */
  function drawQrCode(url, x, topY, size) {
    const { modules } = QRCode.create(url, { errorCorrectionLevel: "M" });
    const cell = size / modules.size;
    for (let row = 0; row < modules.size; row += 1) {
      for (let column = 0; column < modules.size; column += 1) {
        if (modules.get(row, column)) {
          page.drawRectangle({
            x: x + column * cell,
            y: topY - (row + 1) * cell,
            width: cell + 0.05,
            height: cell + 0.05,
            color: rgb(0, 0, 0),
          });
        }
      }
    }
  }

  /** QR code and the check link on the left, the director's stamp on the right, the signature details below. */
  async function drawStamp(signerName, verificationUrl, details) {
    const detailLines = wrap(details, contentWidth, font, SMALL_SIZE);
    // The stamp starts slightly above the cursor; below it come the gap and the signature details.
    await ensureSpace(STAMP_HEIGHT - 6 + layout.stampGap + Math.round(SMALL_SIZE * 1.3) * detailLines.length);
    const topY = cursorY + 6;
    drawQrCode(verificationUrl, margin, topY, STAMP_HEIGHT);
    const captionX = margin + STAMP_HEIGHT + 10;
    const captionWidth = contentWidth * 0.5 - STAMP_HEIGHT - 10;
    const caption = [
      ...wrap("Документтин чындыгын QR же шилтеме аркылуу текшериңиз:", captionWidth, font, SMALL_SIZE),
      toPdfText(verificationUrl.replace(/^https?:\/\//, "")),
    ];
    caption.forEach((line, index) => {
      page.drawText(line, { x: captionX, y: topY - 12 - index * 14, size: SMALL_SIZE, font, color: MUTED_COLOR });
    });
    await drawSignatureStamp({
      pdfDoc,
      page,
      font,
      toPdfText,
      right: margin + contentWidth,
      topY,
      maxWidth: contentWidth * 0.45,
      signerName,
    });
    cursorY = topY - STAMP_HEIGHT - layout.stampGap;
    await drawLines(detailLines, { color: MUTED_COLOR, size: SMALL_SIZE });
  }

  /** A thin line and a small note at the bottom of every page: the signature code and the page number. */
  function drawFooters(code) {
    const pages = pdfDoc.getPages();
    const note = toPdfText(`Документ автоматтык түрдө түзүлгөн жана расмий статуска ээ. ЭЦП ${code}`);
    pages.forEach((item, index) => {
      item.drawLine({
        start: { x: margin, y: FOOTER_Y + 12 },
        end: { x: margin + contentWidth, y: FOOTER_Y + 12 },
        thickness: 0.5,
        color: rgb(0.6, 0.6, 0.6),
      });
      item.drawText(note, { x: margin, y: FOOTER_Y, size: FOOTER_SIZE, font, color: MUTED_COLOR });
      const pageText = toPdfText(`${index + 1}/${pages.length}-бет`);
      item.drawText(pageText, {
        x: margin + contentWidth - font.widthOfTextAtSize(pageText, FOOTER_SIZE),
        y: FOOTER_Y,
        size: FOOTER_SIZE,
        font,
        color: MUTED_COLOR,
      });
    });
  }

  // Right-hand block: "ТАКтын директору ...го" and the author "...дан".
  async function drawAddressBlock(lines) {
    const blockX = margin + contentWidth * 0.5;
    const wrapped = lines.flatMap((line) => wrap(line, margin + contentWidth - blockX));
    await ensureSpace(wrapped.length * LINE_HEIGHT + 8);
    await drawLines(wrapped, { x: blockX });
    cursorY -= layout.addressGap;
  }

  function drawCentered(text, lineFont = font, color = TEXT_COLOR) {
    const value = toPdfText(text);
    const width = lineFont.widthOfTextAtSize(value, TEXT_SIZE);
    page.drawText(value, {
      x: margin + Math.max(0, (contentWidth - width) / 2),
      y: cursorY,
      size: TEXT_SIZE,
      font: lineFont,
      color,
    });
    cursorY -= LINE_HEIGHT;
  }

  const signatureCode = crypto
    .createHash("sha256")
    .update(`${request.id}|${request.updatedAt || request.createdAt}|${director.fullName}`)
    .digest("hex")
    .slice(0, 16)
    .toUpperCase();

  drawFallbackFrame();

  // The letterhead template already carries the college name.
  if (!templatePdf) {
    drawCentered("ТАШ-КӨМҮР АЙМАКТЫК КОЛЛЕДЖИ", bold);
    cursorY -= 12;
  }

  await drawAddressBlock(buildAddressLines({ director: addressee, author }));
  await ensureSpace(LINE_HEIGHT * 4);
  const heading = getRequestHeading(request.type);
  drawCentered(heading, bold);
  drawCentered(formatNumberAndDate(request.documentNumber, request.createdAt), font, MUTED_COLOR);
  // The title is printed only when it says more than the heading and the type already do.
  const title = String(request.documentTitle || "").trim();
  const sameAsType = [request.type, heading].some((item) => String(item || "").trim().toLowerCase() === title.toLowerCase());
  if (title && !sameAsType) {
    for (const line of wrap(title, contentWidth * 0.8, bold)) {
      drawCentered(line, bold);
    }
  }
  cursorY -= layout.headingGap;

  await drawBody(request.reason);
  const fields = getRequestFields(request.type);
  if (fields.includes("student")) {
    await drawField("Тайпа", request.studentGroup);
    await drawField("Студент", request.studentName);
    await drawField("Себеби", request.studentReason);
  }
  if (fields.includes("report")) {
    const students = request.students || [];
    await drawField("Тайпа", request.studentGroup);
    if (students.length > 1) {
      await drawLines(["Студенттер:"], { lineFont: bold, gap: layout.labelGap });
      for (const [index, name] of students.entries()) {
        await drawLines(wrap(`${index + 1}. ${name}`, contentWidth - PARAGRAPH_INDENT), {
          x: margin + PARAGRAPH_INDENT,
          gap: layout.labelGap,
        });
      }
    } else {
      await drawField("Студент", students[0]);
    }
    await drawField("Себеби", request.studentReason);
    await drawField("Болгон күнү", formatPeriod(request.eventDate));
  }
  if (fields.includes("period") && request.startDate) {
    await drawField("Мөөнөтү", formatPeriod(request.startDate, request.endDate));
  }
  if (fields.includes("period") && !fields.includes("student")) {
    await drawField("Убактысы", request.absenceTime);
  }
  if (fields.includes("trip")) {
    await drawField("Кайда барат", request.destination);
    await drawField("Максаты", request.purpose);
  }
  if (fields.includes("items") && request.items?.length) {
    cursorY -= 4;
    await drawItemsTable(request.items, request.amount);
  }
  if (fields.includes("amount") && typeof request.amount === "number") {
    await drawField("Сумма", amountWithWords(request.amount));
  }
  await drawField("Кошумча маалымат", request.comment);
  await drawAuthorSignature(
    formatLetterDate(request.createdAt),
    formatSignerName(author?.fullName),
    buildAuthorSignature(request)
  );

  // Decision, stamp and QR code stay together on one page.
  const signatureDetails = `Кол койгон: ${formatFullName(director.fullName)}. ЭЦП ${signatureCode}, ${formatSignedAt(
    request.updatedAt || request.createdAt
  )}`;
  const decisionText = ["Макулдашылды.", String(request.directorComment || "").trim()].filter(Boolean).join(" ");
  const signatureBlockHeight =
    (LINE_HEIGHT + layout.labelGap) * wrap(`Чечими: ${decisionText}`).length +
    layout.paragraphGap +
    STAMP_HEIGHT +
    Math.round(SMALL_SIZE * 1.3) * wrap(signatureDetails, contentWidth, font, SMALL_SIZE).length +
    layout.stampGap;
  // The signature block may come down to just above the footer line.
  bottomMargin = SIGNATURE_BOTTOM_MARGIN;
  const pagesBefore = pdfDoc.getPageCount();
  await ensureSpace(signatureBlockHeight);
  const stampOnNewPage = pdfDoc.getPageCount() > pagesBefore;

  // An official PDF is issued only when the director approves, so the decision is always "approved".
  await drawDecision(request.directorComment);
  await drawStamp(director.fullName, buildVerificationUrl(signatureCode), signatureDetails);
  drawFooters(signatureCode);

  return { pdfDoc, signatureCode, stampOnNewPage };
}

/** `director` signs the PDF; `addressee` is the college director the letter is written to. */
async function generateOfficialRequestPdf(options) {
  let result = await buildOfficialRequestPdf(options, REGULAR_LAYOUT);
  if (result.stampOnNewPage) {
    // A signature alone on the last page looks detached, so the letter is laid out tighter.
    result = await buildOfficialRequestPdf(options, COMPACT_LAYOUT);
  }
  const { pdfDoc, signatureCode } = result;
  const { request } = options;

  const fileName = buildSafePdfName(request.documentTitle);
  const outputPath = path.join(UPLOAD_DIR, fileName);
  fs.writeFileSync(outputPath, await pdfDoc.save());

  return {
    signatureCode,
    document: {
      fileName,
      originalTitle: `${request.documentTitle}.pdf`,
      filePath: `/uploads/${fileName}`,
      mimeType: "application/pdf",
      generatedAt: new Date().toISOString(),
      isOfficial: true,
      documentNumber: request.documentNumber,
    },
  };
}

module.exports = {
  generateOfficialRequestPdf,
};
