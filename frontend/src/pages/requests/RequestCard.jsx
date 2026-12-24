import { Trash2 } from "lucide-react";
import { DeadlineBadge } from "../../components/ui/DeadlineBadge";
import { useLanguage } from "../../context/LanguageContext";
import { getLocale, translateRequestType, translateRole } from "../../utils/localization";
import { RequestTypeSummary, getTypeFields } from "./RequestTypeFields";
import { DRAFT_STATUS, STATUS_RETURNED, formatShortDate, readableStatus, readableText, statusToneClass } from "./requestUtils";

/** One request of the list; the edit form is passed as children while it is open. */
export function RequestCard({ item, user, highlighted, labels, typeFields, directorRoutes, actions, children }) {
  const { language, t } = useLanguage();
  const canReview = ["DIRECTOR", "ADMIN"].includes(user.roleCode);
  const canCompleteRequests = ["ACADEMIC_OFFICE", "HR", "ACCOUNTANT"].includes(user.roleCode);

  function getRouteTarget(step) {
    return (
      translateRole(step.targetRoleCode || step.targetRoleTitle, language) ||
      step.targetRoleTitle ||
      labels.noTarget
    );
  }

  const statusClass = statusToneClass(item.status);
  const currentRecipient =
    item.currentRecipientRole || item.currentRecipientTitle
      ? translateRole(item.currentRecipientRole || item.currentRecipientTitle, language) ||
        item.currentRecipientTitle
      : t("requests.completedRecipient");
  const readableTitle = readableText(
    item.documentTitle || translateRequestType(item.type, language),
    labels.defaultTitle
  );
  const readableAuthor = readableText(item.authorName, labels.employee);
  const readableReason = readableText(
    item.reason,
    labels.defaultReason
  );
  const requestFiles = [
    item.attachment
      ? {
          label: item.attachment.fileName,
          path: item.attachment.filePath,
        }
      : null,
    item.officialDocument
      ? {
          label: item.officialDocument.originalTitle || item.officialDocument.fileName,
          path: item.officialDocument.filePath,
        }
      : null,
  ].filter(Boolean);
  const showDirectorRoutes = canReview && item.currentRecipientRole === "DIRECTOR" && item.isOfficial;

  return (
    <article
      className={`request-row request-row--document request-detail-card ${
        highlighted ? "row-highlight" : ""
      } ${item.deadlineState === "overdue" ? "is-overdue" : ""}`}
    >
      <div className="request-detail-card__top">
        <div>
          <span className="request-detail-card__crumb">{labels.detailsCrumb}</span>
          <h3>{readableTitle}</h3>
        </div>
        <span className="request-detail-card__tags">
          <DeadlineBadge dueDate={item.dueDate} state={item.deadlineState} />
          <span className={`tag ${statusClass}`}>{readableStatus(item.status, language)}</span>
        </span>
      </div>

      <div className="request-detail-card__body">
        <section className="request-detail-card__summary">
          <dl>
            <div>
              <dt>{labels.author}</dt>
              <dd>{readableAuthor}</dd>
            </div>
            <div>
              <dt>{labels.role}</dt>
              <dd>{translateRole(item.authorRoleCode || "TEACHER", language) || labels.teacher}</dd>
            </div>
            <div>
              <dt>{labels.date}</dt>
              <dd>{formatShortDate(item.createdAt || item.startDate, language)}</dd>
            </div>
            <div>
              <dt>{labels.recipientTo}</dt>
              <dd>{currentRecipient}</dd>
            </div>
          </dl>

          {item.directorComment ? (
            <p className="request-detail-card__note">
              {t("requests.directorComment")}: {readableText(item.directorComment, "")}
            </p>
          ) : null}
          {item.completedComment ? (
            <p className="request-detail-card__note">
              {t("requests.completedComment")}: {readableText(item.completedComment, "")}
            </p>
          ) : null}
          {item.isOfficial ? <p className="request-official-label">{t("requests.officialBadge")}</p> : null}
        </section>

        <aside className="request-history request-detail-card__route">
          <strong>{labels.routeTitle}</strong>
          {(item.routeHistory?.length ? item.routeHistory : []).slice(-3).map((step) => (
            <div className="request-history__item" key={step.id}>
              <span>{readableStatus(step.status, language)}</span>
              <small>{new Date(step.createdAt).toLocaleString(getLocale(language))}</small>
              <em>
                {readableText(step.actorName, labels.employee)} → {getRouteTarget(step)}
              </em>
            </div>
          ))}
          {!item.routeHistory?.length ? (
            <div className="request-history__item">
              <span>{readableStatus(item.status, language)}</span>
              <small>{labels.noTarget}</small>
            </div>
          ) : null}
        </aside>
      </div>

      <p className="request-detail-card__reason">{readableReason}</p>

      <RequestTypeSummary item={item} fields={getTypeFields(typeFields, item.type)} t={t} />

      {item.directorSignature ? (
        <div className="request-signature-details">
          <p>
            {t("requests.signedBy")}: {readableText(item.directorSignature.signedBy, "Директор")} ·{" "}
            {new Date(item.directorSignature.signedAt).toLocaleString(getLocale(language))}
          </p>
          {item.directorSignature.signatureCode ? (
            <code>
              {labels.signatureCode}: {item.directorSignature.signatureCode}
            </code>
          ) : null}
        </div>
      ) : null}

      {children}

      <div className="request-detail-card__footer">
        <div className="request-detail-card__files">
          <strong>{labels.attachedFiles}</strong>
          <div>
            {requestFiles.length ? (
              requestFiles.map((file) => (
                <button className="request-doc-link" type="button" key={file.path} onClick={() => actions.openFile(file.path)}>
                  {file.label}
                </button>
              ))
            ) : (
              <span>{labels.noFile}</span>
            )}
          </div>
        </div>

        <div className={`request-row__actions ${showDirectorRoutes ? "request-row__actions--routes" : ""}`}>
          {canReview && item.currentRecipientRole === "DIRECTOR" && !item.isOfficial ? (
            <>
              <button
                className="danger-button request-action request-action--reject"
                title={t("requests.reject")}
                aria-label={t("requests.reject")}
                onClick={() => actions.reject(item)}
              >
                {t("requests.reject")}
              </button>
              <button
                className="ghost-button request-action request-action--approve request-action--success"
                title={t("requests.approve")}
                aria-label={t("requests.approve")}
                onClick={() => actions.approve(item)}
              >
                {t("requests.approve")}
              </button>
              <button
                className="ghost-button request-action request-action--return"
                title={t("requests.returnForRevision")}
                aria-label={t("requests.returnForRevision")}
                onClick={() => actions.returnForRevision(item)}
              >
                {t("requests.returnForRevision")}
              </button>
            </>
          ) : null}

          {user.roleCode === "TEACHER" && [DRAFT_STATUS, STATUS_RETURNED].includes(item.status) ? (
            <>
              <button
                className="ghost-button request-action request-action--edit"
                title={labels.editRequest}
                aria-label={labels.editRequest}
                onClick={() => actions.edit(item)}
              >
                {labels.editRequest}
              </button>
              <button
                className="primary-button request-action request-action--submit"
                title={t("requests.sendToDirector")}
                aria-label={t("requests.sendToDirector")}
                onClick={() => actions.submit(item)}
              >
                {t("requests.sendToDirector")}
              </button>
            </>
          ) : null}

          {canCompleteRequests && item.currentRecipientRole === user.roleCode && item.isOfficial ? (
            <button
              className="primary-button request-action request-action--complete"
              title={t("requests.markCompleted")}
              aria-label={t("requests.markCompleted")}
              onClick={() => actions.complete(item)}
            >
              {t("requests.markCompleted")}
            </button>
          ) : null}

          {canReview ? (
            <button
              className="ghost-button request-action request-action--delete"
              type="button"
              onClick={() => actions.remove(item)}
            >
              <Trash2 size={16} aria-hidden="true" />
              {labels.delete}
            </button>
          ) : null}

          {showDirectorRoutes ? (
            <div className="route-actions">
              {directorRoutes.map((route) => (
                <button
                  className="ghost-button request-action request-action--route route-action-card"
                  title={route.label}
                  aria-label={route.label}
                  key={route.status}
                  onClick={() => actions.route(item, route)}
                >
                  <span className="route-action-title">{route.shortLabel}</span>
                </button>
              ))}
            </div>
          ) : null}
        </div>
      </div>
    </article>
  );
}
