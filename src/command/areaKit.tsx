/** The command centre's controls for the shared place picker. */
import type { AreaKit } from '../geo/AreaFields';
import { T } from './theme';
import { Field, Select } from './ui';

export const areaKit: AreaKit = {
  Field: ({ label, hint, children }) => <Field label={label} hint={hint}>{children}</Field>,
  Pick: ({ value, onChange, options, placeholder, disabled }) => (
    <Select value={value} onChange={onChange} disabled={disabled}>
      {!options.some(o => o.value === '') ? <option value="">{placeholder}</option> : null}
      {options.map(o => <option key={o.value || 'any'} value={o.value}>{o.label}{o.detail ? ` · ${o.detail}` : ''}</option>)}
    </Select>
  ),
  Note: ({ children }) => <div style={{ fontSize: 11.5, color: T.muted, lineHeight: 1.5, marginBottom: 10 }}>{children}</div>,
};
