const { getRoleTitle } = require("./catalogs");
const { assignmentDeadlineState, collegeDate } = require("./deadlines");

/** Roles that may open every employee's archive; everyone else sees only their own. */
const ARCHIVE_VIEWER_ROLES = ["ADMIN", "DIRECTOR", "HR"];
const DRAFT_STATUS = "Долбоор";

function canViewAllArchives(user) {
  return ARCHIVE_VIEWER_ROLES.includes(user?.roleCode);
}

/** "2026–2027" for any date from 1 September 2026 to 31 August 2027, in college time. */
function academicYear(isoDate) {
  const [year, month] = collegeDate(new Date(isoDate)).split("-").map(Number);
  const start = month >= 9 ? year : year - 1;
  return `${start}–${start + 1}`;
}

function file(label, filePath) {
  return filePath ? { label: label || filePath.split("/").pop(), filePath } : null;
}

function documentFiles(document) {
  const officialPdf = typeof document.officialPdf === "string" ? { filePath: document.officialPdf } : document.officialPdf;
  return [
    file(document.fileName || document.title, document.filePath),
    file(document.officialDocument?.originalTitle, document.officialDocument?.filePath),
    file(officialPdf?.originalTitle || officialPdf?.fileName, officialPdf?.filePath),
  ].filter(Boolean);
}

function item(fields) {
  return { ...fields, academicYear: academicYear(fields.date) };
}

const newestFirst = (a, b) => String(b.date).localeCompare(String(a.date));

/**
 * One employee's digital archive:
 *  - sent: requests they sent (drafts are not sent yet) and documents they uploaded;
 *  - received: document tasks sent to them and the official PDFs of their signed requests.
 * Each item knows its academic year, so the page can file it into year folders.
 */
function buildArchive(db, userId) {
  const user = db.users.find((item) => item.id === userId);
  if (!user) {
    return null;
  }
  const nameOf = (id) => db.users.find((item) => item.id === id)?.fullName || "";
  const requests = (db.requests || []).filter((request) => request.userId === userId);

  const sent = [
    ...requests
      .filter((request) => request.status !== DRAFT_STATUS && request.createdAt)
      .map((request) =>
        item({
          kind: "request",
          id: request.id,
          title: request.documentTitle || request.type,
          type: request.type,
          status: request.status,
          number: request.documentNumber || "",
          date: request.createdAt,
          files: [file(request.attachment?.fileName, request.attachment?.filePath)].filter(Boolean),
          link: `/requests?request=${encodeURIComponent(request.id)}`,
        })
      ),
    ...(db.documents || [])
      .filter((document) => document.uploadedBy === userId && document.createdAt)
      .map((document) =>
        item({
          kind: "document",
          id: document.id,
          title: document.title,
          type: document.category || "",
          status: document.status || "",
          number: document.documentNumber || "",
          date: document.createdAt,
          files: documentFiles(document),
          link: `/documents?document=${encodeURIComponent(document.id)}`,
        })
      ),
  ].sort(newestFirst);

  const received = [
    ...(db.documents || []).flatMap((document) =>
      (document.assignments || [])
        .filter((assignment) => assignment.recipientId === userId && assignment.createdAt)
        .map((assignment) =>
          item({
            kind: "assignment",
            id: assignment.id,
            title: document.title,
            type: assignment.assignmentType,
            status: assignment.status,
            number: document.documentNumber || "",
            date: assignment.createdAt,
            from: nameOf(assignment.senderId),
            dueDate: assignment.dueDate || "",
            deadlineState: assignmentDeadlineState(assignment),
            files: documentFiles(document),
            link: `/documents?document=${encodeURIComponent(document.id)}`,
          })
        )
    ),
    ...requests
      .filter((request) => request.officialDocument?.filePath)
      .map((request) =>
        item({
          kind: "official",
          id: request.id,
          title: request.documentTitle || request.type,
          type: request.type,
          status: request.status,
          number: request.officialDocument.documentNumber || request.documentNumber || "",
          date: request.directorSignature?.signedAt || request.updatedAt || request.createdAt,
          files: [file(request.officialDocument.originalTitle, request.officialDocument.filePath)],
          link: `/requests?request=${encodeURIComponent(request.id)}`,
        })
      ),
  ].sort(newestFirst);

  return {
    user: { id: user.id, fullName: user.fullName, roleCode: user.roleCode, roleTitle: getRoleTitle(user.roleCode) },
    sent,
    received,
  };
}

/** Active employees with the size of their archive, for the leadership's people folders. */
function listArchivePeople(db) {
  return db.users
    .filter((user) => user.status === "active")
    .map((user) => {
      const archive = buildArchive(db, user.id);
      return {
        id: user.id,
        fullName: user.fullName,
        roleCode: user.roleCode,
        roleTitle: getRoleTitle(user.roleCode),
        sent: archive.sent.length,
        received: archive.received.length,
      };
    })
    .sort((a, b) => a.fullName.localeCompare(b.fullName, "ky"));
}

module.exports = { ARCHIVE_VIEWER_ROLES, academicYear, buildArchive, canViewAllArchives, listArchivePeople };
