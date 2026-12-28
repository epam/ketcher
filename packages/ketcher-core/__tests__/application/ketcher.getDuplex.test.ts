import { vi } from 'vitest';
import {
  CoreEditor,
  EditorHistory,
  resetEditorInstance,
  setEditorInstance,
  type Editor as MicromoleculeEditor,
} from 'application/editor';
import { Ketcher } from 'application/ketcher';
import { ketcherProvider } from 'application/ketcherProvider';
import { FormatterFactory } from 'application/formatters';
import { KetSerializer } from 'domain/serializers/ket/ketSerializer';
import { DrawingEntitiesManager } from 'domain/entities/DrawingEntitiesManager';
import { Nucleotide } from 'domain/entities/Nucleotide';
import { Struct } from 'domain/entities/struct';
import { Vec2 } from 'domain/entities';
import { getPeptideLibraryItem } from 'domain/helpers/rna';
import { ChemicalMimeType } from 'domain/services/struct/structService.types';
import { SequenceType } from 'domain/entities/monomer-chains/types';
import type { StructService } from 'domain/services';
import {
  createPolymerEditorCanvas,
  createRenderersManager,
} from '../helpers/dom';
import { coreEditorTheme, polymerEditorTheme } from '../mock-data';

globalThis.ResizeObserver = vi.fn().mockImplementation(() => ({
  observe: vi.fn(),
  unobserve: vi.fn(),
  disconnect: vi.fn(),
}));

SVGElement.prototype.getBBox = vi
  .fn()
  .mockReturnValue({ x: 0, y: 0, width: 12, height: 12 });

// Builds a KET string for a lone sense nucleotide, entirely off the live
// canvas (a throwaway DrawingEntitiesManager), to use as getDuplex's input.
const buildSenseStrandKet = (editor: CoreEditor, base: string) => {
  const inputManager = new DrawingEntitiesManager();
  const created = Nucleotide.createOnCanvas(
    {
      monomersLibrary: editor.monomersLibrary,
      drawingEntitiesManager: inputManager,
    },
    base,
    new Vec2(0, 0),
  );

  if (!created) {
    throw new Error(`Fixture setup failed: nucleotide ${base} not created`);
  }

  return new KetSerializer().serialize(new Struct(), inputManager);
};

