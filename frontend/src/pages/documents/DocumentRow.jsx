import { DeadlineBadge } from "../../components/ui/DeadlineBadge";
import { useLanguage } from "../../context/LanguageContext";
import { translateDocumentCategory } from "../../utils/localization";
import { DocumentActionIcon } from "./DocumentIcons";
import { OfficialPdfButtons } from "./OfficialPdfButtons";
import { formatDate, getAssignmentStatusLabel, getAssignmentStatusTone, hasOfficialPdf } from "./documentUtils";

/** Sends the document to an employee as a task; only the leadership sees it. */
function AssignmentForm({ item, form, users, labels, onChange, onSubmit }) {
  const { t } = useLanguage();

  return (
    <details className="documents-table__details">
      <summary>{labels.setup}</summary>
      <div className="document-assignment">
        {item.documentNumber ? <span className="tag tag--blue">{item.documentNumber}</span> : null}
        <strong>{labels.assignTitle}</strong>
        <div className="document-assignment__grid">
          <label>
            {labels.recipient}
            <select
              value={form.recipientId}
              onChange={(event) => onChange("recipientId", event.target.value)}
            >
              <option value="">{labels.chooseRecipient}</option>
              {users.map((directoryUser) => (
                <option key={directoryUser.id} value={directoryUser.id}>
                  {directoryUser.fullName}
                </option>
              ))}
            </select>
          </label>
          <label>
            {labels.assignmentType}
            <select
              value={form.assignmentType}
              onChange={(event) => onChange("assignmentType", event.target.value)}
            >
              <option value="execution">{labels.execution}</option>
              <option value="review">{labels.review}</option>
            </select>
          </label>
          <label>
            {t("deadline.field")}
            <input
              type="date"
              min={new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Bishkek" })}
              value={form.dueDate || ""}
              onChange={(event) => onChange("dueDate", event.target.value)}
            />
          </label>
          <label className="document-assignment__comment">
            {labels.comment}
            <input
              value={form.comment}
              placeholder={labels.commentPlaceholder}
              onChange={(event) => onChange("comment", event.target.value)}
            />
          </label>
          <button className="primary-button" type="button" onClick={onSubmit}>
            {labels.sendAssignment}
          </button>
        </div>
      </div>
    </details>
  );
}

function AssignmentHistory({ assignments, labels }) {
  return (
    <details className="documents-table__details">
      <summary>{labels.assignmentHistory}</summary>
      <div className="assignment-history">
        {assignments.map((assignment) => (
          <div className="assignment-history__item" key={assignment.id}>
            <span className="tag tag--blue">
              {assignment.assignmentType === "execution" ? labels.execution : labels.review}
            </span>
            <span className={`tag ${getAssignmentStatusTone(assignment.status)}`}>
              {getAssignmentStatusLabel(assignment.status, labels)}
            </span>
            <DeadlineBadge dueDate={assignment.dueDate} state={assignment.deadlineState} />
            <p>
              {labels.assignedBy}: {assignment.senderName} · {labels.assignedTo}: {assignment.recipientName}
            </p>
            {assignment.comment ? <p>{assignment.comment}</p> : null}
          </div>
        ))}
      </div>
    </details>
  );
}

/** One document of the list with its official PDF and tasks; a compact one is the first line alone. */
export function DocumentRow({
  item,
  index,
  highlighted,
  compact = false,
  labels,
  pdf,
  users,
  canManage,
  canDelete,
  assignmentForm,
  onAssignmentChange,
  onAssign,
  onOpen,
  onOpenFile,
  onDelete,
}) {
  const { language, t } = useLanguage();
  const hasOfficialMark = item.generatedOnLetterhead || item.isOfficial || item.sourceRequestId;
  const officialPdfExists = hasOfficialPdf(item);
  const showPdfPanel = hasOfficialMark || officialPdfExists || pdf.canGenerate(item);

  return (
    <div
      className={`documents-table__item ${highlighted ? "row-highlight" : ""} ${
        item.overdue ? "is-overdue" : ""
      }`}
    >
      <div
        className="documents-table__row documents-table__row--clickable"
        role="button"
        tabIndex={0}
        onClick={onOpen}
        onKeyDown={(event) => {
          if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            onOpen();
          }
        }}
      >
        <span>{item.documentNumber || index + 1}</span>
        <strong>{item.title}</strong>
        <span>{translateDocumentCategory(item.category, language)}</span>
        <span className="document-official-tags">
          {hasOfficialMark ? <b>{labels.officialDocument}</b> : labels.noMark}
          {officialPdfExists ? <span className="tag tag--green">{labels.pdfReady}</span> : null}
          {item.overdue ? <span className="tag tag--red">{t("deadline.overdue")}</span> : null}
        </span>
        <span>{formatDate(item.createdAt)}</span>
        <span className="documents-table__actions">
          <button
            className="icon-button documents-action-button documents-action-button--view"
            type="button"
            title={labels.viewDocument}
            aria-label={labels.viewDocument}
            onClick={(event) => {
              event.stopPropagation();
              onOpen();
            }}
          >
            <DocumentActionIcon type="view" />
          </button>
          {item.filePath ? (
            <button
              className="icon-button documents-action-button documents-action-button--file"
              type="button"
              title={labels.openFile}
              aria-label={labels.openFile}
              onClick={(event) => {
                event.stopPropagation();
                onOpenFile(item.filePath);
              }}
            >
              <DocumentActionIcon type="file" />
            </button>
          ) : (
            <span className="tag">{labels.noFile}</span>
          )}
          {canDelete ? (
            <button
              className="icon-button documents-action-button documents-action-button--delete"
              type="button"
              title={labels.deleteDocument}
              aria-label={labels.deleteDocument}
              onClick={(event) => {
                event.stopPropagation();
                onDelete();
              }}
            >
              <DocumentActionIcon type="delete" />
            </button>
          ) : null}
        </span>
      </div>

      {showPdfPanel && !compact ? (
        <div className="document-pdf-panel">
          <div className="document-pdf-panel__meta">
            {item.documentNumber ? <span className="tag tag--blue">{item.documentNumber}</span> : null}
            {hasOfficialMark ? <span className="tag tag--purple">{labels.officialDocument}</span> : null}
            {officialPdfExists ? (
              <span className="tag tag--green">{labels.pdfReady}</span>
            ) : (
              <span className="tag tag--gray">{labels.pdfMissing}</span>
            )}
          </div>
          <div className="document-pdf-panel__actions">
            <OfficialPdfButtons document={item} pdf={pdf} labels={labels} />
          </div>
        </div>
      ) : null}

      {canManage && !compact ? (
        <AssignmentForm
          item={item}
          form={assignmentForm}
          users={users}
          labels={labels}
          onChange={onAssignmentChange}
          onSubmit={onAssign}
        />
      ) : null}

      {item.assignments?.length && !compact ? <AssignmentHistory assignments={item.assignments} labels={labels} /> : null}
    </div>
  );
}
