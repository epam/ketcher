import { vi } from 'vitest';
import type { StructService } from '../../domain/services';
import type { FormatterFactory } from '../formatters';
import {
  resetEditorInstance,
  setEditorInstance,
} from '../editor/editorSingleton';
import type { CoreEditor, Editor } from '../editor';
import { EditorType } from '../editor/editor.types';
import { Ketcher } from '../ketcher';
import { getStructure } from '../getStructure';

vi.mock('../getStructure', () => ({
  getStructure: vi.fn().mockResolvedValue('{}'),
}));

describe('Ketcher.getSequence', () => {
  const ketcher = new Ketcher({} as StructService, {} as FormatterFactory);

  beforeEach(() => {
    resetEditorInstance();
  });

  afterEach(() => {
    resetEditorInstance();
  });

  it('rejects when the macromolecules editor is unavailable', async () => {
    await expect(ketcher.getSequence()).rejects.toThrow(
      'Cannot get a sequence because the macromolecules editor is unavailable.',
    );
  });
});

describe('Ketcher.getKet (#13123)', () => {
  const ketcher = new Ketcher({} as StructService, {} as FormatterFactory);

  beforeEach(() => {
    resetEditorInstance();
    vi.mocked(getStructure).mockClear();
  });

  afterEach(() => {
    resetEditorInstance();
  });

  it('does not pass the macromolecules editor selection through to serialization', async () => {
    // getKet() must not pass this selection on to KetSerializer.serialize() in
    // Macromolecules mode: it describes monomers/bonds, not the atoms of a
    // molecule fragment, and KetSerializer only clears initiallySelected flags
    // left 'invalid' by an earlier setMolecule()/addFragment() call when no
    // selection is given (see ketSerializer.ts). Passing it through causes
    // getKet() to throw once such a fragment is present.
    ketcher.addEditor({
      selection: () => ({ monomers: [1] }),
    } as unknown as Editor);
    setEditorInstance({
      _type: EditorType.Macromolecules,
      ensureDefaultMonomersLibraryLoaded: vi.fn().mockResolvedValue(undefined),
      drawingEntitiesManager: {
        micromoleculesHiddenEntities: { clone: () => ({}) },
      },
    } as unknown as CoreEditor);

    await ketcher.getKet();

    expect(vi.mocked(getStructure)).toHaveBeenCalledTimes(1);
    expect(vi.mocked(getStructure).mock.calls[0][5]).toBeUndefined();
  });

  it('still passes the editor selection through in Molecules mode', async () => {
    const selection = { atoms: [0] };
    ketcher.addEditor({
      struct: () => ({}),
      selection: () => selection,
    } as unknown as Editor);

    await ketcher.getKet();

    expect(vi.mocked(getStructure)).toHaveBeenCalledTimes(1);
    expect(vi.mocked(getStructure).mock.calls[0][5]).toBe(selection);
  });
});

describe('Ketcher.getHELM / Ketcher.getBILN (#12250)', () => {
  const ketcher = new Ketcher({} as StructService, {} as FormatterFactory);
  const originalFlag = globalThis.isPolymerEditorTurnedOn;

  beforeEach(() => {
    resetEditorInstance();
    vi.mocked(getStructure).mockClear();
    ketcher.addEditor({ struct: () => ({}) } as unknown as Editor);
  });

  afterEach(() => {
    resetEditorInstance();
    globalThis.isPolymerEditorTurnedOn = originalFlag;
  });

  it('getHELM resolves with the HELM string in macromolecules mode', async () => {
    globalThis.isPolymerEditorTurnedOn = true;

    const result = await ketcher.getHELM();

    expect(result).toBe('{}');
    expect(vi.mocked(getStructure)).toHaveBeenCalledTimes(1);
    expect(vi.mocked(getStructure).mock.calls[0][3]).toBe('helm');
  });

  it('getHELM rejects in molecules mode', async () => {
    globalThis.isPolymerEditorTurnedOn = false;

    await expect(ketcher.getHELM()).rejects.toThrow(
      'HELM format export is available only in macromolecules mode',
    );
  });

  it('getBILN resolves with the BILN string in macromolecules mode', async () => {
    globalThis.isPolymerEditorTurnedOn = true;

    const result = await ketcher.getBILN();

    expect(result).toBe('{}');
    expect(vi.mocked(getStructure)).toHaveBeenCalledTimes(1);
    expect(vi.mocked(getStructure).mock.calls[0][3]).toBe('biln');
  });

  it('getBILN rejects in molecules mode', async () => {
    globalThis.isPolymerEditorTurnedOn = false;

    await expect(ketcher.getBILN()).rejects.toThrow(
      'BILN format export is available only in macromolecules mode',
    );
  });
});

describe('Ketcher.getSdf in macromolecules mode (#12250)', () => {
  const ketcher = new Ketcher({} as StructService, {} as FormatterFactory);
  const originalFlag = globalThis.isPolymerEditorTurnedOn;
  const drawingEntitiesManager = {
    micromoleculesHiddenEntities: { hasRxnArrow: () => false },
  };

  beforeEach(() => {
    resetEditorInstance();
    vi.mocked(getStructure).mockClear();
    ketcher.addEditor({
      struct: () => ({ hasRxnArrow: () => false }),
    } as unknown as Editor);
    setEditorInstance({
      drawingEntitiesManager,
    } as unknown as CoreEditor);
    globalThis.isPolymerEditorTurnedOn = true;
  });

  afterEach(() => {
    resetEditorInstance();
    globalThis.isPolymerEditorTurnedOn = originalFlag;
  });

  it("no longer throws in macro mode and resolves like getMolfile('v3000')", async () => {
    const sdfResult = await ketcher.getSdf();
    const sdfCall = vi.mocked(getStructure).mock.calls[0];

    vi.mocked(getStructure).mockClear();
    const molfileResult = await ketcher.getMolfile('v3000');
    const molfileCall = vi.mocked(getStructure).mock.calls[0];

    expect(sdfResult).toBe(molfileResult);
    // Same drawingEntitiesManager reaches the formatter either way; only the
    // requested SupportedFormat differs (sdfV3000 vs molV3000).
    expect(sdfCall[4]).toBe(molfileCall[4]);
    expect(sdfCall[3]).toBe('sdfV3000');
    expect(molfileCall[3]).toBe('molV3000');
  });

  it('ignores the v2000 default and always serializes as V3000 in macro mode', async () => {
    await ketcher.getSdf();

    expect(vi.mocked(getStructure).mock.calls[0][3]).toBe('sdfV3000');
  });
});
