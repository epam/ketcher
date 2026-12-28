import { vi } from 'vitest';
import type { StructService } from '../../domain/services';
import type { FormatterFactory } from '../formatters';
import {
  resetEditorInstance,
  setEditorInstance,
} from '../editor/editorSingleton';
import type { CoreEditor } from '../editor';
import { Ketcher } from '../ketcher';
import {
  deleteAllEntitiesOnCanvas,
  parseAndAddMacromoleculesOnCanvas,
} from '../utils';
import { SequenceType } from 'domain/entities/monomer-chains/types';

vi.mock('../utils', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../utils')>();
  return {
    ...actual,
    deleteAllEntitiesOnCanvas: vi.fn(),
    parseAndAddMacromoleculesOnCanvas: vi.fn().mockResolvedValue(undefined),
  };
});

function makeMacroEditor() {
  return {
    isSequenceEditInRNABuilderMode: false,
    ensureDefaultMonomersLibraryLoaded: vi.fn().mockResolvedValue(undefined),
    zoomToStructuresIfNeeded: vi.fn(),
    mode: { initialize: vi.fn() },
    drawingEntitiesManager: { hasDrawingEntities: false },
  } as unknown as CoreEditor;
}

describe('Ketcher.setMolecule / Ketcher.addFragment format hints (#12250)', () => {
  const ketcher = new Ketcher({} as StructService, {} as FormatterFactory);
  const originalFlag = globalThis.isPolymerEditorTurnedOn;

  beforeEach(() => {
    resetEditorInstance();
    setEditorInstance(makeMacroEditor());
    globalThis.isPolymerEditorTurnedOn = true;
    vi.mocked(parseAndAddMacromoleculesOnCanvas).mockClear();
    vi.mocked(deleteAllEntitiesOnCanvas).mockClear();
  });

  afterEach(() => {
    resetEditorInstance();
    globalThis.isPolymerEditorTurnedOn = originalFlag;
  });

  it('setMolecule threads the resolved format override through for a supported combination', async () => {
    await ketcher.setMolecule('ACGT', {
      format: 'Sequence',
      polymerType: 'RNA',
    });

    expect(parseAndAddMacromoleculesOnCanvas).toHaveBeenCalledWith(
      'ACGT',
      ketcher.structService,
      false,
      { sequenceType: SequenceType.RNA },
    );
  });

  it('setMolecule passes no override when no hint is given, preserving auto-detection', async () => {
    await ketcher.setMolecule('ACGT');

    expect(parseAndAddMacromoleculesOnCanvas).toHaveBeenCalledWith(
      'ACGT',
      ketcher.structService,
      false,
      undefined,
    );
  });

  it('setMolecule does not mutate the canvas for an unsupported combination', async () => {
    await ketcher.setMolecule('ACGT', {
      format: 'FASTA',
      polymerType: 'Peptide',
      letterCode: '3-letter',
    });

    expect(deleteAllEntitiesOnCanvas).not.toHaveBeenCalled();
    expect(parseAndAddMacromoleculesOnCanvas).not.toHaveBeenCalled();
  });

  it.each([
    ['Sequence', 'DNA', undefined, SequenceType.DNA],
    ['Sequence', 'Peptide', '1-letter', SequenceType.PEPTIDE],
    ['Sequence', 'Peptide', '3-letter', SequenceType.PEPTIDE],
    ['FASTA', 'RNA', undefined, SequenceType.RNA],
    ['FASTA', 'DNA', undefined, SequenceType.DNA],
    ['FASTA', 'Peptide', undefined, SequenceType.PEPTIDE],
  ] as const)(
    'addFragment threads %s + %s + %s through for a supported combination',
    async (format, polymerType, letterCode, sequenceType) => {
      await ketcher.addFragment('content', { format, polymerType, letterCode });

      expect(parseAndAddMacromoleculesOnCanvas).toHaveBeenCalledWith(
        'content',
        ketcher.structService,
        false,
        { sequenceType },
      );
    },
  );

  it('addFragment passes no override when no hint is given, preserving auto-detection', async () => {
    await ketcher.addFragment('content');

    expect(parseAndAddMacromoleculesOnCanvas).toHaveBeenCalledWith(
      'content',
      ketcher.structService,
      false,
      undefined,
    );
  });

  it('addFragment rejects an unsupported combination without touching the canvas', async () => {
    await ketcher.addFragment('content', {
      format: 'Sequence',
      polymerType: 'RNA',
      letterCode: '3-letter',
    });

    expect(parseAndAddMacromoleculesOnCanvas).not.toHaveBeenCalled();
  });
});
