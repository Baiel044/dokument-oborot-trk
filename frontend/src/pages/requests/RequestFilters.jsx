import { useLanguage } from "../../context/LanguageContext";
import { translateRequestStatus, translateRole } from "../../utils/localization";
import { RequestTypeOptions } from "./RequestTypeOptions";
import { REQUEST_RECIPIENT_FILTERS } from "./requestUtils";

export function RequestFilters({ filters, statuses, catalogs, labels, onChange, onReset }) {
  const { language } = useLanguage();

  return (
    <div className="request-filters">
      <label>
        {labels.status}
        <select value={filters.status} onChange={(event) => onChange("status", event.target.value)}>
          <option value="">{labels.allStatuses}</option>
          {statuses.map((status) => (
            <option key={status} value={status}>
              {translateRequestStatus(status, language)}
            </option>
          ))}
        </select>
      </label>

      <label>
        {labels.type}
        <select value={filters.type} onChange={(event) => onChange("type", event.target.value)}>
          <option value="">{labels.allTypes}</option>
          <RequestTypeOptions types={catalogs.types} groups={catalogs.groups} language={language} />
        </select>
      </label>

      <label>
        {labels.recipient}
        <select
          value={filters.recipientRole}
          onChange={(event) => onChange("recipientRole", event.target.value)}
        >
          <option value="">{labels.allRecipients}</option>
          {REQUEST_RECIPIENT_FILTERS.map((roleCode) => (
            <option key={roleCode} value={roleCode}>
              {translateRole(roleCode, language)}
            </option>
          ))}
        </select>
      </label>

      <label>
        {labels.official}
        <select value={filters.official} onChange={(event) => onChange("official", event.target.value)}>
          <option value="">{labels.allDocuments}</option>
          <option value="true">{labels.officialOnly}</option>
          <option value="false">{labels.notOfficial}</option>
        </select>
      </label>

      <label className="request-filters__search">
        {labels.query}
        <input
          value={filters.query}
          onChange={(event) => onChange("query", event.target.value)}
          placeholder={labels.queryPlaceholder}
        />
      </label>

      <label>
        {labels.dateFrom}
        <input
          type="date"
          value={filters.dateFrom}
          onChange={(event) => onChange("dateFrom", event.target.value)}
        />
      </label>

      <label>
        {labels.dateTo}
        <input
          type="date"
          value={filters.dateTo}
          onChange={(event) => onChange("dateTo", event.target.value)}
        />
      </label>

      <div className="request-filters__actions">
        <button className="ghost-button" type="button" onClick={onReset}>
          {labels.reset}
        </button>
      </div>
    </div>
  );
}
