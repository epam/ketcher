import { Command } from 'domain/entities/Command';
import { SelectLayoutModeOperation } from '../operations/polymerBond';
import { EditorHistory } from '../EditorHistory';
import type { CoreEditor } from '../Editor';
import { provideEditorInstance } from '../editorSingleton';
import { type LayoutMode, DEFAULT_LAYOUT_MODE } from './types';
import { getModeConstructor } from './modesRegistry';
import {
  type ClipboardData,
  getStructStringFromClipboardData,
  initHotKeys,
  isClipboardAPIAvailable,
  isSelectionOutsideElement,
  KetcherLogger,
  keyNorm,
  legacyCopy,
  legacyPaste,
  getSvgFromDrawnStructures,
  normalizeError,
  notifyCopyCut,
  notifyPasteCompleted,
  PLAIN_TEXT_MIME_TYPE,
  convertSvgToPng,
} from 'utilities';
import { type SequenceType, Struct, Vec2 } from 'domain/entities';
import { identifyStructFormat } from 'application/formatters/identifyStructFormat';
import { SupportedFormat } from 'application/formatters/structFormatter.types';
import { KetSerializer } from 'domain/serializers/ket/ketSerializer';
import { ChemicalMimeType } from 'domain/services/struct/structService.types';
import { ketcherProvider } from 'application/ketcherProvider';
import { Coordinates } from 'application/editor/shared/coordinates';
import type { DrawingEntitiesManager } from 'domain/entities/DrawingEntitiesManager';

type KeyboardEventHandler = {
  shortcut: string | string[];
  handler: (event: KeyboardEvent) => void;
};

type KeyboardEventHandlers = Record<string, KeyboardEventHandler>;

export abstract class BaseMode {
  private _pasteIsInProgress = false;
  private hasPastedOnlyStaticObjects = false;

  protected constructor(
    public modeName: LayoutMode,
    public previousMode: LayoutMode = DEFAULT_LAYOUT_MODE,
  ) {}

  private changeMode(
    editor: CoreEditor,
    modeName: LayoutMode,
    isUndo = false,
  ): void {
    editor.events.layoutModeChange.dispatch(modeName);
    const ModeConstructor = getModeConstructor(modeName);
    const previousModeName = editor.mode.modeName;
    editor.mode.destroy();
    editor.setMode(new ModeConstructor(previousModeName));
    editor.mode.initialize(true, isUndo, false, false, true);
  }

  private async copyCanvasAsImage(): Promise<void> {
    const editor = provideEditorInstance();
    const svg = getSvgFromDrawnStructures(editor.canvas, 'file');

    if (!svg) {
      throw new Error('Cannot get drawn structures!');
    }

    const image = await convertSvgToPng(svg, window.devicePixelRatio || 1);

    await navigator.clipboard.write([
      new ClipboardItem({ [image.type]: image }),
    ]);
  }

  private async convertKetToMol(ket: string): Promise<string> {
    const editor = provideEditorInstance();
    const ketcher = ketcherProvider.getKetcher(editor.ketcherId);
    const result = await ketcher.structService.convert(
      {
        struct: ket,
        input_format: ChemicalMimeType.KET,
        output_format: ChemicalMimeType.Mol,
      },
      { 'molfile-saving-mode': '3000' },
    );

    return result.struct;
  }

  private updateEntitiesPosition(
    drawingEntitiesManager: DrawingEntitiesManager,
  ): void {
    const firstEntity = drawingEntitiesManager.allEntitiesArray[0];

    if (!firstEntity) {
      return;
    }

    const anchor = firstEntity.center;
    const structureOffset = Vec2.diff(this.getNewNodePosition(), anchor);
    const staticObjectsOffset = Vec2.diff(
      drawingEntitiesManager.hasOnlyStaticObjects
        ? this.staticObjectsOnlyPosition
        : this.getNewStaticObjectsPosition(),
      anchor,
    );
    const staticObjects = new Set(drawingEntitiesManager.staticObjects);

    drawingEntitiesManager.allEntitiesArray.forEach((drawingEntity) => {
      drawingEntitiesManager.moveDrawingEntityModelChange(
        drawingEntity,
        staticObjects.has(drawingEntity)
          ? staticObjectsOffset
          : structureOffset,
      );
    });
  }

