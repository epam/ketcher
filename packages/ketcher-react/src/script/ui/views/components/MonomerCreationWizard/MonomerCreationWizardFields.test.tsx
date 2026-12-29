import { fireEvent, render, screen } from '@testing-library/react';
import { AttachmentPointName, KetMonomerClass } from 'ketcher-core';
import { createAttachmentPoints } from './attachmentPointsTestUtils';
import MonomerCreationWizardFields from './MonomerCreationWizardFields';

vi.mock('ketcher-core', async () => ({
  ...(await vi.importActual('ketcher-core')),
  ketcherProvider: {
    getKetcher: () => ({
      editor: { setMonomerCreationSelectedType: vi.fn() },
    }),
  },
}));
vi.mock('../../../../../hooks', () => ({
  useAppContext: () => ({ ketcherId: 'test' }),
}));
vi.mock('react-redux', async () => ({
  ...(await vi.importActual('react-redux')),
  useSelector: () => ({ assignedAttachmentPoints: new Map() }),
}));
vi.mock('./components/AttachmentPoint/AttachmentPoint', () => ({
  __esModule: true,
  default: ({ id, name }: { id: number; name: string }) => (
    <div data-testid="attachment-point-row" data-id={id}>
      {name}
    </div>
  ),
}));
vi.mock('./components/NaturalAnaloguePicker/NaturalAnaloguePicker', () => ({
  __esModule: true,
  default: () => null,
  isNaturalAnalogueRequired: () => true,
}));
vi.mock(
  './components/ModificationTypeDropdown/ModificationTypeDropdown',
  () => ({
    __esModule: true,
    default: ({ value, onChange, testId }) => (
      <input
        data-testid={testId}
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
    ),
  }),
);

describe('library modification types', () => {
  it('loads and edits the original modification types without adding a copy', () => {
    const onChange = vi.fn();
    render(
      <MonomerCreationWizardFields
        wizardState={{
          values: {
            type: KetMonomerClass.AminoAcid,
            symbol: 'A',
            name: 'Alanine',
            naturalAnalogue: 'A',
            aliasHELM: '',
            aliasBILN: '',
          },
          notifications: new Map(),
          errors: {},
        }}
        assignedAttachmentPoints={new Map()}
        initialModificationTypes={['Natural amino acid']}
        onChangeModificationTypes={onChange}
        onFieldChange={vi.fn()}
      />,
    );

    expect(screen.getByTestId('modification-type-dropdown-0')).toHaveValue(
      'Natural amino acid',
    );
    fireEvent.change(screen.getByTestId('modification-type-dropdown-0'), {
      target: { value: 'Modified' },
    });
    expect(onChange).toHaveBeenLastCalledWith(['Modified']);
    fireEvent.click(screen.getByTestId('add-modification-type-button'));
    expect(onChange).toHaveBeenLastCalledWith(['Modified', '']);
    fireEvent.change(screen.getByTestId('modification-type-dropdown-1'), {
      target: { value: 'Additional' },
    });
    expect(onChange).toHaveBeenLastCalledWith(['Modified', 'Additional']);
  });
});

describe('attachment points panel (#8243)', () => {
  it('shows two attachment points that share a name, each in its own row', () => {
    render(
      <MonomerCreationWizardFields
        wizardState={{
          values: {
            type: KetMonomerClass.AminoAcid,
            symbol: 'A',
            name: 'Alanine',
            naturalAnalogue: 'A',
            aliasHELM: '',
            aliasBILN: '',
          },
          notifications: new Map(),
          errors: {},
        }}
        assignedAttachmentPoints={createAttachmentPoints([
          [AttachmentPointName.R1, [1, 11]],
          [AttachmentPointName.R1, [2, 12]],
        ])}
        onFieldChange={vi.fn()}
      />,
    );

    const rows = screen.getAllByTestId('attachment-point-row');
    expect(rows.map((row) => row.textContent)).toEqual(['R1', 'R1']);
    expect(rows.map((row) => row.dataset.id)).toEqual(['0', '1']);
  });
});
