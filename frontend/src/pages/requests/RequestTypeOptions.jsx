import { translateRequestType } from "../../utils/localization";

export function RequestTypeOptions({ types, groups, language }) {
  const groupedTypes = new Set(groups.flatMap((group) => group.types));
  const renderOption = (type) => (
    <option key={type} value={type}>
      {translateRequestType(type, language)}
    </option>
  );

  return (
    <>
      {types.filter((type) => !groupedTypes.has(type)).map(renderOption)}
      {groups.map((group) => (
        <optgroup key={group.title} label={translateRequestType(group.title, language)}>
          {group.types.map(renderOption)}
        </optgroup>
      ))}
    </>
  );
}
