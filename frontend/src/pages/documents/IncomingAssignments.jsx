import { DeadlineBadge } from "../../components/ui/DeadlineBadge";
import { useLanguage } from "../../context/LanguageContext";
import { OfficialPdfButtons } from "./OfficialPdfButtons";
import { formatDate, getAssignmentStatusLabel, getAssignmentStatusTone } from "./documentUtils";

/** Tasks the director sent to the signed-in employee. */
export function IncomingAssignments({ assignments, labels, pdf, onOpenFile, onUpdateStatus }) {
  const { language } = useLanguage();

  return (
    <section className="panel documents-model__form">
      <div className="panel__header">
        <div>
          <h3>{labels.incomingTitle}</h3>
          <p className="muted-text">{labels.incomingText}</p>
        </div>
        <span className="panel-counter">{assignments.length}</span>
      </div>

      {assignments.length ? (
        assignments.map((assignment) => (
          <article className="incoming-assignment" key={assignment.id}>
            <div>
              <span className="tag tag--blue">
                {assignment.assignmentType === "execution" ? labels.execution : labels.review}
              </span>
              <strong>{assignment.document.title}</strong>
              {assignment.document.documentNumber ? <span className="tag tag--blue">{assignment.document.documentNumber}</span> : null}
              <p>
                {labels.assignedBy}: {assignment.senderName} · {labels.sentAt}: {formatDate(assignment.createdAt, language)}
              </p>
              {assignment.comment ? <p>{assignment.comment}</p> : null}
              <span className={`tag ${getAssignmentStatusTone(assignment.status)}`}>
                {getAssignmentStatusLabel(assignment.status, labels)}
              </span>
              <DeadlineBadge dueDate={assignment.dueDate} state={assignment.deadlineState} />
            </div>
            <div className="inline-actions">
              {assignment.document.filePath ? (
                <button className="primary-button" type="button" onClick={() => onOpenFile(assignment.document.filePath)}>
                  {labels.openFile}
                </button>
              ) : null}
              <OfficialPdfButtons document={assignment.document} pdf={pdf} labels={labels} plain />
              {assignment.assignmentType === "review" && assignment.status !== "read" ? (
                <button className="ghost-button" type="button" onClick={() => onUpdateStatus(assignment.document.id, assignment.id, "read")}>
                  {labels.markRead}
                </button>
              ) : null}
              {assignment.assignmentType === "execution" && assignment.status !== "completed" ? (
                <button
                  className="ghost-button"
                  type="button"
                  onClick={() => onUpdateStatus(assignment.document.id, assignment.id, "completed")}
                >
                  {labels.markCompleted}
                </button>
              ) : null}
            </div>
          </article>
        ))
      ) : (
        <p className="muted-text">{labels.noIncoming}</p>
      )}
    </section>
  );
}
