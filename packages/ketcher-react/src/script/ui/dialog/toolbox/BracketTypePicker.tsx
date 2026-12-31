import { useTranslation } from 'react-i18next';
import inputClasses from '../../component/form/Input/Input.module.less';
import classes from './BracketTypePicker.module.less';

interface BracketTypePickerProps {
  name?: string;
  value?: unknown;
  options?: Array<{ value: string; label: string }>;
  onChange?: (value: string) => void;
}

function BracketTypePicker({
  name,
  value,
  options = [],
  onChange,
}: Readonly<BracketTypePickerProps>) {
  const { t } = useTranslation(['dialogs']);

  return (
    <fieldset className={classes.picker} data-testid="bracket-type">
      <legend className={classes.title}>
        {t('dialogs:toolbox.structSchema.sgroup.brackets.title')}
      </legend>
      <div className={classes.options}>
        {options.map((option) => (
          <label key={option.value} className={classes.option}>
            <input
              type="radio"
              name={name}
              value={option.value}
              checked={option.value === value}
              onChange={() => onChange?.(option.value)}
              className={inputClasses.input}
              data-testid={`bracket-type-${option.value}`}
            />
            <span className={inputClasses.radioButton} />
            {option.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export default BracketTypePicker;
