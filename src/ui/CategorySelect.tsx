import { CONDITION_CATEGORIES } from '../core/rules';
import { familyRecordCopy as copy } from '../content/family-record';
import type { CategoryChoice } from './condition-form';
import { inputClass, labelClass } from './ui-classes';

interface CategorySelectProps {
  id: string;
  value: CategoryChoice;
  onChange: (value: CategoryChoice) => void;
  label?: string;
}

/** The 18 condition categories in plain words, plus "Not sure" (no category). */
export function CategorySelect({ id, value, onChange, label = copy.conditions.category }: CategorySelectProps) {
  return (
    <div>
      <label htmlFor={id} className={labelClass}>
        {label}
      </label>
      <select id={id} className={inputClass} value={value} onChange={(event) => onChange(event.target.value as CategoryChoice)}>
        <option value="">{copy.conditions.notSure}</option>
        {CONDITION_CATEGORIES.map((category) => (
          <option key={category} value={category}>
            {copy.conditions.categories[category]}
          </option>
        ))}
      </select>
    </div>
  );
}