  private get staticObjectsOnlyPosition(): Vec2 {
    const editor = provideEditorInstance();
    const cursor = editor.lastCursorPosition;
    const { width, height } = editor.zoomTool.canvasWrapperSize;
    const isCursorOverCanvas =
      cursor.x > 0 && cursor.y > 0 && cursor.x < width && cursor.y < height;

    return Coordinates.viewToModel(
      isCursorOverCanvas ? cursor : new Vec2(width / 2, height / 2),
    );
  }

  private checkIfTargetIsInput(event: Event): boolean {
    return (
      event.target instanceof HTMLElement &&
      (event.target?.nodeName === 'INPUT' ||
        event.target?.nodeName === 'TEXTAREA' ||
        event.target.contentEditable === 'true')
    );
  }

  private isSelectionOutsideCanvas(): boolean {
    return isSelectionOutsideElement(provideEditorInstance().canvas);
  }

  public get isAntisenseEditMode(): boolean {
    return false;
  }

  public get isSyncEditMode(): boolean {
    return false;
  }

  public initialize(
    shouldRemoveSelection = true,
    _isUndo = false,
    _shouldReArrangeChains = false,
    _shouldForceRecalculateAntisense = false,
    _isHistoryReplay = false,
  ): Command {
    const command = new Command();
    const editor = provideEditorInstance();

    command.addOperation(
      new SelectLayoutModeOperation(
        this.changeMode.bind(this, editor, this.modeName),
        this.changeMode.bind(this, editor, this.previousMode, true),
        this.modeName,
        this.previousMode,
        () => {
          const currentEditor = provideEditorInstance();
          if (
            currentEditor.mode.modeName === 'snake-layout-mode' &&
            currentEditor.drawingEntitiesManager.hasMonomers
          ) {
            currentEditor.scrollToTopLeftCorner();
          }
        },
      ),
    );

    if (shouldRemoveSelection) {
      editor.events.selectSelectionTool.dispatch();
    }

    return command;
  }

  async onKeyDown(event: KeyboardEvent): Promise<void> {
    if (!this.checkIfTargetIsInput(event)) {
      const hotKeys = initHotKeys(this.keyboardEventHandlers);
      const shortcutKey = keyNorm.lookup(hotKeys, event)?.[0];

      const shortcutHandler =
        shortcutKey && this.keyboardEventHandlers[shortcutKey];
      if (shortcutKey && shortcutHandler) {
        if (shortcutKey === 'start-new-sequence') {
          event.preventDefault();
        }
        event.stopImmediatePropagation();
      }
    }
    await new Promise<void>((resolve) => {
      setTimeout(() => {
        const editor = provideEditorInstance();
        if (!this.checkIfTargetIsInput(event)) {
          const hotKeys = initHotKeys(this.keyboardEventHandlers);
          const shortcutKey = keyNorm.lookup(hotKeys, event)?.[0];
          if (shortcutKey) {
            this.keyboardEventHandlers[shortcutKey]?.handler(event);
          }
        }
        editor.events.mouseLeaveSequenceItem.dispatch();
        resolve();
      }, 0);
    });
  }

  get keyboardEventHandlers(): KeyboardEventHandlers {
    return {};
  }

  abstract getNewNodePosition(): Vec2;

  protected getNewStaticObjectsPosition(): Vec2 {
    return this.getNewNodePosition();
  }

  abstract applyAdditionalPasteOperations(
    _drawingEntitiesManager: DrawingEntitiesManager,
  ): Command;

  abstract isPasteAllowedByMode(
    drawingEntitiesManager: DrawingEntitiesManager,
  ): boolean;

  abstract isPasteAvailable(
    drawingEntitiesManager: DrawingEntitiesManager,
  ): boolean;

  abstract scrollForView(): void | Promise<void>;

  onCopy(event?: ClipboardEvent): void {
    if (
      event &&
      (this.checkIfTargetIsInput(event) || this.isSelectionOutsideCanvas())
    ) {
      return;
    }
    const editor = provideEditorInstance();
    const drawingEntitiesManager =
      editor.drawingEntitiesManager.filterSelection();
    const ketSerializer = new KetSerializer();
    const serializedKet = ketSerializer.serialize(
      new Struct(),
      drawingEntitiesManager,
    );
    if (isClipboardAPIAvailable()) {
      void this.writeToClipboard(serializedKet, drawingEntitiesManager)
        .then(notifyCopyCut)
        .catch((error) => KetcherLogger.error('BaseMode.ts::onCopy', error));
    } else if (event) {
      legacyCopy(event.clipboardData, {
        [PLAIN_TEXT_MIME_TYPE]: serializedKet,
      });
      event.preventDefault();
      notifyCopyCut();
    }
  }

