import { render, screen } from '@testing-library/react';
import { SettingsFieldControl } from './SettingsFieldControl';
import { SETTINGS_FIELD_GROUPS, type SettingFieldName } from './settingsFields';

const ALL_FIELDS = SETTINGS_FIELD_GROUPS.flatMap((group) => group.fields);

function getField(name: SettingFieldName) {
  const field = ALL_FIELDS.find((candidate) => candidate.name === name);
  if (!field) {
    throw new Error(`No settings field descriptor found for "${name}"`);
  }
  return field;
}

const DISABLED_NO_EFFECT_FIELDS: SettingFieldName[] = [
  'miewMode',
  'miewTheme',
  'miewAtomLabel',
  'showAtomIds',
  'showBondIds',
  'showHalfBondIds',
  'showLoopIds',
];

const DISABLED_NOT_YET_FIELDS: SettingFieldName[] = ['imageResolution'];

describe.each([
  ...DISABLED_NO_EFFECT_FIELDS.map((name) => [name, 'no effect'] as const),
  ...DISABLED_NOT_YET_FIELDS.map((name) => [name, 'not yet'] as const),
])('settingsFields: %s is disabled in macro mode (%s)', (name) => {
  it('renders disabled with its explanatory hint', () => {
    const field = getField(name);
    expect(field.disabled).toBe(true);
    expect(field.hintKey).toBeTruthy();

    render(
      <SettingsFieldControl
        field={field}
        value={undefined}
        onChange={() => {}}
      />,
    );

    const control = screen.getByTestId(`setting-${name}`);
    expect(control).toBeDisabled();
  });
});

describe('settingsFields: enabled macro-relevant fields are not disabled', () => {
  it.each([
    'font',
    'fontsz',
    'bondThickness',
    'rotationStep',
    'dearomatize-on-load',
    'valence-mode',
  ] as SettingFieldName[])('%s has no disabled flag', (name) => {
    expect(getField(name).disabled).toBeFalsy();
  });
});
