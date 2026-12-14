import { vi } from 'vitest';
import { renderHook } from '@testing-library/react';
import {
  Action,
  Atom,
  FunctionalGroup,
  KetMonomerClass,
  MonomerMicromolecule,
  Peptide,
  SGroup,
  Struct,
  Vec2,
} from 'ketcher-core';
import useMonomerExpansionHandlers from './useMonomerExpansionHandlers';

vi.mock('src/hooks', () => ({
  useAppContext: () => ({ ketcherId: 'test-ketcher-id' }),
}));

const editor = {
  render: { ctab: {} },
  update: vi.fn(),
  rotateController: { rerender: vi.fn() },
  focusCliparea: vi.fn(),
};

vi.mock('ketcher-core', async () => ({
  ...(await vi.importActual('ketcher-core')),
  ketcherProvider: { getKetcher: () => ({ editor }) },
  setExpandMonomerSGroup: vi.fn(() => new Action()),
}));

const createMonomerGroup = (isExpanded: boolean) => {
  const monomerStruct = new Struct();
  monomerStruct.atoms.add(new Atom({ label: 'C', pp: new Vec2(0, 0) }));
  const monomer = new Peptide({
    label: 'A',
    props: {
      Name: 'Alanine',
      MonomerName: 'A',
      MonomerFullName: 'Alanine',
      MonomerNaturalAnalogCode: 'A',
      MonomerClass: KetMonomerClass.AminoAcid,
    },
    struct: monomerStruct,
    attachmentPoints: [],
  });
  const sgroup = new MonomerMicromolecule(SGroup.TYPES.SUP, monomer);
  sgroup.id = 1;
  sgroup.data.expanded = isExpanded;
  return new FunctionalGroup(sgroup);
};

describe('useMonomerExpansionHandlers', () => {
  it.each([
    ['expanding', true],
    ['collapsing', false],
  ])(
    'returns focus to the canvas after %s, so keyboard shortcuts keep working (#12954)',
    (_, shouldExpand) => {
      const { result } = renderHook(() => useMonomerExpansionHandlers());
      const [action] = result.current;

      action(
        {
          props: {
            id: 'test',
            functionalGroups: [createMonomerGroup(!shouldExpand)],
          },
          triggerEvent: new MouseEvent('contextmenu'),
          data: undefined,
        },
        shouldExpand,
      );

      expect(editor.update).toHaveBeenCalled();
      expect(editor.focusCliparea).toHaveBeenCalled();
    },
  );
});
