/** The console's controls for the shared place picker: the searchable dropdown, so a list of 191 chiefdoms is usable. */
import { Field } from '../components/ui';
import { Select } from '../components/Select';
import { useTheme } from '../theme/ThemeProvider';
import type { AreaKit } from './AreaFields';

export const consoleKit: AreaKit = {
  Field: ({ label, hint, children }) => <Field label={label} hint={hint}>{children}</Field>,
  Pick: ({ value, onChange, options, placeholder, disabled }) => (
    <Select
      value={value || null}
      onChange={onChange}
      disabled={disabled}
      placeholder={placeholder}
      options={options.filter(o => o.value !== '').map(o => ({ value: o.value, label: o.label, detail: o.detail }))}
      clearable={options.some(o => o.value === '')}
      clearLabel={options.find(o => o.value === '')?.label ?? 'Any'}
    />
  ),
  Note: function Note({ children }) {
    const { t } = useTheme();
    return <div style={{ fontSize: 12, color: t.textMuted, lineHeight: 1.5, marginBottom: 12 }}>{children}</div>;
  },
};