  onCut(event?: ClipboardEvent): void {
    if (
      event &&
      (this.checkIfTargetIsInput(event) || this.isSelectionOutsideCanvas())
    ) {
      return;
    }

    const editor = provideEditorInstance();

    // Check if there's anything selected to cut
    if (editor.drawingEntitiesManager.selectedEntities.length === 0) {
      return;
    }

    this.onCopy(event);

    editor.events.deleteSelectedStructure.dispatch();

    if (event) {
      event.preventDefault();
    }
  }

  async onCopyAs(format: 'ket' | 'mol' | 'image'): Promise<void> {
    const editor = provideEditorInstance();

    if (editor.drawingEntitiesManager.selectedEntities.length === 0) {
      return;
    }

    try {
      if (format === 'image') {
        await this.copyCanvasAsImage();
        return;
      }

      const drawingEntitiesManager =
        editor.drawingEntitiesManager.filterSelection();
      const serializedKet = new KetSerializer().serialize(
        new Struct(),
        drawingEntitiesManager,
      );
      const text =
        format === 'mol'
          ? await this.convertKetToMol(serializedKet)
          : serializedKet;

      await navigator.clipboard.writeText(text);
    } catch (error) {
      KetcherLogger.error('BaseMode.ts::onCopyAs', error);
      editor.events.openErrorModal.dispatch({
        errorTitle: 'Error Message',
        errorMessage: normalizeError(error).message,
      });
    }
  }

  /**
  Copies the canvas as a PNG image, the same way as "Save as SVG Document"
  exports it (monomers are drawn as they look on the canvas).
  */
  /**
  Puts the copied structure on the clipboard. By default only KET is written
  as plain text; modes can override it to add other formats.
  */
  protected writeToClipboard(
    serializedKet: string,
    _drawingEntitiesManager: DrawingEntitiesManager,
  ): Promise<void> {
    return navigator.clipboard.writeText(serializedKet);
  }

  async onPaste(event?: ClipboardEvent): Promise<void> {
    if (event && this.checkIfTargetIsInput(event)) {
      return;
    }
    const editor = provideEditorInstance();
    const isCanvasEmptyBeforePaste =
      !editor.drawingEntitiesManager.hasDrawingEntities;

    if (isClipboardAPIAvailable()) {
      const isSequenceEditInRNABuilderMode =
        provideEditorInstance().isSequenceEditInRNABuilderMode;

      if (isSequenceEditInRNABuilderMode || this._pasteIsInProgress) return;
      this._pasteIsInProgress = true;

      const clipboardData = await navigator.clipboard.read();
      void (async () => {
        try {
          await this.pasteFromClipboard(clipboardData);
        } finally {
          this._pasteIsInProgress = false;

          if (isCanvasEmptyBeforePaste) {
            editor.zoomToStructuresIfNeeded();
          }
        }
        notifyPasteCompleted();
      })();
    } else if (event) {
      const clipboardData = legacyPaste(event.clipboardData, [
        PLAIN_TEXT_MIME_TYPE,
      ]);
      void this.pasteFromClipboard(clipboardData).then(notifyPasteCompleted);
      event.preventDefault();

      if (!isCanvasEmptyBeforePaste) {
        return;
      }

      editor.zoomToStructuresIfNeeded();
    } else {
      KetcherLogger.warn(
        'Cannot paste because Clipboard API is not available and paste event does not contain clipboardData',
      );
    }
  }