describe('Ketcher.getDuplex (#12250)', () => {
  let canvas: SVGSVGElement;
  let coreEditor: CoreEditor;
  let ketcher: Ketcher;
  let convert: ReturnType<typeof vi.fn>;
  const originalFlag = globalThis.isPolymerEditorTurnedOn;

  beforeEach(async () => {
    globalThis.isPolymerEditorTurnedOn = true;
    canvas = createPolymerEditorCanvas();
    coreEditor = new CoreEditor({
      canvas,
      theme: coreEditorTheme,
      renderersContainer: createRenderersManager(polymerEditorTheme),
    });
    setEditorInstance(coreEditor);
    await coreEditor.ensureDefaultMonomersLibraryLoaded();

    // Echoes back which backend mime/options a call asked for, so a test can
    // assert on per-format routing without a real indigo backend.
    convert = vi.fn(async (data) => ({
      struct: `${data.output_format}:${data.struct}`,
      format: data.output_format,
    }));
    const structService = { convert } as unknown as StructService;
    const formatterFactory = new FormatterFactory(structService);

    ketcher = new Ketcher(structService, formatterFactory);
    ketcher.addEditor({ serverSettings: {} } as unknown as MicromoleculeEditor);
    ketcherProvider.addKetcherInstance(ketcher);
  });

  afterEach(() => {
    ketcherProvider.removeKetcherInstance(ketcher.id);
    EditorHistory.getInstance(coreEditor).destroy();
    resetEditorInstance();
    canvas.remove();
    globalThis.isPolymerEditorTurnedOn = originalFlag;
  });

  it('rejects in molecules mode', async () => {
    globalThis.isPolymerEditorTurnedOn = false;

    await expect(
      ketcher.getDuplex('ACGT', { antisenseType: 'RNA', outputFormat: 'KET' }),
    ).rejects.toThrow(
      'Sense/antisense duplex creation is available only in macromolecules mode',
    );
  });

  it('rejects an unsupported outputFormat instead of silently falling back to a lossy format (#12250)', async () => {
    const senseStrandKet = buildSenseStrandKet(coreEditor, 'A');

    await expect(
      ketcher.getDuplex(senseStrandKet, {
        antisenseType: 'RNA',
        // @ts-expect-error exercising a caller typo (e.g. 'MOL' instead of
        // 'MOLV3000') that must be rejected, not silently misrouted.
        outputFormat: 'MOL',
      }),
    ).rejects.toThrow('getDuplex: unsupported outputFormat "MOL"');
    expect(convert).not.toHaveBeenCalled();
  });

  it('rejects an unsupported antisenseType', async () => {
    const senseStrandKet = buildSenseStrandKet(coreEditor, 'A');

    await expect(
      ketcher.getDuplex(senseStrandKet, {
        // @ts-expect-error exercising a caller typo, e.g. lowercase 'rna'.
        antisenseType: 'rna',
        outputFormat: 'KET',
      }),
    ).rejects.toThrow('getDuplex: unsupported antisenseType "rna"');
  });

  it('rejects when no antisense base exists for the input', async () => {
    const alanine = getPeptideLibraryItem(coreEditor, 'A');
    if (!alanine) {
      throw new Error('Fixture setup failed: Alanine library item not found');
    }

    const inputManager = new DrawingEntitiesManager();
    inputManager.addMonomer(alanine, new Vec2(0, 0));
    const senseStrandKet = new KetSerializer().serialize(
      new Struct(),
      inputManager,
    );

    await expect(
      ketcher.getDuplex(senseStrandKet, {
        antisenseType: 'RNA',
        outputFormat: 'KET',
      }),
    ).rejects.toThrow(
      'Sense/antisense duplex cannot be created for the input structure.',
    );
  });

  it("resolves a format hint to antisenseType's mime type, same as setMolecule (#12250)", async () => {
    // A valid, empty KET structure: just enough for deserializeToDrawingEntities
    // to succeed, so the call can get as far as the backend request this test
    // asserts on, rather than failing to parse first.
    const emptyKet = new KetSerializer().serialize(
      new Struct(),
      new DrawingEntitiesManager(),
    );
    convert.mockResolvedValueOnce({ struct: emptyKet });

    await expect(
      ketcher.getDuplex('ACACA', {
        antisenseType: 'RNA',
        outputFormat: 'KET',
        format: 'Sequence',
      }),
    ).rejects.toThrow(
      'Sense/antisense duplex cannot be created for the input structure.',
    );

    expect(convert).toHaveBeenCalledWith(
      expect.objectContaining({ struct: 'ACACA' }),
      expect.objectContaining({ 'sequence-type': SequenceType.RNA }),
    );
  });

  it('leaves the live canvas and its undo history unchanged', async () => {
    // Something is already loaded on the live canvas.
    const liveNucleotide = Nucleotide.createOnCanvas(
      coreEditor,
      'A',
      new Vec2(5, 5),
    );
    if (!liveNucleotide) {
      throw new Error('Fixture setup failed: live nucleotide not created');
    }

    const history = EditorHistory.getInstance(coreEditor);
    const monomerCountBefore = coreEditor.drawingEntitiesManager.monomers.size;
    const bondCountBefore = coreEditor.drawingEntitiesManager.polymerBonds.size;
    const historyPointerBefore = history.historyPointer;
    const historyLengthBefore = history.historyStack.length;

    const senseStrandKet = buildSenseStrandKet(coreEditor, 'C');

    const result = await ketcher.getDuplex(senseStrandKet, {
      antisenseType: 'RNA',
      outputFormat: 'KET',
    });

    // KET output is a pure local serialization (KetFormatter), not routed
    // through the backend, so it is just checked for valid KET JSON here.
    expect(() => JSON.parse(result)).not.toThrow();
    expect(coreEditor.drawingEntitiesManager.monomers.size).toBe(
      monomerCountBefore,
    );
    expect(coreEditor.drawingEntitiesManager.polymerBonds.size).toBe(
      bondCountBefore,
    );
    expect(history.historyPointer).toBe(historyPointerBefore);
    expect(history.historyStack.length).toBe(historyLengthBefore);
  });

  it.each([
    ['KET', ChemicalMimeType.KET],
    ['MOLV3000', ChemicalMimeType.Mol],
    ['HELM', ChemicalMimeType.HELM],
  ] as const)(
    'builds an RNA duplex and routes %s output through the right backend format',
    async (outputFormat, expectedMime) => {
      const senseStrandKet = buildSenseStrandKet(coreEditor, 'A');

      const result = await ketcher.getDuplex(senseStrandKet, {
        antisenseType: 'RNA',
        outputFormat,
      });

      if (outputFormat === 'KET') {
        // Pure local serialization: no backend call to assert on.
        expect(() => JSON.parse(result)).not.toThrow();
        return;
      }

      expect(result).toContain(expectedMime);
      expect(convert).toHaveBeenLastCalledWith(
        expect.objectContaining({ output_format: expectedMime }),
        expect.anything(),
      );
    },
  );

  it.each([
    ['KET', ChemicalMimeType.KET],
    ['MOLV3000', ChemicalMimeType.Mol],
    ['HELM', ChemicalMimeType.HELM],
  ] as const)(
    'builds a DNA duplex and routes %s output through the right backend format',
    async (outputFormat, expectedMime) => {
      const senseStrandKet = buildSenseStrandKet(coreEditor, 'G');

      const result = await ketcher.getDuplex(senseStrandKet, {
        antisenseType: 'DNA',
        outputFormat,
      });

      if (outputFormat === 'KET') {
        expect(() => JSON.parse(result)).not.toThrow();
        return;
      }

      expect(result).toContain(expectedMime);
      expect(convert).toHaveBeenLastCalledWith(
        expect.objectContaining({ output_format: expectedMime }),
        expect.anything(),
      );
    },
  );
});
