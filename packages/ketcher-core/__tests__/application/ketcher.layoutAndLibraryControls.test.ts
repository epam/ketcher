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

describe('Ketcher layout and library UI control APIs (#12250)', () => {
  let canvas: SVGSVGElement;
  let coreEditor: CoreEditor;
  let ketcher: Ketcher;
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

    const structService = {} as unknown as StructService;
    const formatterFactory = new FormatterFactory(structService);

    ketcher = new Ketcher(structService, formatterFactory);
    ketcher.addEditor({
      serverSettings: {},
      addHistoryAction: vi.fn(),
    } as unknown as MicromoleculeEditor);
    ketcherProvider.addKetcherInstance(ketcher);
  });

  afterEach(() => {
    ketcherProvider.removeKetcherInstance(ketcher.id);
    EditorHistory.getInstance(coreEditor).destroy();
    resetEditorInstance();
    canvas.remove();
    globalThis.isPolymerEditorTurnedOn = originalFlag;
  });

  describe('setLibraryTab', () => {
    it('rejects in molecules mode', async () => {
      globalThis.isPolymerEditorTurnedOn = false;

      await expect(ketcher.setLibraryTab('RNA')).rejects.toThrow(
        'Library tabs can be set only in macromolecules mode.',
      );
    });

    it('dispatches the setLibraryTab event with the requested tab', async () => {
      const onSetLibraryTab = vi.fn();
      coreEditor.events.setLibraryTab.add(onSetLibraryTab);

      await ketcher.setLibraryTab('CHEM');

      expect(onSetLibraryTab).toHaveBeenCalledWith('CHEM');
    });

    it('rejects an invalid tab name without dispatching the event', async () => {
      const onSetLibraryTab = vi.fn();
      coreEditor.events.setLibraryTab.add(onSetLibraryTab);

      await expect(ketcher.setLibraryTab('Invalid' as never)).rejects.toThrow(
        'Library tab must be one of Favorites, Peptide, RNA, CHEM.',
      );
      expect(onSetLibraryTab).not.toHaveBeenCalled();
    });
  });

  describe('setPolymerType', () => {
    it('rejects in molecules mode', async () => {
      globalThis.isPolymerEditorTurnedOn = false;

      await expect(ketcher.setPolymerType('RNA')).rejects.toThrow(
        'Polymer type switcher can be set only in sequence layout mode.',
      );
    });

    it('rejects outside sequence layout mode', async () => {
      coreEditor.events.selectMode.dispatch('snake-layout-mode');

      await expect(ketcher.setPolymerType('RNA')).rejects.toThrow(
        'Polymer type switcher can be set only in sequence layout mode.',
      );
    });

    it('dispatches changeSequenceTypeEnterMode with the mapped SequenceType while in sequence mode', async () => {
      coreEditor.events.selectMode.dispatch('sequence-layout-mode');
      const onChangeSequenceType = vi.fn();
      coreEditor.events.changeSequenceTypeEnterMode.add(onChangeSequenceType);

      await ketcher.setPolymerType('Peptide');

      expect(onChangeSequenceType).toHaveBeenCalledWith(SequenceType.PEPTIDE);
    });
  });

  describe('hideLibrary', () => {
    it('rejects in molecules mode', async () => {
      globalThis.isPolymerEditorTurnedOn = false;

      await expect(ketcher.hideLibrary()).rejects.toThrow(
        'Hiding the library is available only in macromolecules mode.',
      );
    });

    it('dispatches the hideLibrary event', async () => {
      const onHideLibrary = vi.fn();
      coreEditor.events.hideLibrary.add(onHideLibrary);

      await ketcher.hideLibrary();

      expect(onHideLibrary).toHaveBeenCalled();
    });
  });

  describe('setMonomersInLine', () => {
    it('rejects in molecules mode', async () => {
      globalThis.isPolymerEditorTurnedOn = false;

      await expect(ketcher.setMonomersInLine('sequence', 30)).rejects.toThrow(
        'Setting monomers in a line is available in snake and sequence layout modes.',
      );
    });

    it('rejects outside snake/sequence layout mode', async () => {
      coreEditor.events.selectMode.dispatch('flex-layout-mode');

      await expect(ketcher.setMonomersInLine('sequence', 30)).rejects.toThrow(
        'Setting monomers in a line is available in snake and sequence layout modes.',
      );
    });

    it('dispatches setEditorLineLength for a valid sequence-mode count', async () => {
      coreEditor.events.selectMode.dispatch('sequence-layout-mode');
      const onSetEditorLineLength = vi.fn();
      coreEditor.events.setEditorLineLength.add(onSetEditorLineLength);

      await ketcher.setMonomersInLine('sequence', 40);

      expect(onSetEditorLineLength).toHaveBeenCalledWith({
        'sequence-layout-mode': 40,
      });
    });

    it('rejects an invalid sequence-mode count (not a multiple of ten)', async () => {
      coreEditor.events.selectMode.dispatch('sequence-layout-mode');

      await expect(ketcher.setMonomersInLine('sequence', 15)).rejects.toThrow(
        'The inputted value cannot be set for sequence layout mode.',
      );
    });

    it('dispatches setEditorLineLength for a valid snake-mode count', async () => {
      coreEditor.events.selectMode.dispatch('snake-layout-mode');
      const onSetEditorLineLength = vi.fn();
      coreEditor.events.setEditorLineLength.add(onSetEditorLineLength);

      await ketcher.setMonomersInLine('snake', 7);

      expect(onSetEditorLineLength).toHaveBeenCalledWith({
        'snake-layout-mode': 7,
      });
    });

    it('rejects a negative snake-mode count', async () => {
      coreEditor.events.selectMode.dispatch('snake-layout-mode');

      await expect(ketcher.setMonomersInLine('snake', -3)).rejects.toThrow(
        'The inputted value cannot be set for snake layout mode.',
      );
    });
  });
});
