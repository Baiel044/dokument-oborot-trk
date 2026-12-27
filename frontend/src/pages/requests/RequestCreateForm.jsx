import { ArrowLeft } from "lucide-react";
import { useLanguage } from "../../context/LanguageContext";
import { translateRequestType } from "../../utils/localization";
import { RequestTypeFields, getTypeFields } from "./RequestTypeFields";
import { RequestTypePicker } from "./RequestTypePicker";
import { DIRECTOR_REVIEW_STATUS, DOCUMENT_ACCEPT, DRAFT_STATUS } from "./requestUtils";

export function RequestCreateForm({ form, errors, error, catalogs, groupFromProfile, labels, onChange, onSubmit, onCancel }) {
  const { language, t } = useLanguage();

  if (!form.type) {
    return (
      <section className="panel" id="request-create-form">
        <div className="panel__header">
          <div>
            <h3>{labels.newTitle}</h3>
            <p>{labels.newHint}</p>
          </div>
          <button className="ghost-button" type="button" onClick={onCancel}>
            {labels.cancelEdit}
          </button>
        </div>
        <RequestTypePicker catalogs={catalogs} labels={labels} onPick={(type) => onChange("type", type)} />
      </section>
    );
  }

  return (
    <form className="panel" id="request-create-form" onSubmit={onSubmit}>
      <div className="panel__header">
        <div>
          <h3>{translateRequestType(form.type, language)}</h3>
          <p>{t("requests.titleTeacher")}</p>
        </div>
        <button className="ghost-button" type="button" onClick={() => onChange("type", "")}>
          <ArrowLeft size={16} aria-hidden="true" />
          {labels.changeType}
        </button>
      </div>

      <div className="grid-form">
        <label className="grid-form__full">
          {t("requests.documentTitle")}
          <input
            className={errors.documentTitle ? "input-error" : ""}
            value={form.documentTitle}
            onChange={(event) => onChange("documentTitle", event.target.value)}
            placeholder={t("requests.documentTitlePlaceholder")}
          />
          {errors.documentTitle ? (
            <span className="field-error-text">{errors.documentTitle}</span>
          ) : null}
        </label>

        <RequestTypeFields
          fields={getTypeFields(catalogs.fields, form.type)}
          values={form}
          errors={errors}
          onChange={onChange}
          t={t}
          fullWidthClass="grid-form__full"
          groupFromProfile={groupFromProfile}
        />

        <label>
          {t("requests.sendMode")}
          <select value={form.status} onChange={(event) => onChange("status", event.target.value)}>
            <option value={DRAFT_STATUS}>{t("requests.draft")}</option>
            <option value={DIRECTOR_REVIEW_STATUS}>{t("requests.directToDirector")}</option>
          </select>
        </label>

        <label className="grid-form__full">
          {t("requests.reason")}
          <textarea
            className={errors.reason ? "input-error" : ""}
            value={form.reason}
            onChange={(event) => onChange("reason", event.target.value)}
            placeholder={t("requests.reasonPlaceholder")}
          />
          {errors.reason ? <span className="field-error-text">{errors.reason}</span> : null}
        </label>

        <label className="grid-form__full">
          {t("requests.comment")}
          <textarea
            value={form.comment}
            onChange={(event) => onChange("comment", event.target.value)}
            placeholder={t("requests.commentPlaceholder")}
          />
        </label>

        <label className="grid-form__full">
          {t("requests.attachment")}
          <input
            type="file"
            accept={DOCUMENT_ACCEPT}
            onChange={(event) => onChange("attachment", event.target.files?.[0] || null)}
          />
        </label>
      </div>

      {error ? <p className="form-error">{error}</p> : null}

      <div className="inline-actions">
        <button className="primary-button" type="submit">
          {t("requests.send")}
        </button>
        <button className="ghost-button" type="button" onClick={onCancel}>
          {labels.cancelEdit}
        </button>
      </div>
    </form>
  );
}
