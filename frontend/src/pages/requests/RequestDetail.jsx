import { ArrowLeft, Check, RotateCcw, Trash2, X } from "lucide-react";
import { DeadlineBadge } from "../../components/ui/DeadlineBadge";
import { useLanguage } from "../../context/LanguageContext";
import { getLocale, translateRequestType, translateRole } from "../../utils/localization";
import { RequestSteps } from "./RequestSteps";
import { RequestTypeSummary, getTypeFields } from "./RequestTypeFields";
import {
  DRAFT_STATUS,
  STATUS_RETURNED,
  formatShortDate,
  initials,
  readableStatus,
  readableText,
  statusToneClass,
} from "./requestUtils";

/** The chosen request in full; the edit form is passed as children while it is open. */
export function RequestDetail({ item, user, labels, typeFields, directorRoutes, actions, onBack, children }) {
  const { language, t } = useLanguage();
  const canReview = ["DIRECTOR", "ADMIN"].includes(user.roleCode);
  const isWithDirector = canReview && item.currentRecipientRole === "DIRECTOR";
  const canRoute = isWithDirector && item.isOfficial;
  const canDecide = isWithDirector && !item.isOfficial;
  const isReturned = item.status === STATUS_RETURNED;
  const canEdit = user.roleCode === "TEACHER" && [DRAFT_STATUS, STATUS_RETURNED].includes(item.status);
  const canComplete =
    ["ACADEMIC_OFFICE", "HR", "ACCOUNTANT"].includes(user.roleCode) &&
    item.currentRecipientRole === user.roleCode &&
    item.isOfficial;

  const type = translateRequestType(item.type, language);
  const author = readableText(item.authorName, labels.employee);
  const directorComment = readableText(item.directorComment, "");
  const completedComment = readableText(item.completedComment, "");
  const files = [
    item.attachment ? { label: item.attachment.fileName, path: item.attachment.filePath } : null,
    item.officialDocument
      ? { label: item.officialDocument.originalTitle || item.officialDocument.fileName, path: item.officialDocument.filePath }
      : null,
  ].filter(Boolean);

  function routeTarget(step) {
    return translateRole(step.targetRoleCode || step.targetRoleTitle, language) || step.targetRoleTitle || labels.noTarget;
  }

  return (
    <article className="panel request-detail" aria-label={labels.detailsLabel}>
      <button className="ghost-button request-detail__back" type="button" onClick={onBack}>
        <ArrowLeft size={18} aria-hidden="true" />
        {labels.backToList}
      </button>

      <header className="request-detail__top">
        <div>
          <span className="request-detail__type">{type}</span>
          <h3>{readableText(item.documentTitle || type, labels.defaultTitle)}</h3>
        </div>
        {canReview ? (
          <button
            className="ghost-button request-detail__delete"
            type="button"
            title={labels.delete}
            aria-label={labels.delete}
            onClick={() => actions.remove(item)}
          >
            <Trash2 size={18} aria-hidden="true" />
          </button>
        ) : null}
      </header>

      <div className="request-detail__author">
        <span className="request-avatar" aria-hidden="true">
          {initials(author)}
        </span>
        <div>
          <strong>{author}</strong>
          <span>
            {translateRole(item.authorRoleCode || "TEACHER", language) || labels.teacher} ·{" "}
            {formatShortDate(item.createdAt || item.startDate)}
          </span>
        </div>
        <span className="request-detail__tags">
          <DeadlineBadge dueDate={item.dueDate} state={item.deadlineState} />
          <span className={`tag ${statusToneClass(item.status)}`}>{readableStatus(item.status, language)}</span>
        </span>
      </div>

      {directorComment ? (
        <p className={`request-note ${isReturned ? "request-note--returned" : ""}`}>
          <strong>{t("requests.directorComment")}:</strong> {directorComment}
        </p>
      ) : null}

      <RequestSteps item={item} labels={labels} />

      {children || (
        <>
          <p className="request-detail__reason">{readableText(item.reason, labels.noReason)}</p>
          {readableText(item.comment, "") ? (
            <p className="request-note request-note--plain">
              <strong>{t("requests.comment")}:</strong> {item.comment}
            </p>
          ) : null}
          <RequestTypeSummary item={item} fields={getTypeFields(typeFields, item.type)} t={t} />
        </>
      )}

      {completedComment ? (
        <p className="request-note request-note--plain">
          <strong>{t("requests.completedComment")}:</strong> {completedComment}
        </p>
      ) : null}

      {files.length ? (
        <div className="request-detail__files">
          <strong>{labels.attachedFiles}</strong>
          <div>
            {files.map((file) => (
              <button className="request-doc-link" type="button" key={file.path} onClick={() => actions.openFile(file.path)}>
                {file.label}
              </button>
            ))}
          </div>
        </div>
      ) : null}

      {item.directorSignature ? (
        <div className="request-signature-details">
          <p>
            {t("requests.signedBy")}: {readableText(item.directorSignature.signedBy, "Директор")} ·{" "}
            {new Date(item.directorSignature.signedAt).toLocaleString(getLocale())}
          </p>
          {item.directorSignature.signatureCode ? (
            <code>
              {labels.signatureCode}: {item.directorSignature.signatureCode}
            </code>
          ) : null}
        </div>
      ) : null}

      {item.routeHistory?.length ? (
        <details className="request-history">
          <summary>
            {labels.history} ({item.routeHistory.length})
          </summary>
          {item.routeHistory.map((step) => (
            <div className="request-history__item" key={step.id}>
              <span>{readableStatus(step.status, language)}</span>
              <small>{new Date(step.createdAt).toLocaleString(getLocale())}</small>
              <em>
                {readableText(step.actorName, labels.employee)} → {routeTarget(step)}
              </em>
            </div>
          ))}
        </details>
      ) : null}

      {!children && canDecide ? (
        <footer className="request-detail__actions">
          <button className="primary-button request-action--approve" type="button" onClick={() => actions.approve(item)}>
            <Check size={18} aria-hidden="true" />
            {t("requests.approve")}
          </button>
          <button className="ghost-button" type="button" onClick={() => actions.returnForRevision(item)}>
            <RotateCcw size={16} aria-hidden="true" />
            {labels.returnShort}
          </button>
          <button className="ghost-button request-action--reject" type="button" onClick={() => actions.reject(item)}>
            <X size={16} aria-hidden="true" />
            {t("requests.reject")}
          </button>
        </footer>
      ) : null}

      {!children && canRoute ? (
        <footer className="request-detail__actions request-detail__actions--routes">
          <strong>{labels.routeQuestion}</strong>
          {directorRoutes.map((route) => (
            <button
              className="ghost-button"
              type="button"
              title={route.label}
              key={route.status}
              onClick={() => actions.route(item, route)}
            >
              {route.shortLabel}
            </button>
          ))}
        </footer>
      ) : null}

      {!children && canEdit ? (
        <footer className="request-detail__actions">
          {isReturned ? (
            <button className="primary-button" type="button" onClick={() => actions.edit(item)}>
              {labels.fixAndSend}
            </button>
          ) : (
            <button className="ghost-button" type="button" onClick={() => actions.edit(item)}>
              {labels.editRequest}
            </button>
          )}
          <button className={isReturned ? "ghost-button" : "primary-button"} type="button" onClick={() => actions.submit(item)}>
            {isReturned ? labels.sendUnchanged : t("requests.sendToDirector")}
          </button>
        </footer>
      ) : null}

      {!children && canComplete ? (
        <footer className="request-detail__actions">
          <button className="primary-button" type="button" onClick={() => actions.complete(item)}>
            <Check size={18} aria-hidden="true" />
            {t("requests.markCompleted")}
          </button>
        </footer>
      ) : null}
    </article>
  );
}
