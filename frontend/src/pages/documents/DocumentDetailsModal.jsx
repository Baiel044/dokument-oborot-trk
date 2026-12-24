import { useLanguage } from "../../context/LanguageContext";
import { translateDocumentCategory, translateRole } from "../../utils/localization";
import { OfficialPdfButtons } from "./OfficialPdfButtons";
import { formatDate } from "./documentUtils";

export function DocumentDetailsModal({ document, labels, pdf, onClose, onOpenFile }) {
  const { language } = useLanguage();

  return (
    <div className="document-modal-backdrop" role="presentation" onClick={onClose}>
      <section
        className="document-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="document-details-title"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="document-modal__header">
          <div>
            <span className="tag tag--blue">{document.documentNumber || labels.noMark}</span>
            <h2 id="document-details-title">{labels.documentDetails}</h2>
          </div>
          <button className="icon-button" type="button" onClick={onClose} aria-label={labels.close}>
            ×
          </button>
        </div>

        <div className="document-modal__summary">
          <div>
            <span>{labels.name}</span>
            <strong>{document.title || document.fileName || labels.noMark}</strong>
          </div>
          <div>
            <span>{labels.author}</span>
            <strong>{document.uploadedByName || labels.noMark}</strong>
          </div>
          <div>
            <span>{labels.status}</span>
            <strong>{labels.statuses[document.status] || document.status || labels.noMark}</strong>
          </div>
          <div>
            <span>{labels.date}</span>
            <strong>{formatDate(document.createdAt, language) || labels.noMark}</strong>
          </div>
          <div>
            <span>{labels.category}</span>
            <strong>{translateDocumentCategory(document.category, language)}</strong>
          </div>
          <div>
            <span>{labels.recipient}</span>
            <strong>{translateRole(document.currentRecipientRole, language) || labels.noMark}</strong>
          </div>
        </div>

        <div className="document-modal__section">
          <h3>{labels.description}</h3>
          <p>{document.description || labels.noMark}</p>
        </div>

        <div className="document-modal__section">
          <h3>{labels.routeHistoryTitle}</h3>
          {document.routeHistory?.length ? (
            <div className="document-modal__history">
              {document.routeHistory.map((step) => (
                <article key={step.id || `${step.status}-${step.createdAt}`}>
                  <strong>{labels.actions[step.action] || labels.statuses[step.status] || step.action || labels.status}</strong>
                  <span>{formatDate(step.createdAt, language)}</span>
                  <p>
                    {step.userName || labels.author}
                    {step.userRole ? ` (${translateRole(step.userRole, language)})` : ""}
                  </p>
                  {step.comment ? <small>{step.comment}</small> : null}
                </article>
              ))}
            </div>
          ) : (
            <p>{labels.noRouteHistory}</p>
          )}
        </div>

        <div className="document-modal__actions">
          {document.filePath ? (
            <button className="ghost-button" type="button" onClick={() => onOpenFile(document.filePath)}>
              {labels.openFile}
            </button>
          ) : null}
          <OfficialPdfButtons document={document} pdf={pdf} labels={labels} />
        </div>
      </section>
    </div>
  );
}