  async isPasteContentValid(pastedString: string): Promise<boolean> {
    if (!pastedString.trim()) {
      return false;
    }

    try {
      const editor = provideEditorInstance();
      const format = identifyStructFormat(pastedString, true);
      let ketStruct = pastedString;

      if (format !== SupportedFormat.ket) {
        const indigo = ketcherProvider.getKetcher(editor.ketcherId).indigo;
        const convertedStruct = await indigo.convert(pastedString, {
          outputFormat: ChemicalMimeType.KET,
          sequenceType: editor.sequenceTypeEnterMode,
        });

        ketStruct = convertedStruct.struct;
      }

      const ketSerializer = new KetSerializer();
      const deserialisedKet =
        ketSerializer.deserializeToDrawingEntities(ketStruct);
      const drawingEntitiesManager = deserialisedKet?.drawingEntitiesManager;

      return Boolean(
        drawingEntitiesManager &&
        this.isPasteAllowedByMode(drawingEntitiesManager),
      );
    } catch (error) {
      KetcherLogger.error('BaseMode.ts::isPasteContentValid', error);
      return false;
    }
  }

  async pasteFromClipboard(clipboardData: ClipboardData): Promise<void> {
    this.hasPastedOnlyStaticObjects = false;
    let pasteOperations: Command | undefined;
    const editor = provideEditorInstance();
    const pastedString = await getStructStringFromClipboardData(clipboardData);
    if (!pastedString?.trim()) {
      return;
    }
    const format = identifyStructFormat(pastedString, true);
    pasteOperations =
      format === SupportedFormat.ket
        ? this.pasteKetFormatFragment(pastedString)
        : await this.pasteWithIndigoConversion(
            pastedString,
            editor.sequenceTypeEnterMode,
          );

    if (!pasteOperations || pasteOperations.operations.length === 0) {
      return;
    }

    editor.drawingEntitiesManager.detectBondsOverlappedByMonomers();
    editor.renderersContainer.update(pasteOperations);
    EditorHistory.getInstance(editor).update(pasteOperations);
    editor.events.mouseLeaveSequenceItem.dispatch();
    if (!this.hasPastedOnlyStaticObjects) {
      await this.scrollForView();
    }
  }

  pasteKetFormatFragment(pastedString: string): Command | undefined {
    const editor = provideEditorInstance();
    const ketSerializer = new KetSerializer();
    const deserialisedKet =
      ketSerializer.deserializeToDrawingEntities(pastedString);
    if (!deserialisedKet) {
      throw new Error('Error during parsing file');
    }
    const drawingEntitiesManager = deserialisedKet?.drawingEntitiesManager;

    if (
      !drawingEntitiesManager ||
      !this.isPasteAllowedByMode(drawingEntitiesManager)
    ) {
      return;
    }
    if (!this.isPasteAvailable(drawingEntitiesManager)) {
      editor.events.openErrorModal.dispatch({
        errorTitle: 'Error Message',
        errorMessage:
          'It is impossible to merge fragments. Attachment point to establish bonds are not available.',
      });
      return;
    }

    this.hasPastedOnlyStaticObjects =
      drawingEntitiesManager.hasOnlyStaticObjects;
    this.updateEntitiesPosition(drawingEntitiesManager);
    if (!this.hasPastedOnlyStaticObjects) {
      editor.calculateAndStoreNextAutochainPosition(drawingEntitiesManager);
    }

    const { command: modelChanges, mergedDrawingEntities } =
      drawingEntitiesManager.mergeInto(editor.drawingEntitiesManager);

    modelChanges.merge(
      this.applyAdditionalPasteOperations(mergedDrawingEntities),
    );

    return modelChanges;
  }

  async pasteWithIndigoConversion(
    pastedString: string,
    sequenceType: SequenceType,
  ): Promise<Command | undefined> {
    const editor = provideEditorInstance();
    const indigo = ketcherProvider.getKetcher(editor.ketcherId).indigo;
    try {
      const ketStruct = await indigo.convert(pastedString, {
        outputFormat: ChemicalMimeType.KET,
        sequenceType,
      });

      return this.pasteKetFormatFragment(ketStruct.struct);
    } catch (error) {
      const stringError = normalizeError(error).message;
      const errorMessage = 'Convert error! ' + stringError;

      this.unsupportedSymbolsError(errorMessage);

      return new Command();
    }
  }

  unsupportedSymbolsError(errorMessage: string): void {
    const editor = provideEditorInstance();
    editor.events.openErrorModal.dispatch({
      errorTitle: 'Error',
      errorMessage,
    });
  }

  public destroy(): void {
    // intentional no-op: default base implementation; subclasses override when behavior is needed
  }
}
