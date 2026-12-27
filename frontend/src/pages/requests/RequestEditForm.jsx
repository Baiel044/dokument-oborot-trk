import { useLanguage } from "../../context/LanguageContext";
import { translateRequestType } from "../../utils/localization";
import { RequestTypeFields, getTypeFields } from "./RequestTypeFields";
import { RequestTypeOptions } from "./RequestTypeOptions";
import { DOCUMENT_ACCEPT } from "./requestUtils";

export function RequestEditForm({ item, form, errors, error, catalogs, labels, onChange, onSubmit, onCancel }) {
  const { language, t } = useLanguage();

  return (
    <form className="request-edit-form" onSubmit={onSubmit}>
      <label>
        {t("requests.type")}
        <select
          className={errors.type ? "input-error" : ""}
          value={form.type}
          onChange={(event) => onChange("type", event.target.value)}
        >
          {!catalogs.types.includes(form.type) && form.type ? (
            <option value={form.type}>{translateRequestType(form.type, language)}</option>
          ) : null}
          <RequestTypeOptions types={catalogs.types} groups={catalogs.groups} language={language} />
        </select>
        {errors.type ? <span className="field-error-text">{errors.type}</span> : null}
      </label>
      <label>
        {t("requests.documentTitle")}
        <input
          className={errors.documentTitle ? "input-error" : ""}
          value={form.documentTitle}
          onChange={(event) => onChange("documentTitle", event.target.value)}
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
        fullWidthClass="request-edit-form__full"
      />
      <label className="request-edit-form__full">
        {t("requests.reason")}
        <textarea
          className={errors.reason ? "input-error" : ""}
          value={form.reason}
          onChange={(event) => onChange("reason", event.target.value)}
        />
        {errors.reason ? <span className="field-error-text">{errors.reason}</span> : null}
      </label>
      <label className="request-edit-form__full">
        {t("requests.comment")}
        <textarea
          value={form.comment}
          onChange={(event) => onChange("comment", event.target.value)}
        />
      </label>
      <label className="request-edit-form__full">
        {labels.replaceAttachment}
        <input
          type="file"
          accept={DOCUMENT_ACCEPT}
          onChange={(event) => onChange("attachment", event.target.files?.[0] || null)}
        />
        {item.attachment?.fileName ? (
          <span>
            {labels.currentAttachment}: {item.attachment.fileName}
          </span>
        ) : null}
      </label>
      {error ? <p className="form-error request-edit-form__full">{error}</p> : null}
      <div className="inline-actions request-edit-form__full">
        <button className="primary-button" type="submit" name="next" value="send">
          {labels.saveAndSend}
        </button>
        <button className="ghost-button" type="submit">
          {labels.saveEdit}
        </button>
        <button
          className="ghost-button"
          type="button"
          onClick={onCancel}
        >
          {labels.cancelEdit}
        </button>
      </div>
    </form>
  );
}
