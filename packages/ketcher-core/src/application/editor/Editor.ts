import { drawnStructuresSelector } from 'application/editor/constants';
import {
  type CreateBondViaModalPayload,
  type Editor,
  EditorType,
  type RnaPresetComposition,
  type SelectLayoutModePayload,
} from 'application/editor/editor.types';
import {
  type IEditorEvents,
  editorEvents,
  hotkeysConfig,
  renderersEvents,
  resetEditorEvents,
} from 'application/editor/editorEvents';
import { MacromoleculesConverter } from 'application/editor/MacromoleculesConverter';
import { MonomerWizardCanvasOperation } from './operations/monomerCreation/MonomerWizardCanvasOperation';
import {
  DEFAULT_LAYOUT_MODE,
  CONTENT_LAYOUT_MODE,
} from 'application/editor/modes/types';
import type { BaseMode } from 'application/editor/modes/internal';
import { getModeConstructor } from 'application/editor/modes/modesRegistry';
import { toolsMap } from 'application/editor/tools';
import { PolymerBond as PolymerBondTool } from 'application/editor/tools/Bond';
import {
  type BaseTool,
  type IRnaLabeledPreset,
  type IRnaPreset,
  type Tool,
  type ToolConstructorInterface,
  type ToolEventHandlerName,
  isBaseTool,
} from 'application/editor/tools/Tool';
import {
  type IKetIdtAliases,
  type IKetMacromoleculesContent,
  type IKetMonomerGroupTemplate,
  KetMonomerGroupTemplateClass,
  KetTemplateType,
} from 'application/formatters/types/ket';
import { FlexModePolymerBondRenderer } from 'application/render/renderers/PolymerBondRenderer/FlexModePolymerBondRenderer';
import { SnakeModePolymerBondRenderer } from 'application/render/renderers/PolymerBondRenderer/SnakeModePolymerBondRenderer';
import type { RenderersManager } from 'application/render/renderers/RenderersManager';
import { getRenderedStructuresBbox } from 'application/render/renderers/utils';
import { BaseSequenceItemRenderer } from 'application/render/renderers/sequence/BaseSequenceItemRenderer';
import {
  type NodeSelection,
  type NodesSelection,
  SequenceRenderer,
} from 'application/render/renderers/sequence/SequenceRenderer';
import { ketcherProvider } from 'application/ketcherProvider';
import {
  type MonomerToAtomBond,
  type SubChainNode,
  ChainsCollection,
  Bond,
  MonomerMicromolecule,
  Phosphate,
  Struct,
  Sugar,
  Vec2,
} from 'domain/entities';
import { KetMonomerClass } from 'domain/constants/monomers';
import { SequenceType } from 'domain/entities/monomer-chains/types';
import { BaseMonomer } from 'domain/entities/BaseMonomer';
import { Command } from 'domain/entities/Command';
import {
  DrawingEntitiesManager,
  MONOMER_START_X_POSITION,
  MONOMER_START_Y_POSITION,
} from 'domain/entities/DrawingEntitiesManager';
import { getStructureBbox } from 'domain/entities/structureBbox';
import type { PolymerBond } from 'domain/entities/PolymerBond';
import {
  type AmbiguousMonomerType,
  type MonomerItemType,
  type MonomerOrAmbiguousType,
  AttachmentPointName,
} from 'domain/types';
import { DOMSubscription } from 'subscription';
import {
  type EditorLineLength,
  BILN_ALIAS_FORMAT_ERROR_MESSAGE,
  HELM_ALIAS_FORMAT_ERROR_MESSAGE,
  HELM_ALIAS_LENGTH_ERROR_MESSAGE,
  IDT_ALIAS_SLASH_ERROR_MESSAGE,
  IDT_ALIAS_LENGTH_ERROR_MESSAGE,
  MONOMER_GROUP_TEMPLATE_NAME_MAX_LENGTH,
  MONOMER_GROUP_TEMPLATE_NAME_MAX_LENGTH_ERROR_MESSAGE,
  MODIFICATION_TYPES_EMPTY_ERROR_MESSAGE,
  isValidBilnAlias,
  isValidHelmAlias,
  isValidHelmAliasLength,
  isValidIdtAlias,
  isValidModificationTypes,
  getTooLongIdtAliasEntries,
  getDisallowedModificationTypes,
  DISALLOWED_MODIFICATION_TYPE_ERROR_MESSAGE,
  initHotKeys,
  isEditableInputTarget,
  KetcherLogger,
  keyNorm,
  SettingsManager,
} from 'utilities';
import { type HistoryOperationType, EditorHistory } from './EditorHistory';
import { EditorHistoryAction } from './EditorHistoryAction';
import { Coordinates } from './shared/coordinates';
import ZoomTool from './tools/Zoom';
import { ViewModel } from 'application/render/view-model/ViewModel';
import { HandTool } from 'application/editor/tools/Hand';
import { HydrogenBond } from 'domain/entities/HydrogenBond';
import {
  type ToolName,
  MACROMOLECULES_BOND_TYPES,
} from 'application/editor/tools/types';
import { BaseMonomerRenderer } from 'application/render';
import {
  getEmptyMonomersLibraryJson,
  MonomerNameValidationErrorType,
  parseMonomersLibrary,
  validateMonomerName,
} from './helpers';
import { TransientDrawingView } from 'application/render/renderers/TransientView/TransientDrawingView';
import { SelectLayoutModeOperation } from 'application/editor/operations/polymerBond';
import { ReinitializeModeOperation } from 'application/editor/operations';
import { monomerFactory } from 'application/editor/operations/monomer/monomerFactory';
import {
  getAminoAcidsToModify,
  getMonomerUniqueKey,
  isAmbiguousMonomerLibraryItem,
  isLibraryItemRnaPreset,
} from 'domain/helpers/monomers';
import { LineLengthChangeOperation } from 'application/editor/operations/editor/LineLengthChangeOperation';
import {
  setEditorInstance,
  resetEditorInstance,
} from 'application/editor/editorSingleton';
import { SnakeLayoutCellWidth } from 'domain/constants';
import { blurActiveElement } from '../../utilities/dom';
import { provideEditorSettings } from 'application/editor/editorSettings';
import { debounce, isEqual } from 'lodash';
import type { D3SvgElementSelection } from 'application/render/types';
import type { EditorTheme } from 'domain/types/theme';
import type { ConvertData } from 'domain/services';
import { SelectBase } from 'application/editor/tools/select/SelectBase';
import {
  getKetRef,
  setMonomerGroupTemplatePrefix,
  getMonomerTemplateReferenceFromMonomerItem,
  setMonomerTemplatePrefix,
  KetSerializer,
} from 'domain/serializers';
import type { SequenceMode } from './modes/types/sequenceMode';
import type { DeepPartial } from 'types';
import {
  LibraryItemDragDropHandler,
  type IAutochainMonomerAddResult,
} from 'application/editor/libraryItemDragDrop';
import {
  prepareWizardPresetBuilderEdit,
  prepareRnaPresetLibraryUpdates,
  prepareRnaPresetLibraryConversion,
  readWizardPresetBuilderComponent,
  type RnaPresetLibraryUpdate,
  type RnaPresetLibraryMetadata,
  type RnaPresetLibraryUpdateContext,
} from './rnaPresetLibrary';
import {
  recognizeMacroRnaPreset,
  recognizeMicroRnaPreset,
  findMacroRnaPresetTargets,
  findMicroRnaPresetTargets,
} from './rnaPresetRecognition';

const SCROLL_SMOOTHNESS_IM_MS = 300;

const turnOnScrollAnimation = (
  canvas: D3SvgElementSelection<SVGGElement, void>,
) => {
  canvas.style('transition', `transform ${SCROLL_SMOOTHNESS_IM_MS}ms ease`);
};

export class MonomerLibraryConvertError extends Error {
  constructor(message: string, cause?: Error) {
    super(message, { cause });
    this.name = 'MonomerLibraryConvertError';
  }
}

const debouncedTurnOffScrollAnimation = debounce(
  (canvas: D3SvgElementSelection<SVGGElement, void>) => {
    canvas.style('transition', 'none');
  },
  SCROLL_SMOOTHNESS_IM_MS,
);

type CoreEditorTheme = DeepPartial<{ ketcher: EditorTheme }>;

interface ICoreEditorConstructorParams {
  ketcherId?: string;
  theme: CoreEditorTheme;
  canvas: SVGSVGElement;
  renderersContainer: RenderersManager;
  mode?: BaseMode;
}

interface ModifyAminoAcidsHandlerParams {
  monomers: BaseMonomer[];
  modificationType: string;
}

/**
Identifies the canvas monomers to swap out after a monomer wizard session,
and the library item to swap in. A monomer is identified by its class and
its code, the pair the user edits in the wizard's attributes panel.
*/
export interface MonomerInstanceReplacement {
  monomerClass: KetMonomerClass | undefined;
  symbol: string;
  newMonomerItem: MonomerItemType;
}

export const EditorClassName = 'Ketcher-polymer-editor-root';
export const KETCHER_MACROMOLECULES_ROOT_NODE_SELECTOR = `.${EditorClassName}`;
export const NATURAL_AMINO_ACID_MODIFICATION_TYPE = 'Natural amino acid';

/**
BILN aliases are supported only for peptide and CHEM monomers.
*/
const hasBilnAliasUniquenessScope = (
  monomerClass: KetMonomerClass | undefined,
) =>
  monomerClass === KetMonomerClass.AminoAcid ||
  monomerClass === KetMonomerClass.CHEM;

/**
A HELM alias is resolved within the polymer type it is written under, so it
only has to be unique there. Sugars, bases and phosphates share the RNA
polymer type and therefore one namespace; peptides and CHEM monomers each
have their own. An amino acid alias never collides with a base alias.
*/
const getHelmAliasUniquenessScope = (
  monomerClass: KetMonomerClass | undefined,
) => {
  switch (monomerClass) {
    case KetMonomerClass.AminoAcid: {
      return 'peptide';
    }
    case KetMonomerClass.Sugar:
    case KetMonomerClass.Base:
    case KetMonomerClass.Phosphate:
    case KetMonomerClass.RNA: {
      return 'rna';
    }
    case KetMonomerClass.CHEM: {
      return 'chem';
    }
    default: {
      // Unrecognised classes keep their own namespace rather than losing the check.
      return monomerClass;
    }
  }
};

let persistentMonomersLibrary: MonomerItemType[] = [];
let persistentMonomersLibraryParsedJson: IKetMacromoleculesContent | null =
  null;
// Template refs of monomers explicitly created via the Monomer Creation Wizard.
// Only refs in this set are eligible for deletion by the user.
// Populated by updateMonomersLibrary(…, …, isUserCreated=true) and replayed
// from localStorage updates tagged source:'wizard' (or legacy entries without
// a source tag, which are always from the wizard). API-added monomers —
// via ketcher.updateMonomersLibrary or ketcher.replaceMonomersLibrary — are
// never added here. See Editor.isUserMadeMonomer.
let persistentUserCreatedMonomerRefs: Set<string> = new Set();
const rnaPresetLibraryMetadata = new WeakMap<
  IKetMacromoleculesContent,
  RnaPresetLibraryMetadata
>();

// The RNA groups restored from the journal or confirmed by a successful write.
const persistedRnaPresetGroups = new Map<
  string,
  {
    group: IKetMonomerGroupTemplate;
    lineage: string;
  }
>();
const persistedRnaPresetAliasOwners = new Map<
  string,
  ReadonlyMap<string, string>
>();

function rememberPersistedRnaPreset(
  library: IKetMacromoleculesContent,
  metadata: RnaPresetLibraryMetadata | undefined,
  ref: string,
) {
  const group = library[ref];
  if (
    group?.type === KetTemplateType.MONOMER_GROUP_TEMPLATE &&
    group.class === KetMonomerGroupTemplateClass.RNA
  ) {
    const lineage = metadata?.lineages.get(ref) ?? ref;
    persistedRnaPresetGroups.set(ref, { group, lineage });
    const owners = metadata?.aliasOwners?.get(lineage);
    if (owners) persistedRnaPresetAliasOwners.set(lineage, owners);
  }
}

// A pristine copy of the bundled default library, captured the first time
// it is parsed from `monomers.ket` and before any stored/session edit is
// replayed on top of it. `_monomersLibrary` / `_monomersLibraryParsedJson`
// are mutated in place by `updateMonomersLibrary`, so this is the only
// surviving record of a monomer's original definition once it is edited.
// Never mutated after capture. See Editor.isEditedDefaultMonomer and
// Editor.revertMonomerToDefault.
let defaultMonomersLibrarySnapshot: MonomerItemType[] = [];
let defaultMonomersLibraryParsedJsonSnapshot: IKetMacromoleculesContent | null =
  null;

const isRnaPresetComponent = (
  template: IKetMacromoleculesContent[string] | undefined,
) =>
  template?.type === KetTemplateType.MONOMER_TEMPLATE ||
  template?.type === KetTemplateType.AMBIGUOUS_MONOMER_TEMPLATE;

const hasPersistedRnaPresetComponents = (
  componentRefs: readonly string[],
  updates: readonly string[],
) => {
  const persistedRefs = new Set<string>();
  const addComponents = (data: string | IKetMacromoleculesContent | null) => {
    const library: IKetMacromoleculesContent | null =
      typeof data === 'string' ? JSON.parse(data) : data;
    library?.root?.templates?.forEach(({ $ref }) => {
      if (isRnaPresetComponent(library[$ref])) persistedRefs.add($ref);
    });
  };

  addComponents(defaultMonomersLibraryParsedJsonSnapshot);
  for (const entry of updates) {
    const update = JSON.parse(entry);
    if (update.removedMonomerRef) {
      persistedRefs.delete(update.removedMonomerRef);
    } else if (update.presetUpdates) {
      for (const { data } of update.presetUpdates) addComponents(data);
    } else if (update.replacement) {
      persistedRefs.clear();
      addComponents(update.data);
    } else if (
      !update.editedMonomerRef ||
      update.presetContext ||
      update.editedMonomerRef.startsWith(setMonomerGroupTemplatePrefix(''))
    ) {
      // Ordinary edits keep the original monomer ref. Legacy preset contexts
      // and raw imports can introduce new component refs.
      addComponents(update.data || update);
    }
  }
  return componentRefs.every((ref) => persistedRefs.has(ref));
};

const findDefaultMonomerTemplateByRef = (
  ref: string,
): MonomerItemType | undefined =>
  defaultMonomersLibrarySnapshot.find(
    (item) =>
      !isAmbiguousMonomerLibraryItem(item) &&
      getMonomerTemplateReferenceFromMonomerItem(item) === ref,
  );

const loadDefaultMonomersData = async () =>
  (await import('./data/monomers.ket')).default;

export class CoreEditor {
  private _monomersLibraryParsedJson: IKetMacromoleculesContent =
    getEmptyMonomersLibraryJson();
  private _monomersLibrary: MonomerItemType[] = [];
  private defaultMonomersLibraryReady?: Promise<void>;
  private defaultMonomersLibraryInitialized = false;
  private pendingMonomerLibraryUpdates: Array<{
    data: string;
    editedMonomerRef?: string;
    isUserCreated?: boolean;
  }> = [];
  private libraryItemDragCancelled = false;
  /** Handles all drag-and-drop attachment-point logic for library items. */
  private dragDropHandler!: LibraryItemDragDropHandler;
  private tool?: Tool | BaseTool;
  private readonly previousModes: BaseMode[] = [];
  private readonly micromoleculesEditor: Editor;
  private monomerWizardMode?: BaseMode;
  private pendingMonomerWizardInstanceReplacement?: MonomerInstanceReplacement;
  private hotKeyEventHandler: (event: KeyboardEvent) => void = () => {};
  private copyEventHandler: (event: ClipboardEvent) => void = () => {};
  private pasteEventHandler: (event: ClipboardEvent) => void = () => {};
  private cutEventHandler: (event: ClipboardEvent) => void = () => {};
  private keydownEventHandler: (event: KeyboardEvent) => void = () => {};
  private contextMenuEventHandler: (event: MouseEvent) => void = () => {};
  private readonly cleanupsForDomEvents: Array<() => void> = [];
  private readonly handleVisibilityChange = (): void => {
    if (document.hidden) {
      this.cancelActiveDrag();
    }
  };
  private readonly handleWindowBlur = (): void => {
    this.cancelActiveDrag();
  };
  private readonly handleWindowResize = () => {
    this.resetCanvasOffset();
    this.resetKetcherRootElementOffset();
  };

  public events: IEditorEvents;
  public ketcherId?: string;

  public _type: EditorType;
  public renderersContainer: RenderersManager;
  public transientDrawingView: TransientDrawingView;
  public drawingEntitiesManager: DrawingEntitiesManager;
  public viewModel: ViewModel;
  public lastCursorPosition: Vec2 = new Vec2(0, 0);
  public lastCursorPositionOfCanvas: Vec2 = new Vec2(0, 0);
  public canvas: SVGSVGElement;
  public ketcherRootElement: HTMLDivElement | null;
  public drawnStructuresWrapperElement: SVGGElement;
  public canvasOffset: DOMRect = {
    width: 0,
    height: 0,
    x: 0,
    y: 0,
  } as DOMRect;

  public ketcherRootElementBoundingClientRect: DOMRect | undefined;

  public nextAutochainPosition?: Vec2 = undefined;

  public theme: CoreEditorTheme;
  public zoomTool: ZoomTool;

  public get selectedTool(): Tool | BaseTool | undefined {
    return this.tool;
  }

  public mode: BaseMode;
  public sequenceTypeEnterMode = SequenceType.RNA;
  // True while a macromolecules dialog is open, so the canvas does not react
  // to clipboard paste behind it (as in micro mode)
  private isModalOpen = false;

  public setIsModalOpen(isModalOpen: boolean) {
    this.isModalOpen = isModalOpen;
  }

  public get isMonomerWizardSessionActive() {
    return Boolean(this.monomerWizardMode);
  }

  constructor({
    ketcherId,
    theme,
    canvas,
    renderersContainer,
    mode,
  }: ICoreEditorConstructorParams) {
    const ketcher = ketcherProvider.getKetcher(ketcherId);

    this._type = EditorType.Micromolecules;
    this.ketcherId = ketcher?.id;
    this.theme = theme;
    this.canvas = canvas;
    this.ketcherRootElement = this.canvas?.closest<HTMLDivElement>(
      KETCHER_MACROMOLECULES_ROOT_NODE_SELECTOR,
    );
    this.drawnStructuresWrapperElement = canvas.querySelector(
      drawnStructuresSelector,
    ) as SVGGElement;
    this.mode = mode ?? new (getModeConstructor(DEFAULT_LAYOUT_MODE))();
    resetEditorEvents();
    this.events = editorEvents;
    KetSerializer.setMonomerFactory(monomerFactory);
    this.subscribeEvents();
    this.renderersContainer = renderersContainer;
    this.drawingEntitiesManager = new DrawingEntitiesManager();
    this.viewModel = new ViewModel();
    const editor = this;
    this.dragDropHandler = new LibraryItemDragDropHandler({
      get drawingEntitiesManager() {
        return editor.drawingEntitiesManager;
      },
      renderersContainer: this.renderersContainer,
      events: this.events,
      getCanvasOffset: () => this.canvasOffset,
      getKetcherRootRect: () => this.ketcherRootElementBoundingClientRect,
      getModeName: () => this.mode.modeName,
      getEditor: () => this,
      getTransientDrawingView: () => this.transientDrawingView,
      placeItemOnCanvas: (item, position) =>
        this.placeItemOnCanvasForHandler(item, position),
      calculateAndStoreNextAutochainPosition: (lastMonomer) =>
        this.calculateAndStoreNextAutochainPosition(lastMonomer),
    });
    this.dragDropHandler.subscribe();
    this.domEventSetup();
    this.setupContextMenuEvents();
    this.setupKeyboardEvents();
    this.setupHotKeysEvents();
    this.setupCopyPasteEvent();
    this.resetCanvasOffset();
    this.resetKetcherRootElementOffset();
    this.zoomTool = ZoomTool.initInstance(this.drawingEntitiesManager);
    this.transientDrawingView = new TransientDrawingView();
    setEditorInstance(this);
    this.micromoleculesEditor = ketcher?.editor;
    this.initializeGlobalEventListeners();
  }

  private resetCanvasOffset() {
    this.canvasOffset = this.canvas.getBoundingClientRect();
  }

  private resetKetcherRootElementOffset() {
    this.ketcherRootElementBoundingClientRect =
      this.ketcherRootElement?.getBoundingClientRect();
  }

  private initializeGlobalEventListeners(): void {
    document.addEventListener('visibilitychange', this.handleVisibilityChange);
    window.addEventListener('blur', this.handleWindowBlur);
    window.addEventListener('resize', this.handleWindowResize);
  }

  private cancelActiveDrag(): void {
    if (this.tool instanceof SelectBase && this.tool.mode !== 'standby') {
      this.tool.stopMovement();
    }
  }

  private clearSelectionAfterCopy(): void {
    const hasSelectedEntities =
      this.drawingEntitiesManager.selectedEntitiesArr.length > 0;

    if (!hasSelectedEntities) {
      return;
    }

    const modelChanges =
      this.drawingEntitiesManager.unselectAllDrawingEntities();

    this.renderersContainer.update(modelChanges);
  }

  public clearMonomersLibrary() {
    this._monomersLibrary = [];
    this._monomersLibraryParsedJson = getEmptyMonomersLibraryJson();
  }

  public async initializeMonomersLibraryFromKetcher(
    monomersLibraryUpdate?: string | JSON,
    monomersLibraryReplace?: string | JSON,
    onError?: (err: unknown) => void,
  ): Promise<void> {
    const monomersLibraryUpdateData =
      monomersLibraryUpdate || monomersLibraryReplace;
    if (!monomersLibraryUpdateData) {
      return;
    }

    await this.ensureDefaultMonomersLibraryLoaded();

    try {
      const ketcher = ketcherProvider.getKetcher(this.ketcherId);
      if (monomersLibraryReplace) {
        this.clearMonomersLibrary();
      }
      const monomersLibraryUpdateInKetFormat =
        await ketcher.ensureMonomersLibraryDataInKetFormat(
          monomersLibraryUpdateData,
        );
      this.updateMonomersLibrary(monomersLibraryUpdateInKetFormat);
    } catch (error) {
      KetcherLogger.error(
        'Editor::initializeMonomersLibraryFromKetcher failed:',
        error,
      );

      let errorMessage: string;
      if (error instanceof Error) {
        errorMessage = error.message;
      } else if (typeof error === 'string') {
        errorMessage = error;
      } else {
        errorMessage = 'Failed to load monomers library';
      }

      const errorTitle =
        error instanceof MonomerLibraryConvertError
          ? 'Monomer library conversion failed'
          : 'Monomer library update failed';

      this.events.openErrorModal.dispatch({
        errorMessage,
        errorTitle,
      });
      onError?.(error);
    }
  }

  /**
  The default monomers library is a lazily loaded code-split chunk (dynamic
  import()). Readers that use it synchronously (e.g. KET serializer
  enrichment) must await this at an async boundary first. Idempotent: the
  load runs at most once per editor. A failed load is logged and not retried,
  so the library may still be empty after the await.
  */
  public async ensureDefaultMonomersLibraryLoaded(): Promise<void> {
    if (!this.defaultMonomersLibraryReady) {
      this.defaultMonomersLibraryReady = this.initializeMonomersLibrary();
    }

    await this.defaultMonomersLibraryReady;
  }

  private async initializeMonomersLibrary(): Promise<void> {
    const loadResult = await this.loadDefaultMonomersLibrary();

    // Set before applying stored updates so they are not queued as pending.
    this.defaultMonomersLibraryInitialized = true;

    // A cached library already contains the stored updates.
    if (loadResult !== 'cached') {
      try {
        this.applyStoredMonomerLibraryUpdates();
        // Cache only a complete library, so that after a failed load the next
        // editor retries the defaults.
        if (loadResult === 'loaded') {
          persistentMonomersLibrary = this._monomersLibrary;
          persistentMonomersLibraryParsedJson = this._monomersLibraryParsedJson;
        }
      } catch (error) {
        KetcherLogger.error(
          'Editor::initializeMonomersLibrary failed to apply stored updates:',
          error,
        );
      }
    }

    // Preserve direct caller updates even when the default chunk failed to load.
    this.replayPendingMonomerLibraryUpdates();

    this.events.updateMonomersLibrary.dispatch();
  }

  /**
  Installs the default library. On failure the library is left empty and an
  error modal opens.
  */
  private async loadDefaultMonomersLibrary(): Promise<
    'loaded' | 'cached' | 'failed'
  > {
    try {
      const monomersDataRaw = await loadDefaultMonomersData();
      const result = this.setMonomersLibrary(monomersDataRaw);
      // Only a fresh parse holds the untouched defaults; a 'cached' result
      // reuses a previous editor's already-edited library, which is not a
      // snapshot source. Capture once — this never runs again afterward.
      if (result === 'loaded') {
        defaultMonomersLibrarySnapshot = [...this._monomersLibrary];
        defaultMonomersLibraryParsedJsonSnapshot = {
          ...this._monomersLibraryParsedJson,
          root: {
            ...this._monomersLibraryParsedJson.root,
            templates: [...this._monomersLibraryParsedJson.root.templates],
          },
        } as IKetMacromoleculesContent;
      }
      return result;
    } catch (error) {
      KetcherLogger.error('Editor::loadDefaultMonomersLibrary failed:', error);
      this.clearMonomersLibrary();
      this.events.openErrorModal.dispatch({
        errorMessage: 'Failed to load default monomers library',
        errorTitle: 'Monomer library load failed',
      });
      return 'failed';
    }
  }

  private replayPendingMonomerLibraryUpdates() {
    const pendingUpdates = this.pendingMonomerLibraryUpdates;
    this.pendingMonomerLibraryUpdates = [];
    for (const { data, editedMonomerRef, isUserCreated } of pendingUpdates) {
      this.updateMonomersLibrary(data, editedMonomerRef, isUserCreated);
    }
  }

  private setMonomersLibrary(monomersDataRaw: string): 'loaded' | 'cached' {
    if (
      persistentMonomersLibraryParsedJson !== null &&
      persistentMonomersLibrary.length > 0
    ) {
      this._monomersLibrary = persistentMonomersLibrary;
      this._monomersLibraryParsedJson = persistentMonomersLibraryParsedJson;
      return 'cached';
    }

    const { monomersLibraryParsedJson, monomersLibrary } =
      parseMonomersLibrary(monomersDataRaw);
    this._monomersLibrary = monomersLibrary;
    this._monomersLibraryParsedJson = monomersLibraryParsedJson;
    return 'loaded';
  }

  private applyStoredMonomerLibraryUpdates() {
    const storedMonomerLibraryUpdates = SettingsManager.monomerLibraryUpdates;
    storedMonomerLibraryUpdates.forEach((update) => {
      const parsedUpdate = JSON.parse(update);

      if (parsedUpdate.removedMonomerRef) {
        const ref = parsedUpdate.removedMonomerRef;
        const monomer = this._monomersLibrary.find(
          (item) =>
            !isAmbiguousMonomerLibraryItem(item) &&
            getMonomerTemplateReferenceFromMonomerItem(item) === ref,
        );
        if (monomer) {
          this.removeMonomerFromLibrary(monomer, false);
        } else if (
          this._monomersLibraryParsedJson?.[ref]?.type ===
          KetTemplateType.MONOMER_GROUP_TEMPLATE
        ) {
          // `removedMonomerRef` is reused for preset removal (see
          // `removePresetFromLibrary`) since both are persisted the same way.
          this.removePresetFromLibrary(ref, false);
        }
      } else if (parsedUpdate.presetUpdates) {
        try {
          this.applyRnaPresetLibraryUpdates(
            parsedUpdate.presetUpdates,
            'journal',
          );
        } catch (error) {
          console.warn('Unable to restore a saved RNA preset', error);
        }
      } else if (
        parsedUpdate.editedMonomerRef?.startsWith(
          setMonomerGroupTemplatePrefix(''),
        )
      ) {
        const ref = parsedUpdate.editedMonomerRef;
        try {
          const library: IKetMacromoleculesContent = JSON.parse(
            parsedUpdate.data,
          );
          const group = library[ref];
          if (group?.type === KetTemplateType.MONOMER_GROUP_TEMPLATE) {
            this.replaceWizardRnaPreset(ref, group, {
              phase: 'journal',
              component: readWizardPresetBuilderComponent(library, ref),
            });
          }
        } catch (error) {
          console.warn('Unable to restore an edited RNA preset', error);
        }
      } else if (parsedUpdate.replacement) {
        this.clearMonomersLibrary();
        this.updateMonomersLibrary(parsedUpdate.data, undefined, true);
      } else {
        // Every entry in localStorage was placed there by user action
        // (MCW create/edit, or ketcher.updateMonomersLibrary with shouldPersist).
        this.updateMonomersLibrary(
          parsedUpdate.data || update,
          parsedUpdate.editedMonomerRef,
          true,
          parsedUpdate.presetContext,
        );
      }
    });
    const library = this._monomersLibraryParsedJson;
    const metadata = rnaPresetLibraryMetadata.get(library);
    persistedRnaPresetGroups.clear();
    persistedRnaPresetAliasOwners.clear();
    library.root.templates.forEach(({ $ref }) => {
      rememberPersistedRnaPreset(library, metadata, $ref);
    });
    SettingsManager.appliedMonomerLibraryUpdates = storedMonomerLibraryUpdates;
  }

  /**
  Upserts the provided monomer definitions into the in-memory library.
  Invalid items are reported via `KetcherLogger` and skipped; valid items
  from the same payload are still committed.
  A preset context appends one validated, immutable preset version. Its
  component definitions remain outside the standalone monomer index.
  */
  public updateMonomersLibrary(
    monomersDataRaw: string | JSON,
    editedMonomerRef?: string,
    isUserCreated?: boolean,
    presetContext?: RnaPresetLibraryUpdateContext,
  ): void {
    if (presetContext) {
      this.updateRnaPresetLibrary([{ data: monomersDataRaw, presetContext }]);
      return;
    }
    // The library starts empty before defaults are loaded, so synchronous
    // consumers can update it immediately.
    const monomersLibraryParsedJson = this._monomersLibraryParsedJson;

    const {
      monomersLibraryParsedJson: newMonomersLibraryChunkParsedJson,
      monomersLibrary: newMonomersLibraryChunk,
    } = parseMonomersLibrary(monomersDataRaw);
    const presetMetadata = rnaPresetLibraryMetadata.get(
      monomersLibraryParsedJson,
    );
    const isEditedMonomer = (monomer: MonomerItemType) =>
      !isAmbiguousMonomerLibraryItem(monomer) &&
      getMonomerTemplateReferenceFromMonomerItem(monomer) === editedMonomerRef;
    const editedMonomer = editedMonomerRef
      ? this._monomersLibrary.find(isEditedMonomer)
      : undefined;
    if (
      editedMonomerRef &&
      (!editedMonomer || newMonomersLibraryChunk.length !== 1)
    ) {
      throw new Error(
        'The original monomer is no longer available for editing.',
      );
    }
    const reportValidationError = (name: string, reason: string) => {
      KetcherLogger.error(
        'Editor::updateMonomersLibrary',
        `${name}: ${reason}`,
      );
    };

    const areSameMonomers = (
      firstMonomer?: MonomerItemType,
      secondMonomer?: MonomerItemType,
    ) => {
      return !firstMonomer?.props || !secondMonomer?.props
        ? false
        : firstMonomer.props.MonomerName === secondMonomer.props.MonomerName &&
            firstMonomer.props.MonomerClass ===
              secondMonomer.props.MonomerClass &&
            firstMonomer.props.hidden === secondMonomer.props.hidden;
    };
    const getIdtAliasesList = (idtAliases?: IKetIdtAliases): string[] => {
      const base = idtAliases?.base;
      const mods = idtAliases?.modifications;
      return [base, mods?.internal, mods?.endpoint3, mods?.endpoint5].filter(
        (v): v is string => typeof v === 'string' && v.length > 0,
      );
    };
    const getIdtModificationAliases = (monomer?: MonomerItemType): string[] =>
      getIdtAliasesList(monomer?.props?.idtAliases);

    const formatIdtAliasDetails = (idtAliases?: IKetIdtAliases): string[] =>
      [
        idtAliases?.base ? `IDT base alias "${idtAliases.base}"` : undefined,
        idtAliases?.modifications?.endpoint3
          ? `IDT 3' alias "${idtAliases.modifications.endpoint3}"`
          : undefined,
        idtAliases?.modifications?.endpoint5
          ? `IDT 5' alias "${idtAliases.modifications.endpoint5}"`
          : undefined,
        idtAliases?.modifications?.internal
          ? `IDT internal alias "${idtAliases.modifications.internal}"`
          : undefined,
      ].filter(Boolean) as string[];

    const formatAliasDetails = (monomer: MonomerItemType) =>
      [
        monomer.props?.aliasHELM
          ? `HELM alias "${monomer.props.aliasHELM}"`
          : undefined,
        monomer.props?.aliasBILN
          ? `BILN alias "${monomer.props.aliasBILN}"`
          : undefined,
        ...formatIdtAliasDetails(monomer.props?.idtAliases),
      ]
        .filter(Boolean)
        .join(', ');

    const getCollisionErrorMessage = (
      incoming: MonomerItemType,
      conflicting: MonomerItemType,
      aliasDetails: string,
    ): string => {
      const detail = aliasDetails ? ` (${aliasDetails})` : '';
      const isHelmCollision =
        Boolean(incoming.props?.aliasHELM) &&
        conflicting.props?.aliasHELM === incoming.props?.aliasHELM;
      const isBilnCollision =
        Boolean(incoming.props?.aliasBILN) &&
        conflicting.props?.aliasBILN === incoming.props?.aliasBILN;
      return isHelmCollision || isBilnCollision
        ? `Alias collision detected${detail}.`
        : `Duplicate IDT aliases detected${detail}. IDT aliases for 5', 3', internal and base positions must be unique.`;
    };

    // handle monomer templates
    newMonomersLibraryChunk.forEach((newMonomer) => {
      if (
        !isAmbiguousMonomerLibraryItem(newMonomer) &&
        presetMetadata?.componentOwners.has(
          getMonomerTemplateReferenceFromMonomerItem(newMonomer),
        )
      ) {
        reportValidationError(
          newMonomer.props.MonomerName,
          'A preset-owned component cannot be overwritten by a monomer library update.',
        );
        return;
      }
      // Validate modificationTypes format (empty/whitespace-only not allowed)
      if (!isValidModificationTypes(newMonomer.props?.modificationTypes)) {
        reportValidationError(
          newMonomer.props.MonomerName,
          `Monomer definition contains invalid modificationTypes value. ${MODIFICATION_TYPES_EMPTY_ERROR_MESSAGE}`,
        );
        return;
      }

      const disallowedModificationTypes = getDisallowedModificationTypes(
        newMonomer.props?.modificationTypes,
      );
      if (disallowedModificationTypes.length > 0) {
        reportValidationError(
          newMonomer.props.MonomerName,
          `${DISALLOWED_MODIFICATION_TYPE_ERROR_MESSAGE} Offending modification type(s): ${disallowedModificationTypes.join(
            ', ',
          )}.`,
        );
        return;
      }

      const hasNewMonomerBilnAliasUniquenessScope = hasBilnAliasUniquenessScope(
        newMonomer.props?.MonomerClass,
      );
      const newMonomerHelmAliasUniquenessScope = getHelmAliasUniquenessScope(
        newMonomer.props?.MonomerClass,
      );
      if (
        newMonomer.props?.aliasHELM &&
        !isValidHelmAlias(newMonomer.props.aliasHELM)
      ) {
        reportValidationError(
          newMonomer.props.MonomerName,
          `${HELM_ALIAS_FORMAT_ERROR_MESSAGE}`,
        );
        return;
      }
      if (
        newMonomer.props?.aliasBILN &&
        !isValidBilnAlias(newMonomer.props.aliasBILN)
      ) {
        reportValidationError(
          newMonomer.props.MonomerName,
          `${BILN_ALIAS_FORMAT_ERROR_MESSAGE}`,
        );
        return;
      }

      if (
        newMonomer.props?.aliasHELM &&
        !isValidHelmAliasLength(newMonomer.props.aliasHELM)
      ) {
        reportValidationError(
          newMonomer.props.MonomerName,
          `${HELM_ALIAS_LENGTH_ERROR_MESSAGE}`,
        );
        return;
      }

      const newMonomerModificationAliases =
        getIdtModificationAliases(newMonomer);
      const originalModificationAliases = editedMonomer
        ? getIdtModificationAliases(editedMonomer)
        : [];
      const hasOriginalSymbol =
        editedMonomer?.props.MonomerName === newMonomer.props.MonomerName &&
        editedMonomer?.props.MonomerClass === newMonomer.props.MonomerClass;
      // Bundled entries can share aliases; unchanged aliases are not new collisions.
      const hasChangedHelmAlias =
        editedMonomer?.props.aliasHELM !== newMonomer.props.aliasHELM;
      const hasChangedBilnAlias =
        editedMonomer?.props.aliasBILN !== newMonomer.props.aliasBILN;

      const conflictingMonomer = this._monomersLibrary.find((monomer) => {
        if (
          editedMonomerRef
            ? isEditedMonomer(monomer)
            : areSameMonomers(monomer, newMonomer)
        ) {
          return false;
        }

        const existingMonomerModificationAliases =
          getIdtModificationAliases(monomer);

        return (
          (Boolean(editedMonomerRef) &&
            !hasOriginalSymbol &&
            areSameMonomers(monomer, newMonomer)) ||
          (Boolean(editedMonomerRef) &&
            monomer.props?.MonomerClass === newMonomer.props.MonomerClass &&
            ((!hasOriginalSymbol &&
              monomer.props.aliasHELM === newMonomer.props.MonomerName) ||
              (hasChangedHelmAlias &&
                monomer.props.MonomerName === newMonomer.props.aliasHELM))) ||
          (Boolean(newMonomer.props?.aliasHELM) &&
            hasChangedHelmAlias &&
            getHelmAliasUniquenessScope(monomer.props?.MonomerClass) ===
              newMonomerHelmAliasUniquenessScope &&
            monomer.props?.aliasHELM === newMonomer.props?.aliasHELM) ||
          (hasNewMonomerBilnAliasUniquenessScope &&
            Boolean(newMonomer.props?.aliasBILN) &&
            hasChangedBilnAlias &&
            hasBilnAliasUniquenessScope(monomer.props?.MonomerClass) &&
            monomer.props?.aliasBILN === newMonomer.props?.aliasBILN) ||
          newMonomerModificationAliases.some(
            (alias) =>
              !originalModificationAliases.includes(alias) &&
              existingMonomerModificationAliases.includes(alias),
          )
        );
      });

      if (conflictingMonomer) {
        reportValidationError(
          newMonomer.props.MonomerName,
          getCollisionErrorMessage(
            newMonomer,
            conflictingMonomer,
            formatAliasDetails(newMonomer),
          ),
        );
        return;
      }

      // Validate base IDT alias is present when idtAliases is defined
      if (newMonomer.props?.idtAliases && !newMonomer.props.idtAliases.base) {
        reportValidationError(
          newMonomer.props.MonomerName,
          `Base IDT alias is required when idtAliases is defined.`,
        );
        return;
      }

      // Validate that slashes in IDT aliases only appear at first/last position
      if (newMonomer.props?.idtAliases) {
        const { base, modifications } = newMonomer.props.idtAliases;
        const aliasesToValidate = [
          base,
          modifications?.endpoint3,
          modifications?.endpoint5,
          modifications?.internal,
        ].filter(Boolean) as string[];

        const hasInvalidSlash = aliasesToValidate.some(
          (alias) => !isValidIdtAlias(alias),
        );

        if (hasInvalidSlash) {
          reportValidationError(
            newMonomer.props.MonomerName,
            `${IDT_ALIAS_SLASH_ERROR_MESSAGE} The monomer was not added to the library.`,
          );
          return;
        }

        const tooLongEntries = getTooLongIdtAliasEntries(
          newMonomer.props.idtAliases,
        );

        if (tooLongEntries.length > 0) {
          const offenders = tooLongEntries
            .map(({ alias: field, value }) => `${field}="${value}"`)
            .join(', ');
          reportValidationError(
            newMonomer.props.MonomerName,
            `${IDT_ALIAS_LENGTH_ERROR_MESSAGE} Offending field(s): ${offenders}.`,
          );
          return;
        }
      }

      const existingMonomerIndex = this._monomersLibrary.findIndex((monomer) =>
        editedMonomerRef
          ? isEditedMonomer(monomer)
          : areSameMonomers(monomer, newMonomer),
      );

      const newMonomerTemplateRef =
        getMonomerTemplateReferenceFromMonomerItem(newMonomer);

      if (existingMonomerIndex === -1) {
        this._monomersLibrary.push(newMonomer);

        monomersLibraryParsedJson.root.templates.push(
          getKetRef(newMonomerTemplateRef),
        );
        monomersLibraryParsedJson[newMonomerTemplateRef] =
          newMonomersLibraryChunkParsedJson[newMonomerTemplateRef];
        if (isUserCreated) {
          persistentUserCreatedMonomerRefs.add(newMonomerTemplateRef);
        }
      } else {
        const existingMonomerTemplateRef =
          getMonomerTemplateReferenceFromMonomerItem(
            this._monomersLibrary[existingMonomerIndex],
          );

        const existingMonomerReferenceIndex =
          monomersLibraryParsedJson.root.templates.findIndex(
            (template) => template.$ref === existingMonomerTemplateRef,
          );
        if (existingMonomerReferenceIndex === -1) {
          // This case should never happen because if we have a monomer in the library it should have a reference in the parsed JSON
          KetcherLogger.error(
            'Editor::updateMonomersLibrary: A ref is missing for a monomer in library',
            existingMonomerTemplateRef,
          );
        } else {
          const existingMonomer = this._monomersLibrary[existingMonomerIndex];
          const { id } = existingMonomer.props;
          const existingMonomerId = id ?? getMonomerUniqueKey(existingMonomer);
          this._monomersLibrary[existingMonomerIndex] = newMonomer;
          this._monomersLibrary[existingMonomerIndex].props.id =
            existingMonomerId;

          monomersLibraryParsedJson[existingMonomerTemplateRef] = {
            ...newMonomersLibraryChunkParsedJson[newMonomerTemplateRef],
            id: existingMonomerId,
          };
        }
      }
    });

    // handle monomer group templates
    newMonomersLibraryChunkParsedJson.root.templates.forEach((templateRef) => {
      const templateDefinition =
        newMonomersLibraryChunkParsedJson[templateRef.$ref];

      if (templateDefinition.type !== KetTemplateType.MONOMER_GROUP_TEMPLATE) {
        return;
      }

      if (
        presetMetadata?.lineages.has(templateRef.$ref) ||
        templateDefinition.templates?.some(({ $ref }) =>
          presetMetadata?.componentOwners.has($ref),
        )
      ) {
        reportValidationError(
          templateDefinition.name,
          'A preset version cannot be overwritten by a monomer library update.',
        );
        return;
      }

      if (templateDefinition.class !== KetMonomerGroupTemplateClass.RNA) {
        reportValidationError(
          templateRef.$ref,
          `Monomer group template class must be "${KetMonomerGroupTemplateClass.RNA}". The template was not added to the library.`,
        );
        return;
      }

      const monomerNameValidationResult = validateMonomerName(
        templateDefinition.name,
      );

      if (!monomerNameValidationResult.isValid) {
        switch (monomerNameValidationResult.error) {
          case MonomerNameValidationErrorType.Empty: {
            reportValidationError(
              templateRef.$ref,
              `Monomer group template name cannot be empty or whitespace. The template was not added to the library.`,
            );
            return;
          }
          case MonomerNameValidationErrorType.TooLong: {
            const truncatedTemplateName = `${templateDefinition.name.slice(
              0,
              MONOMER_GROUP_TEMPLATE_NAME_MAX_LENGTH,
            )}...`;
            KetcherLogger.error(
              `Editor::updateMonomersLibrary: Load of monomer group template "${truncatedTemplateName}" (length: ${templateDefinition.name.length}, template: ${templateRef.$ref}) has failed. ${MONOMER_GROUP_TEMPLATE_NAME_MAX_LENGTH_ERROR_MESSAGE} The template was not added to the library.`,
            );
            return;
          }
          case MonomerNameValidationErrorType.InvalidCharacters: {
            KetcherLogger.error(
              `Editor::updateMonomersLibrary: Load of monomer group template "${templateDefinition.name}" (template: ${templateRef.$ref}) has failed. Monomer group template name must consist only of letters, numbers, hyphens, underscores and asterisks. The template was not added to the library.`,
            );
            return;
          }
        }
      }

      const newTemplateIdtAliases = getIdtAliasesList(
        templateDefinition.idtAliases,
      );

      if (newTemplateIdtAliases.length > 0) {
        const conflictingMonomer = this._monomersLibrary.find((monomer) =>
          getIdtModificationAliases(monomer).some((alias) =>
            newTemplateIdtAliases.includes(alias),
          ),
        );

        const conflictingTemplateRef =
          monomersLibraryParsedJson.root.templates.find(
            (existingTemplateRef) => {
              if (existingTemplateRef.$ref === templateRef.$ref) {
                return false;
              }

              const existingTemplate =
                monomersLibraryParsedJson[existingTemplateRef.$ref];

              return (existingTemplate as IKetMonomerGroupTemplate)?.type ===
                KetTemplateType.MONOMER_GROUP_TEMPLATE
                ? getIdtAliasesList(
                    (existingTemplate as IKetMonomerGroupTemplate).idtAliases,
                  ).some((alias) => newTemplateIdtAliases.includes(alias))
                : false;
            },
          );

        if (conflictingMonomer || conflictingTemplateRef) {
          const detail = formatIdtAliasDetails(
            templateDefinition.idtAliases,
          ).join(', ');
          reportValidationError(
            templateDefinition.name,
            `Duplicate IDT aliases detected${
              detail ? ` (${detail})` : ''
            }. IDT aliases for 5', 3', internal and base positions must be unique.`,
          );
          return;
        }
      }

      monomersLibraryParsedJson[templateRef.$ref] = templateDefinition;
      if (
        !monomersLibraryParsedJson.root.templates.find(
          (existingTemplateRef) =>
            existingTemplateRef.$ref === templateRef.$ref,
        )
      ) {
        monomersLibraryParsedJson.root.templates.push(templateRef);
      }
    });

    if (!this.defaultMonomersLibraryInitialized) {
      // Keep synchronous writes visible immediately, then replay them in order
      // after deferred defaults (and persisted updates) have been installed.
      this.pendingMonomerLibraryUpdates.push({
        data:
          typeof monomersDataRaw === 'string'
            ? monomersDataRaw
            : JSON.stringify(monomersDataRaw),
        editedMonomerRef,
        isUserCreated,
      });
    }

    this.events.updateMonomersLibrary.dispatch();
  }

  /** Records the RNA groups installed by a persisted public library update. */
  public rememberPersistedRnaPresetGroups(update: string): void {
    const incoming: IKetMacromoleculesContent = JSON.parse(update);
    const library = this._monomersLibraryParsedJson;
    const metadata = rnaPresetLibraryMetadata.get(library);
    incoming.root.templates.forEach(({ $ref }) => {
      if (
        incoming[$ref]?.type === KetTemplateType.MONOMER_GROUP_TEMPLATE &&
        isEqual(library[$ref], incoming[$ref])
      ) {
        rememberPersistedRnaPreset(library, metadata, $ref);
      }
    });
  }

  /** Appends a complete preset save after validation and its scoped persistence. */
  public updateRnaPresetLibrary(
    updates: readonly RnaPresetLibraryUpdate[],
    persist?: () => void,
  ): void {
    this.applyRnaPresetLibraryUpdates(updates, 'live', persist);
  }

  /** Applies a Builder edit to a group that was saved by the wizard. */
  public updateWizardRnaPresetFromBuilder(
    preset: IRnaLabeledPreset,
    cachedPresets: readonly IRnaLabeledPreset[] = [],
  ): IKetMonomerGroupTemplate {
    if (!preset.id || !preset.name) {
      throw new Error('The original RNA preset is no longer available.');
    }
    return this.replaceWizardRnaPreset(
      setMonomerGroupTemplatePrefix(preset.id),
      { ...preset, name: preset.name },
      { phase: 'live', cachedPresets },
    );
  }

  private replaceWizardRnaPreset(
    ref: string,
    edit: Pick<IKetMonomerGroupTemplate, 'name' | 'templates' | 'connections'>,
    change:
      | { phase: 'live'; cachedPresets: readonly IRnaLabeledPreset[] }
      | {
          phase: 'journal';
          component: ReturnType<typeof readWizardPresetBuilderComponent>;
        },
  ): IKetMonomerGroupTemplate {
    const library = this._monomersLibraryParsedJson;
    const metadata = rnaPresetLibraryMetadata.get(library);
    const group = library[ref];
    if (
      group?.type !== KetTemplateType.MONOMER_GROUP_TEMPLATE ||
      !metadata?.lineages.has(ref)
    ) {
      throw new Error('The original RNA preset is no longer available.');
    }
    if (
      !edit.name ||
      (edit.name !== group.name && this.checkIfPresetCodeExists(edit.name))
    ) {
      throw new Error('An RNA preset with this code already exists.');
    }
    const edited = {
      ...group,
      name: edit.name,
      templates: edit.templates,
      connections: edit.connections,
    };
    const { group: replacement, component } =
      change.phase === 'live'
        ? prepareWizardPresetBuilderEdit(
            library,
            group,
            edited,
            metadata.componentOwners,
            change.cachedPresets,
          )
        : { group: edited, component: change.component };
    if (
      component &&
      (library[component.ref] ||
        !replacement.templates.some(({ $ref }) => $ref === component.ref))
    ) {
      throw new Error('The saved RNA preset has an invalid sugar component.');
    }
    if (
      replacement.templates.some(
        ({ $ref }) =>
          $ref !== component?.ref && !isRnaPresetComponent(library[$ref]),
      )
    ) {
      throw new Error('An RNA preset component is no longer available.');
    }
    if (isEqual(group, replacement)) return group;

    const persistedPreset = persistedRnaPresetGroups.get(ref);
    const shouldPersist =
      change.phase === 'live' &&
      SettingsManager.persistMonomerLibraryUpdates &&
      persistedPreset !== undefined;
    if (shouldPersist) {
      if (library !== persistentMonomersLibraryParsedJson) {
        throw new Error(
          'The monomer library changed while the RNA preset was being saved. Reload the editor and try again.',
        );
      }

      // These edits can revisit a previous definition, so every change must
      // keep its chronological position in the journal.
      const updates = SettingsManager.monomerLibraryUpdates;
      SettingsManager.assertMonomerLibraryJournalCurrent(updates);
      // The shared live library can also contain session-only API updates.
      const addedComponentRefs = replacement.templates
        .filter(
          ({ $ref }) =>
            $ref !== component?.ref &&
            !persistedPreset.group.templates.some(
              (template) => template.$ref === $ref,
            ),
        )
        .map(({ $ref }) => $ref);
      if (
        addedComponentRefs.length &&
        !hasPersistedRnaPresetComponents(addedComponentRefs, updates)
      ) {
        throw new Error(
          'An RNA preset component is only available in this session.',
        );
      }
      const data = JSON.stringify({
        root: {
          templates: [
            getKetRef(ref),
            ...(component ? [getKetRef(component.ref)] : []),
          ],
        },
        [ref]: replacement,
        ...(component ? { [component.ref]: component.template } : {}),
      });
      const nextUpdates = [
        ...updates,
        JSON.stringify({ data, editedMonomerRef: ref }),
      ];
      const isApplied = isEqual(
        updates,
        SettingsManager.appliedMonomerLibraryUpdates,
      );
      SettingsManager.monomerLibraryUpdates = nextUpdates;
      if (isApplied) SettingsManager.appliedMonomerLibraryUpdates = nextUpdates;
    }

    if (component) {
      library[component.ref] = component.template;
      library.root.templates.push(getKetRef(component.ref));
      metadata.componentOwners.add(component.ref);
    }
    library[ref] = replacement;
    if (shouldPersist) {
      rememberPersistedRnaPreset(library, metadata, ref);
    }
    this.events.updateMonomersLibrary.dispatch();
    return replacement;
  }

  private applyRnaPresetLibraryUpdates(
    updates: readonly RnaPresetLibraryUpdate[],
    phase: 'live' | 'journal',
    persist?: () => void,
  ): void {
    const library = this._monomersLibraryParsedJson;
    if (updates.length === 0) {
      throw new Error('The RNA preset save contains no updates.');
    }
    const parsedUpdates = updates.map(({ data, presetContext }) => ({
      library: parseMonomersLibrary(data).monomersLibraryParsedJson,
      context: presetContext,
    }));
    const metadata = rnaPresetLibraryMetadata.get(library);
    const prepare = (
      current: IKetMacromoleculesContent,
      currentMetadata: RnaPresetLibraryMetadata | undefined,
      monomers = this._monomersLibrary,
      validationPhase = phase,
    ) =>
      prepareRnaPresetLibraryUpdates(
        current,
        parsedUpdates,
        currentMetadata,
        monomers,
        validationPhase,
      );
    const prepared = prepare(library, metadata);
    const shouldPersist =
      persist && SettingsManager.persistMonomerLibraryUpdates;
    let journalPrepared = prepared;
    if (shouldPersist) {
      // A host can replace the source group without persisting that replacement.
      // Check derived saves against the catalog that a default reload will use.
      const journalLibrary = persistentMonomersLibraryParsedJson ?? library;
      const journalMetadata = rnaPresetLibraryMetadata.get(journalLibrary);
      const otherGroups = [...persistedRnaPresetGroups].filter(
        ([ref, { group }]) => journalLibrary[ref] !== group,
      );
      if (otherGroups.length || journalLibrary !== library) {
        const validationLibrary = Object.assign({}, journalLibrary);
        validationLibrary.root = {
          ...journalLibrary.root,
          templates: journalLibrary.root.templates.filter(({ $ref }) => {
            if (
              journalLibrary === library ||
              journalLibrary[$ref]?.type !==
                KetTemplateType.MONOMER_GROUP_TEMPLATE ||
              persistedRnaPresetGroups.has($ref)
            ) {
              return true;
            }
            // A cached group may be transient or removed by a detached editor.
            delete validationLibrary[$ref];
            return false;
          }),
        };
        const lineages = new Map(journalMetadata?.lineages);
        const aliasOwners = new Map(journalMetadata?.aliasOwners);
        persistedRnaPresetAliasOwners.forEach((savedOwners, lineage) => {
          aliasOwners.set(
            lineage,
            new Map([...(aliasOwners.get(lineage) ?? []), ...savedOwners]),
          );
        });
        for (const [ref, { group, lineage }] of otherGroups) {
          if (!validationLibrary[ref]) {
            validationLibrary.root.templates.push(getKetRef(ref));
          }
          validationLibrary[ref] = group;
          lineages.set(ref, lineage);
        }
        journalPrepared = prepare(
          validationLibrary,
          {
            componentOwners: journalMetadata?.componentOwners ?? new Set(),
            lineages,
            aliasOwners,
          },
          journalLibrary === library
            ? this._monomersLibrary
            : persistentMonomersLibrary,
          'journal',
        );
      }
    }
    persist?.();
    if (shouldPersist) {
      updates.forEach(({ presetContext }) =>
        rememberPersistedRnaPreset(
          journalPrepared.library,
          journalPrepared.metadata,
          presetContext.presetRef,
        ),
      );
    }
    prepared.refs.forEach((ref) => {
      library[ref] = prepared.library[ref];
      library.root.templates.push(getKetRef(ref));
    });
    rnaPresetLibraryMetadata.set(library, prepared.metadata);
    try {
      this.events.updateMonomersLibrary.dispatch();
    } catch (error) {
      KetcherLogger.error(
        'Unable to notify the RNA preset library update',
        error,
      );
    }
  }

  public get monomersLibraryParsedJson() {
    return this._monomersLibraryParsedJson;
  }

  public prepareMonomersLibraryConversion(data: ConvertData) {
    const library = this._monomersLibraryParsedJson;
    const metadata = rnaPresetLibraryMetadata.get(library);
    if (!metadata) return undefined;
    return prepareRnaPresetLibraryConversion(
      library,
      metadata.componentOwners,
      data,
    );
  }

  public get monomersLibrary() {
    return this._monomersLibrary;
  }

  public isMonomerReferencedInLibrary(monomer: MonomerItemType) {
    const ref = getMonomerTemplateReferenceFromMonomerItem(monomer);
    return (
      this._monomersLibraryParsedJson?.root.templates.some(({ $ref }) => {
        const template = this._monomersLibraryParsedJson?.[$ref];
        return (
          template?.type === KetTemplateType.AMBIGUOUS_MONOMER_TEMPLATE &&
          'options' in template &&
          template.options.some(
            ({ templateId }) =>
              templateId === ref ||
              setMonomerTemplatePrefix(templateId) === ref,
          )
        );
      }) ?? false
    );
  }

  /**
  Returns every library preset (`MONOMER_GROUP_TEMPLATE`) that references
  `monomer` as one of its components. Unlike `isMonomerReferencedInLibrary`
  (which only guards against ambiguous-template membership), preset
  participation does not block deletion by itself — callers use this list
  to drive the delete-confirmation/cascade flow instead.
  */
  public getReferencingPresets(
    monomer: MonomerItemType,
  ): IKetMonomerGroupTemplate[] {
    const ref = getMonomerTemplateReferenceFromMonomerItem(monomer);
    const parsedJson = this._monomersLibraryParsedJson;
    if (!parsedJson) return [];
    const presets: IKetMonomerGroupTemplate[] = [];
    parsedJson.root.templates.forEach(({ $ref }) => {
      const template = parsedJson[$ref];
      if (
        template?.type === KetTemplateType.MONOMER_GROUP_TEMPLATE &&
        template.templates.some((component) => component.$ref === ref)
      ) {
        presets.push(template);
      }
    });
    return presets;
  }

  /**
  A monomer is "user-made" when its template ref was explicitly added via the
  Monomer Creation Wizard (see `persistentUserCreatedMonomerRefs`). Monomers
  from the bundled default library and monomers added by the embedding app
  via ketcher.updateMonomersLibrary / ketcher.replaceMonomersLibrary are NOT
  user-made and cannot be deleted by the user.
  */
  public isUserMadeMonomer(monomer: MonomerItemType): boolean {
    const ref = getMonomerTemplateReferenceFromMonomerItem(monomer);
    return persistentUserCreatedMonomerRefs.has(ref);
  }

  public isEditedDefaultMonomer(monomer: MonomerItemType): boolean {
    const ref = getMonomerTemplateReferenceFromMonomerItem(monomer);

    if (!defaultMonomersLibraryParsedJsonSnapshot?.[ref]) {
      return false;
    }

    return !isEqual(
      this._monomersLibraryParsedJson[ref],
      defaultMonomersLibraryParsedJsonSnapshot[ref],
    );
  }

  public canDefaultMonomerSatisfyPresets(monomer: MonomerItemType): boolean {
    const ref = getMonomerTemplateReferenceFromMonomerItem(monomer);
    const defaultMonomer = findDefaultMonomerTemplateByRef(ref);
    if (!defaultMonomer) {
      return true;
    }

    const { attachmentPointsList: requiredAttachmentPoints } =
      BaseMonomer.getAttachmentPointDictFromMonomerDefinition(
        monomer.attachmentPoints ?? [],
      );
    const { attachmentPointsList: defaultAttachmentPoints } =
      BaseMonomer.getAttachmentPointDictFromMonomerDefinition(
        defaultMonomer.attachmentPoints ?? [],
      );

    return requiredAttachmentPoints.every((attachmentPoint) =>
      defaultAttachmentPoints.includes(attachmentPoint),
    );
  }

  /**
  Whether at least one instance of `monomer` is currently placed on the
  canvas, following the same ref-comparison idiom used elsewhere (e.g.
  `invalidateNextAutochainPositionIfNeeded`, `replaceMonomerInstances`).
  */
  public isMonomerPlacedOnCanvas(monomer: MonomerItemType): boolean {
    const ref = getMonomerTemplateReferenceFromMonomerItem(monomer);
    return this.drawingEntitiesManager.monomersArray.some((placedMonomer) => {
      const placedMonomerItem = placedMonomer.monomerItem;
      return (
        !isAmbiguousMonomerLibraryItem(placedMonomerItem) &&
        getMonomerTemplateReferenceFromMonomerItem(placedMonomerItem) === ref
      );
    });
  }

  public removeMonomerFromLibrary(
    monomer: MonomerItemType,
    shouldPersist = true,
  ) {
    if (this.isMonomerReferencedInLibrary(monomer)) {
      throw new Error(
        'A monomer used in an ambiguous monomer cannot be deleted.',
      );
    }
    const ref = getMonomerTemplateReferenceFromMonomerItem(monomer);
    const index = this._monomersLibrary.findIndex(
      (item) =>
        !isAmbiguousMonomerLibraryItem(item) &&
        getMonomerTemplateReferenceFromMonomerItem(item) === ref,
    );
    if (index === -1 || !this._monomersLibraryParsedJson) return;
    this._monomersLibrary.splice(index, 1);
    this._monomersLibraryParsedJson.root.templates =
      this._monomersLibraryParsedJson.root.templates.filter(
        ({ $ref }) => $ref !== ref,
      );
    delete this._monomersLibraryParsedJson[ref];
    if (shouldPersist && SettingsManager.persistMonomerLibraryUpdates) {
      SettingsManager.addMonomerLibraryUpdate(
        JSON.stringify({ removedMonomerRef: ref }),
      );
    }
    this.events.updateMonomersLibrary.dispatch();
  }

  public revertMonomerToDefault(monomer: MonomerItemType) {
    const ref = getMonomerTemplateReferenceFromMonomerItem(monomer);
    const defaultMonomer = findDefaultMonomerTemplateByRef(ref);

    if (!defaultMonomer || !defaultMonomersLibraryParsedJsonSnapshot?.[ref]) {
      KetcherLogger.error(
        `There is no default monomer with ref ${ref} to revert`,
      );

      return;
    }

    const existingMonomerIndex = this._monomersLibrary.findIndex(
      (item) =>
        !isAmbiguousMonomerLibraryItem(item) &&
        getMonomerTemplateReferenceFromMonomerItem(item) === ref,
    );

    if (existingMonomerIndex === -1) {
      return;
    }

    // Cloned so a later edit mutating `props.id` in place never reaches
    // back into the shared, never-mutated snapshot.
    this._monomersLibrary[existingMonomerIndex] = {
      ...defaultMonomer,
      props: { ...defaultMonomer.props },
    };
    this._monomersLibraryParsedJson[ref] = {
      ...defaultMonomersLibraryParsedJsonSnapshot[ref],
    };

    if (SettingsManager.persistMonomerLibraryUpdates) {
      const updates = SettingsManager.monomerLibraryUpdates;
      const filteredUpdates = updates.filter((update) => {
        try {
          return JSON.parse(update)?.editedMonomerRef !== ref;
        } catch {
          // Not an edit-update wrapper (e.g. a bare KET creation payload),
          // so it cannot be one of this ref's edits — keep it.
          return true;
        }
      });
      SettingsManager.monomerLibraryUpdates = filteredUpdates;
      if (isEqual(updates, SettingsManager.appliedMonomerLibraryUpdates)) {
        SettingsManager.appliedMonomerLibraryUpdates = filteredUpdates;
      }
    }

    this.events.updateMonomersLibrary.dispatch();
  }

  /**
  Removes a library preset (`MONOMER_GROUP_TEMPLATE`) by its template ref,
  mirroring `removeMonomerFromLibrary`'s splice/filter/delete/persist/dispatch
  shape. Does not touch the preset's component monomers.
  */
  public removePresetFromLibrary(presetRef: string, shouldPersist = true) {
    if (!this._monomersLibraryParsedJson) return;
    if (shouldPersist && SettingsManager.persistMonomerLibraryUpdates) {
      SettingsManager.addMonomerLibraryUpdate(
        JSON.stringify({ removedMonomerRef: presetRef }),
        () => {
          const removed = persistedRnaPresetGroups.get(presetRef);
          persistedRnaPresetGroups.delete(presetRef);
          if (
            removed &&
            ![...persistedRnaPresetGroups.values()].some(
              ({ lineage }) => lineage === removed.lineage,
            )
          ) {
            persistedRnaPresetAliasOwners.delete(removed.lineage);
          }
        },
      );
    }
    this._monomersLibraryParsedJson.root.templates =
      this._monomersLibraryParsedJson.root.templates.filter(
        ({ $ref }) => $ref !== presetRef,
      );
    delete this._monomersLibraryParsedJson[presetRef];
    this.events.updateMonomersLibrary.dispatch();
  }

  public checkIfMonomerSymbolClassPairExists(
    symbol: string,
    monomerClass: KetMonomerClass | 'rnaPreset' | undefined,
  ) {
    if (!monomerClass) {
      return true;
    }

    return this._monomersLibrary.some((monomerItem) => {
      if (isAmbiguousMonomerLibraryItem(monomerItem)) {
        return false;
      }

      const { props } = monomerItem;
      return (
        props.MonomerClass === monomerClass &&
        (props.aliasHELM === symbol || props.MonomerName === symbol)
      );
    });
  }

  public checkIfBilnAliasExists(alias: string) {
    return this._monomersLibrary.some((monomerItem) => {
      return isAmbiguousMonomerLibraryItem(monomerItem)
        ? false
        : hasBilnAliasUniquenessScope(monomerItem.props.MonomerClass) &&
            monomerItem.props.aliasBILN === alias;
    });
  }

  public checkIfPresetCodeExists(code: string) {
    const rnaPresets = this.defaultRnaPresetsLibraryItems;
    return rnaPresets.some((preset) => preset.name === code);
  }

  public getSelectedRnaPreset(editorType = this._type) {
    if (editorType === EditorType.Micromolecules) {
      return recognizeMicroRnaPreset(
        this.micromoleculesEditor.struct(),
        this.micromoleculesEditor.explicitSelected(),
      );
    }
    const isSequence = this.mode.modeName === 'sequence-layout-mode';
    const sequenceMonomers = isSequence
      ? SequenceRenderer.selections.flatMap((range) =>
          range.flatMap(({ node }) =>
            [node.senseNode, node.antisenseNode].flatMap((node) =>
              node?.monomer.selected ? node.monomers : [],
            ),
          ),
        )
      : [];
    return recognizeMacroRnaPreset(
      this.drawingEntitiesManager,
      isSequence,
      sequenceMonomers,
    );
  }

  public findRnaPresetTargets(
    composition: RnaPresetComposition<MonomerItemType>,
    editorType = this._type,
  ) {
    return editorType === EditorType.Micromolecules
      ? findMicroRnaPresetTargets(
          this.micromoleculesEditor.struct(),
          composition,
        )
      : findMacroRnaPresetTargets(this.drawingEntitiesManager, composition);
  }

  public get defaultRnaPresetsLibraryItems(): Array<
    IKetMonomerGroupTemplate & { default: boolean }
  > {
    const monomersLibraryJson = this.monomersLibraryParsedJson;

    if (!monomersLibraryJson) {
      return [];
    }

    const lineages =
      rnaPresetLibraryMetadata.get(monomersLibraryJson)?.lineages;
    return monomersLibraryJson.root.templates.flatMap(({ $ref }) => {
      const template = monomersLibraryJson[$ref];

      if (!template) {
        KetcherLogger.error(
          `There is a ref for rna preset template ${$ref}, but template definition is not found`,
        );
        return [];
      }

      if (
        template.type !== KetTemplateType.MONOMER_GROUP_TEMPLATE ||
        template.class !== KetMonomerGroupTemplateClass.RNA
      ) {
        return [];
      }

      return [{ ...template, default: !lineages?.has($ref) }];
    });
  }

  public get isLibraryItemDragCancelled() {
    return this.libraryItemDragCancelled;
  }

  public set isLibraryItemDragCancelled(value: boolean) {
    this.libraryItemDragCancelled = value;
  }

  public cancelLibraryItemDrag() {
    if (!this.dragDropHandler.isDragging) {
      return;
    }

    this.libraryItemDragCancelled = true;
    this.events.setLibraryItemDragState.dispatch(null);
  }

  private handleHotKeyEvents(event: KeyboardEvent) {
    if (this._type === EditorType.Micromolecules) return;
    if (!(event.target instanceof HTMLElement)) return;
    const keySettings = hotkeysConfig;
    const hotKeys = initHotKeys(keySettings);
    const shortcutKey = keyNorm.lookup(hotKeys, event)?.[0];

    if (
      !shortcutKey ||
      !keySettings[shortcutKey]?.handler ||
      isEditableInputTarget(event.target)
    ) {
      return;
    }

    if (shortcutKey === 'undo' || shortcutKey === 'redo') {
      event.stopImmediatePropagation();
    }
    keySettings[shortcutKey].handler(this);
    event.preventDefault();
  }

  private setupKeyboardEvents() {
    this.keydownEventHandler = (event: KeyboardEvent) => {
      if (this._type === EditorType.Micromolecules || event.defaultPrevented) {
        return;
      }
      let isPropagationStopped = false;
      const originalStopPropagation = event.stopPropagation.bind(event);
      event.stopPropagation = () => {
        isPropagationStopped = true;
        originalStopPropagation();
      };

      this.events.keyDown.dispatch(event);

      if (!isPropagationStopped) {
        void this.mode.onKeyDown(event).catch((error) => {
          KetcherLogger.error('Editor.ts::keydownEventHandler', error);
        });
      }
    };

    document.addEventListener('keydown', this.keydownEventHandler);
  }

  private setupCopyPasteEvent() {
    this.copyEventHandler = (event: ClipboardEvent) => {
      // Need to add some abstraction for events handling to have a single point where we can disable events for macro mode
      if (this._type === EditorType.Micromolecules) {
        return;
      }

      this.mode.onCopy(event);
      this.clearSelectionAfterCopy();
    };
    this.pasteEventHandler = (event: ClipboardEvent) => {
      // Need to add some abstraction for events handling to have a single point where we can disable events for macro mode
      if (this._type === EditorType.Micromolecules || this.isModalOpen) {
        return;
      }

      this.mode.onPaste(event);
    };
    this.cutEventHandler = (event: ClipboardEvent) => {
      // Need to add some abstraction for events handling to have a single point where we can disable events for macro mode
      if (this._type === EditorType.Micromolecules) {
        return;
      }

      this.mode.onCut(event);
    };
    document.addEventListener('copy', this.copyEventHandler);
    document.addEventListener('paste', this.pasteEventHandler);
    document.addEventListener('cut', this.cutEventHandler);
  }

  private setupHotKeysEvents() {
    this.hotKeyEventHandler = (event) => this.handleHotKeyEvents(event);
    document.addEventListener('keydown', this.hotKeyEventHandler);
  }

  private setupContextMenuEvents() {
    this.contextMenuEventHandler = (event) => {
      const target = event.target as Node | null;
      // Guard: only handle events whose target is inside this editor's root element
      if (
        !target ||
        !this.ketcherRootElement ||
        !this.ketcherRootElement.contains(target)
      ) {
        return;
      }

      event.preventDefault();

      if (this.dragDropHandler.isDragging) {
        this.cancelLibraryItemDrag();
        return;
      }

      // If the right-click happened inside an already-open context menu (the
      // menu DOM is rendered as a portal sibling of the canvas SVG and overlaps
      // the symbol underneath), event.target.__data__ is undefined and the
      // logic below would fall through to rightClickCanvasSequence and replace
      // the original menu with a reduced one. Skip the dispatch in that case.
      if ((event.target as HTMLElement | null)?.closest('.contexify')) {
        return;
      }

      const eventData = event.target?.__data__;
      const canvasBoundingClientRect = this.canvas.getBoundingClientRect();
      const isClickOnCanvas =
        event.clientX >= canvasBoundingClientRect.left &&
        event.clientX <= canvasBoundingClientRect.right &&
        event.clientY >= canvasBoundingClientRect.top &&
        event.clientY <= canvasBoundingClientRect.bottom;
      const sequenceSelections: NodesSelection =
        SequenceRenderer.selections.map((selectionRange) =>
          selectionRange.flatMap((twoStrandedNodeSelection) => {
            const result: NodeSelection[] = [];
            const { senseNode, antisenseNode } = twoStrandedNodeSelection.node;

            // Add sense node if it's selected
            if (senseNode && senseNode.monomer.selected) {
              result.push({
                ...twoStrandedNodeSelection,
                node: senseNode as SubChainNode,
                twoStrandedNode: twoStrandedNodeSelection.node,
              });
            }

            // Add antisense node if it's selected
            if (antisenseNode && antisenseNode.monomer.selected) {
              result.push({
                ...twoStrandedNodeSelection,
                node: antisenseNode as SubChainNode,
                twoStrandedNode: twoStrandedNodeSelection.node,
              });
            }

            return result;
          }),
        );
      const selectedMonomers = this.drawingEntitiesManager.selectedEntities
        .filter(([, drawingEntity]) => drawingEntity instanceof BaseMonomer)
        .map(([, drawingEntity]) => drawingEntity as BaseMonomer);
      const hasSelectedEntities =
        this.drawingEntitiesManager.selectedEntitiesArr.length > 0;

      if (eventData instanceof BaseSequenceItemRenderer) {
        this.events.rightClickSequence.dispatch([event, sequenceSelections]);
      } else if (
        eventData instanceof FlexModePolymerBondRenderer ||
        (eventData instanceof SnakeModePolymerBondRenderer &&
          !(eventData.polymerBond instanceof HydrogenBond))
      ) {
        this.events.rightClickPolymerBond.dispatch([event, eventData]);
      } else if (
        eventData instanceof BaseMonomerRenderer &&
        !eventData.monomer.selected
      ) {
        const modelChanges = this.drawingEntitiesManager.selectDrawingEntity(
          eventData.monomer,
        );

        this.renderersContainer.update(modelChanges);
        this.events.selectEntities.dispatch(
          this.drawingEntitiesManager.selectedEntities.map(
            (entity) => entity[1],
          ),
        );
        this.events.rightClickSelectedMonomers.dispatch([
          event,
          [eventData.monomer],
        ]);
      } else if (
        (eventData instanceof BaseMonomerRenderer &&
          eventData.monomer.selected) ||
        (hasSelectedEntities && eventData?.drawingEntity?.selected)
      ) {
        // Handle right-click on selected entities (monomers and microstructures).
        this.events.rightClickSelectedMonomers.dispatch([
          event,
          selectedMonomers,
        ]);
      } else if (isClickOnCanvas) {
        if (
          typeof document.elementsFromPoint === 'function' &&
          document
            .elementsFromPoint(event.clientX, event.clientY)
            .some((element) => element.__data__?.drawingEntity?.selected)
        ) {
          this.events.rightClickSelectedMonomers.dispatch([
            event,
            selectedMonomers,
          ]);
          return false;
        }

        const modelChanges =
          this.drawingEntitiesManager.unselectAllDrawingEntities();

        if (this.mode.modeName === 'sequence-layout-mode') {
          modelChanges.merge(
            SequenceRenderer.unselectEmptyAndBackboneSequenceNodes(),
          );
        }

        this.renderersContainer.update(modelChanges);

        if (this.mode.modeName === 'sequence-layout-mode') {
          this.events.rightClickCanvasSequence.dispatch([event, []]);
        } else {
          this.events.rightClickCanvas.dispatch([event, []]);
        }
      }

      return false;
    };

    document.addEventListener('contextmenu', this.contextMenuEventHandler);
  }

  private async onLayoutCircular() {
    const ketcher = ketcherProvider.getKetcher(this.ketcherId);

    await ketcher.circularLayoutMonomers();
    this.clearTransientViews();
    this.clearSelection();
  }

  private subscribeEvents() {
    this.events.layoutCircular.add(() => this.onLayoutCircular());
    this.events.selectMonomer.add((monomer) => this.onSelectMonomer(monomer));
    this.events.selectPreset.add((preset) => this.onSelectRNAPreset(preset));
    this.events.selectTool.add(([tool, options]) =>
      this.onSelectTool(tool, options),
    );
    this.events.createBondViaModal.add((payload) => this.onCreateBond(payload));
    this.events.createInsertionBondsViaModal.add((payload) =>
      this.dragDropHandler.handleInsertionConnection(payload),
    );
    this.events.cancelBondCreationViaModal.add((secondMonomer: BaseMonomer) =>
      this.onCancelBondCreation(secondMonomer),
    );
    this.events.selectMode.add((isSnakeMode) => this.onSelectMode(isSnakeMode));
    this.events.selectHistory.add((name) => this.onSelectHistory(name));

    renderersEvents.forEach((eventName) => {
      this.events[eventName].add((event) => {
        this.useModeIfNeeded(eventName, event);
        this.useToolIfNeeded(eventName, event);
      });
    });
    this.events.editSequence.add(
      (sequenceItemRenderer: BaseSequenceItemRenderer) =>
        this.onEditSequence(sequenceItemRenderer),
    );
    this.events.establishHydrogenBond.add(
      (sequenceItemRenderer: BaseSequenceItemRenderer) =>
        this.onEstablishHydrogenBondSequenceMode(sequenceItemRenderer),
    );
    this.events.deleteHydrogenBond.add(
      (sequenceItemRenderer: BaseSequenceItemRenderer) =>
        this.onDeleteHydrogenBondSequenceMode(sequenceItemRenderer),
    );
    this.events.turnOnSequenceEditInRNABuilderMode.add(() =>
      this.onTurnOnSequenceEditInRNABuilderMode(),
    );
    this.events.turnOffSequenceEditInRNABuilderMode.add(
      (shouldRemoveSelection?: boolean) =>
        this.onTurnOffSequenceEditInRNABuilderMode(shouldRemoveSelection),
    );
    this.events.changeSequenceTypeEnterMode.add((mode: SequenceType) =>
      this.onChangeSequenceTypeEnterMode(mode),
    );
    this.events.toggleIsSequenceSyncEditMode.add(
      (isSequenceSyncEditMode: boolean) =>
        this.onChangeToggleIsSequenceSyncEditMode(isSequenceSyncEditMode),
    );
    this.events.resetSequenceEditMode.add(() =>
      this.onResetSequenceSyncEditMode(),
    );
    this.events.createAntisenseChain.add((isDnaAntisense: boolean) => {
      this.onCreateAntisenseChain(isDnaAntisense);
    });
    this.events.copySelectedStructure.add(() => {
      this.mode.onCopy();
      this.clearSelectionAfterCopy();
    });
    this.events.cutSelectedStructure.add(() => {
      this.mode.onCut();
    });
    this.events.copySelectedStructureAs.add(
      (format: 'ket' | 'mol' | 'image') => {
        this.mode.onCopyAs(format);
        this.clearSelectionAfterCopy();
      },
    );
    this.events.pasteFromClipboard.add(() => {
      this.mode.onPaste();
    });
    this.events.deleteSelectedStructure.add(() => {
      if (this.mode.modeName === 'sequence-layout-mode') {
        this.sequenceMode.deleteSelection();

        return;
      }

      const command = new Command();
      const history = EditorHistory.getInstance(this);

      command.merge(this.drawingEntitiesManager.deleteSelectedEntities());
      history.update(command);
      this.renderersContainer.update(command);
      this.events.selectEntities.dispatch(
        this.drawingEntitiesManager.selectedEntities.map((entity) => entity[1]),
      );
      this.clearTransientViews();
    });
    this.events.modifyAminoAcids.add(
      ({ monomers, modificationType }: ModifyAminoAcidsHandlerParams) => {
        this.onModifyAminoAcids(monomers, modificationType);
      },
    );

    this.events.setEditorLineLength.add(
      (lineLengthUpdate: Partial<EditorLineLength>) => {
        // Temporary solution to disablechain length  ruler for the macro editor in e2e tests
        if (globalThis._ketcher_isChainLengthRulerDisabled) {
          return;
        }

        // Additional cleanup as line length highlight enlarges the canvas which leads to scroll to bottom in sequence edit mode
        this.transientDrawingView.hideLineLengthHighlight();
        this.transientDrawingView.update();

        const command = new Command();
        const history = EditorHistory.getInstance(this);

        command.addOperation(new LineLengthChangeOperation(lineLengthUpdate));
        history.update(command);
      },
    );

    this.events.toggleLineLengthHighlighting.add(
      (shouldHighlightLineLength: boolean, currentPosition: number = 0) => {
        // Temporary solution to disablechain length  ruler for the macro editor in e2e tests
        if (globalThis._ketcher_isChainLengthRulerDisabled) {
          return;
        }

        if (shouldHighlightLineLength) {
          this.transientDrawingView.showLineLengthHighlight({
            currentPosition,
          });
        } else {
          this.transientDrawingView.hideLineLengthHighlight();
        }
        this.transientDrawingView.update();
      },
    );

    this.events.autochain.add((monomerItem) => this.onAutochain(monomerItem));
    this.events.previewAutochain.add((monomerItem) =>
      this.onPreviewAutochain(monomerItem),
    );
    this.events.removeAutochainPreview.add(() =>
      this.onRemoveAutochainPreview(),
    );
    this.events.flipHorizontal.add(() => this.onFlipHorizontal());
    this.events.flipVertical.add(() => this.onFlipVertical());
  }

  private onFlipHorizontal() {
    if (this.mode.modeName === 'sequence-layout-mode') {
      return;
    }

    const command = new Command();
    const history = EditorHistory.getInstance(this);

    command.merge(
      this.drawingEntitiesManager.flipSelectedDrawingEntities('horizontal'),
    );
    history.update(command);
    this.renderersContainer.update(command);
    this.drawingEntitiesManager.rerenderBondsOverlappedByMonomers();
    this.events.selectEntities.dispatch(
      this.drawingEntitiesManager.selectedEntities.map((entity) => entity[1]),
    );
  }

  private onFlipVertical() {
    if (this.mode.modeName === 'sequence-layout-mode') {
      return;
    }

    const command = new Command();
    const history = EditorHistory.getInstance(this);

    command.merge(
      this.drawingEntitiesManager.flipSelectedDrawingEntities('vertical'),
    );
    history.update(command);
    this.renderersContainer.update(command);
    this.drawingEntitiesManager.rerenderBondsOverlappedByMonomers();
    this.events.selectEntities.dispatch(
      this.drawingEntitiesManager.selectedEntities.map((entity) => entity[1]),
    );
  }

  public getDataForAutochain() {
    const selectedMonomers = this.drawingEntitiesManager.selectedMonomers;
    const selectedMonomersWithFreeR2 = selectedMonomers.filter((monomer) => {
      return monomer.isAttachmentPointExistAndFree(AttachmentPointName.R2);
    });
    const selectedMonomerToConnect =
      selectedMonomersWithFreeR2.length === 1
        ? selectedMonomersWithFreeR2[0]
        : undefined;
    let newMonomerPosition: Vec2;

    if (selectedMonomerToConnect) {
      newMonomerPosition = selectedMonomerToConnect.position.add(
        new Vec2(1.5, 0),
      );
    } else if (this.drawingEntitiesManager.hasMonomers) {
      newMonomerPosition =
        this.nextAutochainPosition && this.mode.modeName !== 'snake-layout-mode'
          ? this.nextAutochainPosition
          : this.drawingEntitiesManager.bottomLeftMonomerPosition.add(
              new Vec2(0, 1.5),
            );
    } else {
      newMonomerPosition = Coordinates.canvasToModel(
        new Vec2(MONOMER_START_X_POSITION, MONOMER_START_Y_POSITION),
      );
    }

    return {
      selectedMonomerToConnect,
      newMonomerPosition,
      selectedMonomersWithFreeR2,
      selectedMonomers,
    };
  }

  private onRemoveAutochainPreview() {
    this.transientDrawingView.hideAutochainPreview();
    this.transientDrawingView.update();
  }

  private onPreviewAutochain(monomerOrRnaItem: MonomerItemType | IRnaPreset) {
    if (this.mode.modeName === 'sequence-layout-mode') {
      return;
    }

    this.invalidateNextAutochainPositionIfNeeded(
      isLibraryItemRnaPreset(monomerOrRnaItem),
    );

    const { selectedMonomerToConnect, newMonomerPosition } =
      this.getDataForAutochain();

    this.transientDrawingView.showAutochainPreview(
      monomerOrRnaItem,
      newMonomerPosition,
      selectedMonomerToConnect,
    );
    this.transientDrawingView.update();
  }

  private onAutochain(
    monomerOrRnaItem: MonomerItemType | AmbiguousMonomerType | IRnaPreset,
  ) {
    if (this.mode.modeName === 'sequence-layout-mode') {
      return;
    }

    this.invalidateNextAutochainPositionIfNeeded(
      isLibraryItemRnaPreset(monomerOrRnaItem),
    );

    const isCanvasEmptyBeforeAutochain =
      this.drawingEntitiesManager.allEntities.length === 0;
    const modelChanges = new Command();
    const history = EditorHistory.getInstance(this);
    const { selectedMonomerToConnect, newMonomerPosition } =
      this.getDataForAutochain();

    let monomersAddResult: IAutochainMonomerAddResult | undefined;

    if (isLibraryItemRnaPreset(monomerOrRnaItem)) {
      monomersAddResult = this.onPlaceRnaPresetOnCanvas(
        monomerOrRnaItem,
        newMonomerPosition,
      );
    } else if (isAmbiguousMonomerLibraryItem(monomerOrRnaItem)) {
      monomersAddResult = this.onPlaceAmbiguousMonomerOnCanvas(
        monomerOrRnaItem,
        newMonomerPosition,
      );
    } else {
      monomersAddResult = this.onPlaceMonomerOnCanvas(
        monomerOrRnaItem,
        newMonomerPosition,
      );
    }

    if (!monomersAddResult) {
      return;
    }

    modelChanges.merge(monomersAddResult.modelChanges);

    if (selectedMonomerToConnect) {
      modelChanges.merge(
        this.drawingEntitiesManager.createPolymerBond(
          selectedMonomerToConnect,
          monomersAddResult.firstMonomer,
          AttachmentPointName.R2,
          AttachmentPointName.R1,
        ),
      );

      modelChanges.merge(
        this.drawingEntitiesManager.unselectDrawingEntity(
          selectedMonomerToConnect,
        ),
      );

      modelChanges.merge(
        this.drawingEntitiesManager.selectDrawingEntity(
          monomersAddResult.lastMonomer,
        ),
      );
    }

    if (this.mode.modeName === 'snake-layout-mode') {
      modelChanges.merge(this.drawingEntitiesManager.applySnakeLayout(true));
    }

    if (isCanvasEmptyBeforeAutochain) {
      modelChanges.merge(
        this.drawingEntitiesManager.selectDrawingEntities(
          monomersAddResult.drawingEntities,
        ),
      );
    }

    modelChanges.setUndoOperationsByPriority();
    this.renderersContainer.update(modelChanges);
    history.update(modelChanges);
    this.calculateAndStoreNextAutochainPosition(monomersAddResult.lastMonomer);

    if (this.mode.modeName === 'snake-layout-mode') {
      this.zoomTool.scrollToVerticalBottom();
    } else if (this.mode.modeName === 'flex-layout-mode') {
      const editorSettings = provideEditorSettings();
      const oneLayoutCellInAngstroms =
        SnakeLayoutCellWidth / editorSettings.macroModeScale;
      const chainsCollection = ChainsCollection.fromMonomers([
        monomersAddResult.lastMonomer,
      ]);
      const monomersInChainUsedForAutochain =
        chainsCollection.chains[0].monomers;
      const chainBbox = getStructureBbox(monomersInChainUsedForAutochain);
      const canvasWrapperSize = this.zoomTool.canvasWrapperSize;
      const MIN_OFFSET_FROM_RIGHT =
        oneLayoutCellInAngstroms * 5 * editorSettings.macroModeScale;
      const offsetFromRight = Math.min(
        MIN_OFFSET_FROM_RIGHT,
        canvasWrapperSize.width / 2,
      );
      const chainLeftTopInViewCoordinates = Coordinates.modelToView(
        new Vec2(chainBbox.left, chainBbox.top),
      );
      const chainRightBottomInViewCoordinates = Coordinates.modelToView(
        new Vec2(chainBbox.right, chainBbox.bottom),
      );
      const chainWidthInViewCoordinates =
        chainRightBottomInViewCoordinates.x - chainLeftTopInViewCoordinates.x;
      const lastAddedMonomerPositionInViewCoordinates = Coordinates.modelToView(
        monomersAddResult.lastMonomer.position,
      );
      const isStructureWithAutochainOffsetFitCanvas =
        canvasWrapperSize.width - chainWidthInViewCoordinates > offsetFromRight;
      const isAddedMonomerHorizontallyOutOfCanvas =
        lastAddedMonomerPositionInViewCoordinates.x <= 0 ||
        lastAddedMonomerPositionInViewCoordinates.x >= canvasWrapperSize.width;
      const isAddedMonomerOutAboveCanvas =
        lastAddedMonomerPositionInViewCoordinates.y <= 0;
      const isAddedMonomerOutBelowCanvas =
        lastAddedMonomerPositionInViewCoordinates.y >= canvasWrapperSize.height;
      const isAddedMonomerVerticallyOutOfCanvas =
        isAddedMonomerOutAboveCanvas || isAddedMonomerOutBelowCanvas;

      if (
        isAddedMonomerHorizontallyOutOfCanvas ||
        isAddedMonomerVerticallyOutOfCanvas
      ) {
        const shouldScrollToBeginningOfChain =
          Boolean(selectedMonomerToConnect) &&
          isStructureWithAutochainOffsetFitCanvas;

        turnOnScrollAnimation(this.zoomTool.canvas);
        this.zoomTool.scrollTo(
          shouldScrollToBeginningOfChain
            ? Coordinates.modelToCanvas(
                chainsCollection.firstNode.firstMonomerInNode.position,
              )
            : Coordinates.modelToCanvas(
                monomersAddResult.lastMonomer.position,
              ).sub(
                new Vec2(
                  this.zoomTool.unzoomValue(canvasWrapperSize.width) -
                    offsetFromRight,
                  0,
                ),
              ),
          isAddedMonomerOutBelowCanvas,
          shouldScrollToBeginningOfChain
            ? oneLayoutCellInAngstroms * editorSettings.macroModeScale
            : 0,
          isAddedMonomerOutBelowCanvas
            ? oneLayoutCellInAngstroms * 2 * editorSettings.macroModeScale
            : undefined,
          false,
          isAddedMonomerVerticallyOutOfCanvas,
        );
        debouncedTurnOffScrollAnimation(this.zoomTool.canvas);
      }
    }

    this.onRemoveAutochainPreview();
    this.onPreviewAutochain(monomerOrRnaItem);
  }

  /**
  Bridge method called by LibraryItemDragDropHandler to route item placement
  to the correct private handler based on item type.
  */
  private placeItemOnCanvasForHandler(
    item: IRnaPreset | MonomerOrAmbiguousType,
    position: Vec2,
  ): IAutochainMonomerAddResult | undefined {
    const modelPosition = Coordinates.canvasToModel(position);
    if (isLibraryItemRnaPreset(item)) {
      return item.sugar
        ? this.onPlaceRnaPresetOnCanvas(item, modelPosition)
        : undefined;
    } else if (isAmbiguousMonomerLibraryItem(item)) {
      return this.onPlaceAmbiguousMonomerOnCanvas(item, modelPosition);
    } else {
      return this.onPlaceMonomerOnCanvas(item, modelPosition);
    }
  }

  private onPlaceRnaPresetOnCanvas(
    rnaPresetItem: IRnaPreset,
    sugarPosition: Vec2,
  ) {
    if (this.mode.modeName === 'sequence-layout-mode') {
      return;
    }

    if (!rnaPresetItem.sugar) {
      this.events.error.dispatch('No sugar in RNA preset found');
      return;
    }

    const modelChanges = new Command();
    const { command: addPresetModelChanges, monomers } =
      this.drawingEntitiesManager.addRnaPreset({
        sugar: rnaPresetItem.sugar,
        sugarPosition: new Vec2(sugarPosition.x, sugarPosition.y),
        phosphate: rnaPresetItem.phosphate,
        phosphatePosition: rnaPresetItem.phosphate
          ? new Vec2(sugarPosition.x + 1.5, sugarPosition.y)
          : undefined,
        rnaBase: rnaPresetItem.base,
        rnaBasePosition: rnaPresetItem.base
          ? new Vec2(sugarPosition.x, sugarPosition.y + 1.5)
          : undefined,
        connections: rnaPresetItem.connections,
      });
    const sugar = monomers.find(
      (monomer) => monomer instanceof Sugar,
    ) as BaseMonomer;
    const phosphate = monomers.find((monomer) => monomer instanceof Phosphate);
    const isFivePrimePhosphate =
      phosphate &&
      sugar.attachmentPointsToBonds.R1?.getAnotherEntity(sugar) === phosphate &&
      phosphate.attachmentPointsToBonds.R2?.getAnotherEntity(phosphate) ===
        sugar;

    modelChanges.merge(addPresetModelChanges);

    return {
      modelChanges,
      firstMonomer: isFivePrimePhosphate ? phosphate : sugar,
      lastMonomer: isFivePrimePhosphate ? sugar : (phosphate ?? sugar),
      drawingEntities: [
        ...monomers,
        ...(sugar.attachmentPointsToBonds.R2
          ? [sugar.attachmentPointsToBonds.R2]
          : []),
        ...(sugar.attachmentPointsToBonds.R3
          ? [sugar.attachmentPointsToBonds.R3]
          : []),
      ],
    };
  }

  private onPlaceMonomerOnCanvas(monomerItem: MonomerItemType, position: Vec2) {
    if (this.mode.modeName === 'sequence-layout-mode') {
      return;
    }

    const modelChanges = new Command();
    const monomerAddModelChanges = this.drawingEntitiesManager.addMonomer(
      monomerItem,
      position,
    );
    const monomer = monomerAddModelChanges.operations[0].monomer as BaseMonomer;

    modelChanges.merge(monomerAddModelChanges);

    return {
      modelChanges,
      firstMonomer: monomer,
      lastMonomer: monomer,
      drawingEntities: [monomer],
    };
  }

  private onPlaceAmbiguousMonomerOnCanvas(
    monomerItem: AmbiguousMonomerType,
    position: Vec2,
  ) {
    if (this.mode.modeName === 'sequence-layout-mode') {
      return;
    }

    const modelChanges = new Command();
    const monomerAddModelChanges =
      this.drawingEntitiesManager.addAmbiguousMonomer(monomerItem, position);
    const monomer = monomerAddModelChanges.operations[0].monomer as BaseMonomer;

    modelChanges.merge(monomerAddModelChanges);

    return {
      modelChanges,
      firstMonomer: monomer,
      lastMonomer: monomer,
      drawingEntities: [monomer],
    };
  }

  private clearTransientViews() {
    this.transientDrawingView.clear();
    this.transientDrawingView.update();
  }

  private clearSelection() {
    const turnOffSelectionCommand =
      this.drawingEntitiesManager.unselectAllDrawingEntities();
    this.renderersContainer.update(turnOffSelectionCommand);
  }

  public calculateAndStoreNextAutochainPosition(
    drawingEntitiesManagerOrMonomer: DrawingEntitiesManager | BaseMonomer,
  ) {
    let nextAutochainPosition: Vec2;

    if (drawingEntitiesManagerOrMonomer instanceof DrawingEntitiesManager) {
      const chainsCollection = ChainsCollection.fromMonomers(
        drawingEntitiesManagerOrMonomer.monomersArray,
      );

      if (chainsCollection.chains.length === 1) {
        const lastMonomerInChain = chainsCollection.lastNode.lastMonomerInNode;

        nextAutochainPosition = lastMonomerInChain.position.add(
          new Vec2(1.5, 0),
        );
      } else {
        const bottomLeftMonomerPosition =
          drawingEntitiesManagerOrMonomer.bottomLeftMonomerPosition;

        nextAutochainPosition = bottomLeftMonomerPosition.add(new Vec2(0, 1.5));
      }
    } else {
      const monomer = drawingEntitiesManagerOrMonomer;

      nextAutochainPosition = monomer.position.add(new Vec2(1.5, 0));
    }

    this.nextAutochainPosition = nextAutochainPosition;
  }

  public invalidateNextAutochainPositionIfNeeded(isRnaPreset = false) {
    const nextAutochainPosition = this.nextAutochainPosition;

    if (!nextAutochainPosition) {
      return;
    }

    const areaToCheck = { width: 1.5, height: 1.5 };
    const additionalAreaToCheck = isRnaPreset ? 1.5 : 0;
    const monomerIntersection = this.drawingEntitiesManager.monomersArray.find(
      (monomer) => {
        return (
          nextAutochainPosition.x +
            areaToCheck.width / 2 +
            additionalAreaToCheck >
            monomer.position.x &&
          nextAutochainPosition.x <
            monomer.position.x + areaToCheck.width / 2 &&
          nextAutochainPosition.y +
            areaToCheck.height / 2 +
            additionalAreaToCheck >
            monomer.position.y &&
          nextAutochainPosition.y < monomer.position.y + areaToCheck.height / 2
        );
      },
    );

    if (monomerIntersection) {
      this.nextAutochainPosition = undefined;
    }
  }

  private onEditSequence(sequenceItemRenderer: BaseSequenceItemRenderer) {
    if (this.mode.modeName !== 'sequence-layout-mode') {
      return;
    }

    this.sequenceMode.turnOnEditMode(sequenceItemRenderer);
  }

  private onEstablishHydrogenBondSequenceMode(
    sequenceItemRenderer: BaseSequenceItemRenderer,
  ) {
    if (this.mode.modeName !== 'sequence-layout-mode') {
      return;
    }

    this.sequenceMode.establishHydrogenBond(sequenceItemRenderer);
  }

  private onDeleteHydrogenBondSequenceMode(
    sequenceItemRenderer: BaseSequenceItemRenderer,
  ) {
    if (this.mode.modeName !== 'sequence-layout-mode') {
      return;
    }

    this.sequenceMode.deleteHydrogenBond(sequenceItemRenderer);
  }

  private onTurnOnSequenceEditInRNABuilderMode() {
    if (this.mode.modeName !== 'sequence-layout-mode') {
      return;
    }

    this.sequenceMode.turnOnSequenceEditInRNABuilderMode();
  }

  private onTurnOffSequenceEditInRNABuilderMode(shouldRemoveSelection = true) {
    if (this.mode.modeName !== 'sequence-layout-mode') {
      return;
    }

    this.sequenceMode.turnOffSequenceEditInRNABuilderMode(
      shouldRemoveSelection,
    );
  }

  private onChangeSequenceTypeEnterMode(mode: SequenceType) {
    this.sequenceTypeEnterMode = mode;
  }

  private onChangeToggleIsSequenceSyncEditMode(
    isSequenceSyncEditMode: boolean,
  ) {
    if (this.mode.modeName !== 'sequence-layout-mode') {
      return;
    }

    const sequenceMode = this.sequenceMode;
    if (isSequenceSyncEditMode) {
      sequenceMode.turnOnSyncEditMode();
    } else {
      sequenceMode.turnOffSyncEditMode();
    }
  }

  private onResetSequenceSyncEditMode() {
    if (this.mode.modeName !== 'sequence-layout-mode') {
      return;
    }

    this.sequenceMode.resetEditMode();
  }

  private onCreateAntisenseChain(isDnaAntisense: boolean) {
    const history = EditorHistory.getInstance(this);
    const modelChanges =
      this.drawingEntitiesManager.createAntisenseChain(isDnaAntisense);

    modelChanges.merge(
      this.drawingEntitiesManager.unselectAllDrawingEntities(),
    );

    modelChanges.setUndoOperationsByPriority();
    this.renderersContainer.update(modelChanges);
    history.update(modelChanges);
    this.scrollToTopLeftCorner();
    this.clearTransientViews();
  }

  private onSelectMonomer(monomer: MonomerItemType) {
    if (
      this.mode.modeName === 'sequence-layout-mode' &&
      !this.isSequenceEditMode &&
      SequenceRenderer.chainsCollection.length === 0
    ) {
      this.sequenceMode.turnOnEditMode();
    }

    if (this.mode.modeName === 'sequence-layout-mode') {
      this.sequenceMode.insertMonomerFromLibrary(monomer);
    }
  }

  private onSelectRNAPreset(preset: IRnaPreset) {
    if (
      this.mode.modeName === 'sequence-layout-mode' &&
      !this.isSequenceEditMode &&
      SequenceRenderer.chainsCollection.length === 0
    ) {
      this.sequenceMode.turnOnEditMode();
    }

    if (this.mode.modeName === 'sequence-layout-mode') {
      this.sequenceMode.insertPresetFromLibrary(preset);
    }
  }

  public onSelectTool(tool: ToolName, options?: object) {
    this.selectTool(tool, options);
  }

  private onCreateBond(payload: CreateBondViaModalPayload) {
    if (payload.isReconnection && payload.polymerBond) {
      const command = new Command();
      const history = EditorHistory.getInstance(this);

      if (
        !payload.initialFirstMonomerAttachmentPoint ||
        !payload.initialSecondMonomerAttachmentPoint
      ) {
        KetcherLogger.error('Attachment points are not found for the bond');

        return;
      }

      command.merge(
        this.drawingEntitiesManager.reconnectPolymerBond(
          payload.polymerBond,
          payload.firstSelectedAttachmentPoint,
          payload.secondSelectedAttachmentPoint,
          payload.initialFirstMonomerAttachmentPoint,
          payload.initialSecondMonomerAttachmentPoint,
        ),
      );

      if (this.mode.modeName === 'snake-layout-mode') {
        command.merge(
          this.drawingEntitiesManager.recalculateCanvasMatrix(
            this.drawingEntitiesManager.canvasMatrix?.chainsCollection,
            this.drawingEntitiesManager.snakeLayoutMatrix,
          ),
        );
      }

      history.update(command);
      this.renderersContainer.update(command);

      return;
    }

    if (this.tool instanceof PolymerBondTool) {
      this.tool.handleBondCreation(payload);
      return;
    }

    // Drag-drop from library: bond creation via modal
    if (this.dragDropHandler.isModalOpen) {
      this.dragDropHandler.handleMonomerConnection(payload);
    }
  }

  private onCancelBondCreation(secondMonomer: BaseMonomer) {
    if (this.tool instanceof PolymerBondTool) {
      this.tool.handleBondCreationCancellation(secondMonomer);
      return;
    }
    if (this.dragDropHandler.isModalOpen) {
      this.dragDropHandler.handleMonomerConnectionCancel();
    }
  }

  private onSelectMode(data: SelectLayoutModePayload) {
    const command = new Command();
    const mode = typeof data === 'object' ? data.mode : data;
    const ModeConstructor = getModeConstructor(mode);
    const history = EditorHistory.getInstance(this);
    const hasModeChanged = this.mode.modeName !== mode;
    this.undoLatestSnakeLayout();

    this.mode.destroy();
    this.previousModes.push(this.mode);
    this.mode = new ModeConstructor(this.mode.modeName);
    command.merge(this.mode.initialize(true, false, !hasModeChanged));
    history.update(
      command,
      typeof data === 'object' ? data?.mergeWithLatestHistoryCommand : false,
    );
    globalThis.dispatchEvent(
      new CustomEvent('layoutModeSwitchComplete', {
        detail: { ketcherId: this.ketcherId, mode },
      }),
    );
  }

  private undoLatestSnakeLayout() {
    const history = EditorHistory.getInstance(this);
    const isLatestCommandTurningOnSnakeMode =
      history.previousCommand?.operations.some((operation) => {
        return (
          operation instanceof SelectLayoutModeOperation &&
          operation.mode === 'snake-layout-mode' &&
          operation.previousMode !== 'snake-layout-mode'
        );
      });

    if (isLatestCommandTurningOnSnakeMode) {
      history.undo();
    }
  }

  public setMode(mode: BaseMode) {
    this.mode = mode;
  }

  public getAllAminoAcidsModificationTypesGroupedByNaturalAnalogue() {
    const grouped = new Map<string, Set<string>>();

    this.monomersLibrary.forEach((monomerItem) => {
      const naturalAnalogue = String(
        monomerItem.props?.MonomerNaturalAnalogCode,
      );

      if (!monomerItem.props?.modificationTypes) {
        return;
      }

      const types = grouped.get(naturalAnalogue) ?? new Set<string>();
      grouped.set(naturalAnalogue, types);

      monomerItem.props.modificationTypes.forEach((modificationType) => {
        types.add(modificationType);
      });
    });

    // Convert sets to sorted arrays, with 'Natural amino acid' first if present
    const result = Array.from(grouped, ([analogue, typesSet]) => {
      const types = [...typesSet].sort((a, b) => {
        const aTitle = a.toLowerCase();
        const bTitle = b.toLowerCase();
        const naturalType = NATURAL_AMINO_ACID_MODIFICATION_TYPE.toLowerCase();

        if (aTitle === naturalType) return -1;
        if (bTitle === naturalType) return 1;

        return aTitle.localeCompare(bTitle);
      });
      return [analogue, types] as const;
    });

    return Object.fromEntries(result);
  }

  private onModifyAminoAcids(
    monomers: BaseMonomer[],
    modificationType: string,
  ) {
    const modelChanges = new Command();
    const editorHistory = EditorHistory.getInstance(this);
    const aminoAcidsToModify = getAminoAcidsToModify(
      monomers,
      modificationType,
      this.monomersLibrary,
    );
    const bondsToDelete = new Set<PolymerBond | MonomerToAtomBond>();

    [...aminoAcidsToModify.entries()].forEach(
      ([aminoAcidToModify, modifiedMonomerItem]) => {
        aminoAcidToModify.covalentBonds.forEach((polymerBond) => {
          const attachmentPoint =
            aminoAcidToModify.getAttachmentPointByBond(polymerBond);

          if (!attachmentPoint) {
            KetcherLogger.error('Attachment point not found for the bond');

            return;
          }

          const modificationHasAttachmentPointForBond =
            modifiedMonomerItem.props.MonomerCaps?.[attachmentPoint];

          if (!modificationHasAttachmentPointForBond) {
            bondsToDelete.add(polymerBond);
          }
        });
      },
    );

    const modificationFunction = () => {
      aminoAcidsToModify.forEach((modifiedMonomerItem, aminoAcidToModify) => {
        modelChanges.merge(
          this.drawingEntitiesManager.modifyMonomerItem(
            aminoAcidToModify,
            modifiedMonomerItem,
          ),
        );
      });

      modelChanges.addOperation(new ReinitializeModeOperation());
      this.renderersContainer.update(modelChanges);
      editorHistory.update(modelChanges);
      this.transientDrawingView.hideModifyAminoAcidsView();
      this.transientDrawingView.update();
    };

    if (bondsToDelete.size > 0) {
      this.events.openConfirmationDialog.dispatch({
        confirmationText:
          'Some side chain connections will be deleted during replacement. Do you want to proceed?',
        onConfirm: () => {
          bondsToDelete.forEach((bond) => {
            modelChanges.merge(
              this.drawingEntitiesManager.deleteDrawingEntity(bond),
            );
          });
          modificationFunction();
        },
      });
    } else {
      modificationFunction();
    }
  }

  private get sequenceMode(): SequenceMode {
    return this.mode as unknown as SequenceMode;
  }

  public get isSequenceMode() {
    return this.mode.modeName === 'sequence-layout-mode';
  }

  public get isSequenceEditMode() {
    return (
      this.mode.modeName === 'sequence-layout-mode' &&
      this.sequenceMode.isEditMode
    );
  }

  public get isSequenceEditInRNABuilderMode() {
    return (
      this.mode.modeName === 'sequence-layout-mode' &&
      this.sequenceMode.isEditInRNABuilderMode
    );
  }

  public get isSequenceAnyEditMode() {
    const sequenceMode = this.sequenceMode;
    return (
      this.mode.modeName === 'sequence-layout-mode' &&
      (sequenceMode.isEditMode || sequenceMode.isEditInRNABuilderMode)
    );
  }

  public onSelectHistory(name: HistoryOperationType) {
    const history = EditorHistory.getInstance(this);
    if (name === 'undo') {
      history.undo();
      this.clearTransientViews();
    } else if (name === 'redo') {
      history.redo();
      this.clearTransientViews();
    }
    // Undo/redo can leave the cached autochain position stale, so recompute it.
    this.calculateAndStoreNextAutochainPosition(this.drawingEntitiesManager);
  }

  public selectTool(name: ToolName, options?) {
    const ToolConstructor: ToolConstructorInterface = toolsMap[name];
    const oldTool = this.tool;

    this.clearTransientViews();
    this.tool = new ToolConstructor(this, options);

    if (isBaseTool(oldTool)) {
      oldTool?.destroy();
    }
  }

  public get isHandToolSelected() {
    return this.selectedTool instanceof HandTool;
  }

  public unsubscribeEvents() {
    for (const eventName in this.events) {
      this.events[eventName].handlers.forEach((handler) => {
        this.events[eventName].remove(handler);
      });
      this.events[eventName].handlers = [];
    }
    document.removeEventListener('keydown', this.hotKeyEventHandler);
    document.removeEventListener('copy', this.copyEventHandler);
    document.removeEventListener('paste', this.pasteEventHandler);
    document.removeEventListener('cut', this.cutEventHandler);
    document.removeEventListener('keydown', this.keydownEventHandler);
    document.removeEventListener('contextmenu', this.contextMenuEventHandler);
    this.canvas.removeEventListener('mousedown', blurActiveElement);
    document.removeEventListener(
      'visibilitychange',
      this.handleVisibilityChange,
    );
    window.removeEventListener('blur', this.handleWindowBlur);
    window.removeEventListener('resize', this.handleWindowResize);

    this.cleanupsForDomEvents.forEach((cleanupFunction) => {
      cleanupFunction();
    });
  }

  get trackedDomEvents() {
    const trackedDomEvents: {
      target: Element | Document;
      eventName: string;
      toolEventHandler: ToolEventHandlerName;
    }[] = [
      {
        target: this.canvas,
        eventName: 'click',
        toolEventHandler: 'click',
      },
      {
        target: this.canvas,
        eventName: 'dblclick',
        toolEventHandler: 'dblclick',
      },
      {
        target: this.canvas,
        eventName: 'mousedown',
        toolEventHandler: 'mousedown',
      },
      {
        target: document,
        eventName: 'mousemove',
        toolEventHandler: 'mousemove',
      },
      {
        target: document,
        eventName: 'mouseup',
        toolEventHandler: 'mouseup',
      },
      {
        target: document,
        eventName: 'mouseleave',
        toolEventHandler: 'mouseleave',
      },
      {
        target: this.canvas,
        eventName: 'mouseleave',
        toolEventHandler: 'mouseLeaveClientArea',
      },
      {
        target: this.canvas,
        eventName: 'mouseover',
        toolEventHandler: 'mouseover',
      },
    ];

    return trackedDomEvents;
  }

  private isMouseMainButtonPressed(event) {
    return event?.button === 0;
  }

  private domEventSetup() {
    this.canvas.addEventListener('mousedown', blurActiveElement);

    this.trackedDomEvents.forEach(({ target, eventName, toolEventHandler }) => {
      this.events[eventName] = new DOMSubscription();
      const subs = this.events[eventName];
      const handler = subs.dispatch.bind(subs);

      target.addEventListener(eventName, handler);

      this.cleanupsForDomEvents.push(() => {
        target.removeEventListener(eventName, handler);
      });

      subs.add((event) => {
        this.updateLastCursorPosition(event);

        if (
          !['mouseup', 'mousedown', 'click', 'dbclick'].includes(event.type) ||
          this.isMouseMainButtonPressed(event)
        ) {
          this.useModeIfNeeded(toolEventHandler, event);
          this.useToolIfNeeded(toolEventHandler, event);
        }

        return true;
      }, -1);
    });
  }

  private updateLastCursorPosition(event) {
    const events = ['mousemove', 'click', 'mousedown', 'mouseup', 'mouseover'];
    if (!events.includes(event.type)) {
      return;
    }

    const clientAreaBoundingBox = this.canvasOffset;

    this.lastCursorPosition = new Vec2({
      x: event.pageX - clientAreaBoundingBox.x,
      y: event.pageY - clientAreaBoundingBox.y,
    });
    this.lastCursorPositionOfCanvas = Coordinates.viewToCanvas(
      this.lastCursorPosition,
    );
  }

  private useToolIfNeeded(eventHandlerName: ToolEventHandlerName, event) {
    const editorTool = this.tool as Tool;
    if (!editorTool) {
      return false;
    }
    const conditions = [
      // Reflect.has on purpose: tool event handlers are class methods on the
      // prototype, so Object.hasOwn would miss them.
      Reflect.has(editorTool, eventHandlerName),
      this.canvas.contains(event?.target) || editorTool.isSelectionRunning?.(),
    ];

    if (conditions.every(Boolean)) {
      editorTool[eventHandlerName]?.(event);
      return true;
    }

    return false;
  }

  private useModeIfNeeded(
    eventHandlerName: ToolEventHandlerName,
    event: Event,
  ) {
    if (this.isHandToolSelected) {
      return;
    }

    this.mode?.[eventHandlerName]?.(event);
  }

  public beginMonomerWizardSession(shouldIncludeCanvas = true) {
    if (this.isMonomerWizardSessionActive) {
      throw new Error('A monomer wizard session is already active.');
    }
    // Unlike a normal mode switch, keep the live macro model and history.
    const result = shouldIncludeCanvas
      ? MacromoleculesConverter.convertDrawingEntitiesToStruct(
          this.drawingEntitiesManager,
          new Struct(),
          undefined,
          true,
        )
      : {
          struct: new Struct(),
          monomerToAtomIdMap: new Map<BaseMonomer, Map<number, number>>(),
          conversionErrorMessage: '',
        };
    if (result.conversionErrorMessage) {
      throw new Error(result.conversionErrorMessage);
    }
    const scaleFactor = this.rescaleStructForModeTransition(
      result.struct,
      'macroToMicro',
    );
    result.struct.applyMonomersTransformations(scaleFactor);
    this.monomerWizardMode = this.mode;
    this._type = EditorType.Micromolecules;
    return result;
  }

  public prepareMonomerWizardCanvas(struct: Struct) {
    const originalManager = this.drawingEntitiesManager;
    const snapshot = () => {
      const converted = MacromoleculesConverter.convertDrawingEntitiesToStruct(
        originalManager,
        new Struct(),
        undefined,
        true,
      );
      if (converted.conversionErrorMessage)
        throw new Error(converted.conversionErrorMessage);
      return JSON.stringify([
        [...originalManager.monomers.keys()],
        new KetSerializer().serialize(converted.struct),
      ]);
    };
    const originalSnapshot = snapshot();
    const converted = struct.clone(
      undefined,
      undefined,
      false,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      true,
    );
    this.rescaleStructForModeTransition(converted, 'microToMacro');
    const hydrogenConnections = [...converted.bonds].flatMap(([id, bond]) => {
      if (bond.type !== Bond.PATTERN.TYPE.HYDROGEN) return [];
      const first = converted.getGroupFromAtomId(bond.begin);
      const second = converted.getGroupFromAtomId(bond.end);
      if (
        !(first instanceof MonomerMicromolecule) ||
        !(second instanceof MonomerMicromolecule) ||
        first === second
      )
        return [];
      converted.bonds.delete(id);
      return [{ first, second }];
    });
    converted.initHalfBonds();
    converted.initNeighbors();
    const manager = new DrawingEntitiesManager();
    const { sgroupToMonomer } =
      MacromoleculesConverter.convertStructToDrawingEntities(
        converted,
        manager,
      );
    hydrogenConnections.forEach(({ first, second }) => {
      const firstMonomer = sgroupToMonomer.get(first);
      const secondMonomer = sgroupToMonomer.get(second);
      if (!firstMonomer || !secondMonomer)
        throw new Error('An RNA preset hydrogen endpoint is missing.');
      manager.createPolymerBond(
        firstMonomer,
        secondMonomer,
        AttachmentPointName.HYDROGEN,
        AttachmentPointName.HYDROGEN,
        MACROMOLECULES_BOND_TYPES.HYDROGEN,
      );
    });
    return {
      manager,
      isCurrent: () =>
        this.drawingEntitiesManager === originalManager &&
        snapshot() === originalSnapshot,
    };
  }

  public applyMonomerWizardCanvas(manager: DrawingEntitiesManager) {
    const previousManager = this.drawingEntitiesManager;
    const previousSelection = previousManager.selectedEntitiesArr;
    const operation = new MonomerWizardCanvasOperation(
      previousManager,
      manager,
      (canvas) => {
        this.restoreMonomerWizardCanvas(canvas);
        if (this.mode.modeName === 'snake-layout-mode') {
          this.renderersContainer.update(
            canvas.applySnakeLayout(true, true, false, true, false),
          );
        }
      },
    );
    const rollback = () => {
      operation.invert();
      this.renderersContainer.update(
        previousManager.selectDrawingEntities(previousSelection),
      );
    };
    try {
      operation.execute();
    } catch (error) {
      rollback();
      throw error;
    }
    const command = new Command();
    command.addOperation(operation);
    return { command, rollback };
  }

  public finishMonomerWizardSession(
    isCanvasSaved: boolean,
    completePreset?: () => void,
  ) {
    if (!this.monomerWizardMode) {
      return;
    }
    if (completePreset) {
      const previousMode = this.mode;
      this.mode = this.monomerWizardMode;
      this._type = EditorType.Macromolecules;
      try {
        completePreset();
        this.monomerWizardMode = undefined;
      } catch (error) {
        this.mode = previousMode;
        this._type = EditorType.Micromolecules;
        throw error;
      }
      return;
    }
    const originalManager = this.drawingEntitiesManager;
    let hasCanvasChanged = false;
    this.mode = this.monomerWizardMode;
    // Read it now so a failed restore cannot leave a stale request behind.
    const instanceReplacement = this.pendingMonomerWizardInstanceReplacement;
    this.pendingMonomerWizardInstanceReplacement = undefined;
    try {
      if (isCanvasSaved) {
        const struct = this.micromoleculesEditor.struct();
        this.rescaleStructForModeTransition(struct, 'microToMacro');
        const manager = new DrawingEntitiesManager();
        const { modelChanges } =
          MacromoleculesConverter.convertStructToDrawingEntities(
            struct,
            manager,
          );
        hasCanvasChanged = true;
        originalManager.clearCanvas();
        this.drawingEntitiesManager = manager;
        this.viewModel.initialize([...manager.bonds.values()]);
        if (this.mode.modeName === 'snake-layout-mode') {
          modelChanges.merge(manager.applySnakeLayout(true, true, true));
        } else if (this.mode.modeName === 'flex-layout-mode') {
          modelChanges.merge(manager.recalculateAntisenseChains());
        }
        if (this.mode.modeName === 'sequence-layout-mode') {
          this.mode.initialize(false, false, false);
        } else {
          this.renderersContainer.update(modelChanges);
        }
        // The canvas the user left behind is gone: drop the transient views
        // (rotation handles, snap hints) and the selection they were drawn for.
        this.resetCanvasInteractionState();
        const command = new Command();
        command.addOperation(
          new MonomerWizardCanvasOperation(
            originalManager,
            manager,
            this.restoreMonomerWizardCanvas.bind(this),
          ),
        );
        EditorHistory.getInstance(this).update(command);
      }
    } catch (error) {
      if (hasCanvasChanged) {
        this.restoreMonomerWizardCanvas(originalManager);
      }
      throw error;
    } finally {
      this.monomerWizardMode = undefined;
      this._type = EditorType.Macromolecules;
      if (isCanvasSaved) {
        this.micromoleculesEditor.clear(true);
      } else {
        this.micromoleculesEditor.selection(null);
        this.micromoleculesEditor.render.setMolecule(new Struct());
      }
    }

    if (instanceReplacement) {
      this.replaceMonomerInstances(instanceReplacement);
    }
  }

  /**
  Queues a swap of every canvas instance of a monomer for a new library item.

  Editing a monomer from a library card leaves the canvas untouched for the
  whole wizard session, so the instances can only be swapped on the way back
  — and only once macromolecules mode is on screen again, since monomer
  renderers measure the DOM and a hidden canvas measures as 0x0.
  `finishMonomerWizardSession` is the point where both hold.
  */
  public scheduleMonomerWizardInstanceReplacement(
    replacement: MonomerInstanceReplacement,
  ) {
    this.pendingMonomerWizardInstanceReplacement = replacement;
  }

  private replaceMonomerInstances({
    monomerClass,
    symbol,
    newMonomerItem,
  }: MonomerInstanceReplacement) {
    // `replaceMonomer` adds and deletes monomers, so iterate over a snapshot.
    const monomers = [...this.drawingEntitiesManager.monomers.values()];
    const command = new Command();
    let hasReplacedAnyMonomer = false;

    monomers.forEach((monomer) => {
      const monomerItem = monomer.monomerItem;

      if (isAmbiguousMonomerLibraryItem(monomerItem)) {
        return;
      }

      const { props, label } = monomerItem;

      if (
        props.MonomerClass !== monomerClass ||
        (props.MonomerCode ?? label) !== symbol
      ) {
        return;
      }

      command.merge(
        this.drawingEntitiesManager.replaceMonomer(monomer, newMonomerItem)
          .command,
      );
      hasReplacedAnyMonomer = true;
    });

    if (!hasReplacedAnyMonomer) {
      return;
    }

    command.setUndoOperationsByPriority();
    EditorHistory.getInstance(this).update(command);
    this.renderersContainer.update(command);

    if (this.mode.modeName === 'sequence-layout-mode') {
      this.mode.initialize(false, false, false);
    }
  }

  private restoreMonomerWizardCanvas(manager: DrawingEntitiesManager) {
    const previousManager = this.drawingEntitiesManager;
    this.drawingEntitiesManager = manager;
    previousManager.clearCanvas();
    this.viewModel.initialize([...manager.bonds.values()]);
    if (this.mode.modeName === 'sequence-layout-mode') {
      this.mode.initialize(false, false, false);
    } else {
      this.renderersContainer.update(manager.applyFlexLayoutMode());
    }
    manager.sgroups.forEach((group) =>
      this.renderersContainer.addSGroup(group),
    );
    manager.stereoFlags.forEach((flag) =>
      this.renderersContainer.addStereoFlag(flag),
    );
    this.resetCanvasInteractionState();
  }

  private resetCanvasInteractionState() {
    this.clearTransientViews();
    this.clearSelection();
  }

  public switchToMicromolecules() {
    if (this.isMonomerWizardSessionActive) {
      return;
    }

    if (this._type === EditorType.Micromolecules) {
      this.micromoleculesEditor?.update(true);
      return;
    }

    // Snake layout is a temporary macro-mode presentation. Follow the same
    // path used when leaving Snake for another macro layout, so its generated
    // positions are not exported to the molecules editor.
    this.undoLatestSnakeLayout();

    const restorePreviousMode = this.captureModeState();
    const struct = new Struct();
    const zoomTool = ZoomTool.instance;

    this.clearTransientViews();
    this.clearSelection();

    const hiddenEntities =
      this.drawingEntitiesManager.micromoleculesHiddenEntities;
    const { conversionErrorMessage } =
      MacromoleculesConverter.convertDrawingEntitiesToStruct(
        this.drawingEntitiesManager,
        struct,
      );
    // Conversion consumes these entities, but the saved macro state needs them.
    this.drawingEntitiesManager.micromoleculesHiddenEntities = hiddenEntities;

    if (conversionErrorMessage) {
      const ketcher = ketcherProvider.getKetcher(this.ketcherId);

      ketcher.editor.setMacromoleculeConvertionError(conversionErrorMessage);
    }

    // Rescale coords from macro to micro so the visual position is preserved
    // when microModeScale (ACS bond length) differs from macroModeScale.
    const scaleFactor = this.rescaleStructForModeTransition(
      struct,
      'macroToMicro',
    );

    this.drawingEntitiesManager.clearCanvas();
    zoomTool.resetZoom();
    struct.applyMonomersTransformations(scaleFactor);
    this.micromoleculesEditor.render.setMolecule(struct);

    this._type = EditorType.Micromolecules;
    this.drawingEntitiesManager = new DrawingEntitiesManager();
    this.zoomTool.drawingEntitiesManager = this.drawingEntitiesManager;
    this.micromoleculesEditor.selection(null);
    this.micromoleculesEditor.addHistoryAction(
      new EditorHistoryAction(restorePreviousMode, this.captureModeState()),
    );
  }

  private resetModeIfNeeded() {
    if (this.previousModes.length !== 0) {
      return;
    }

    const ketcher = ketcherProvider.getKetcher();
    const isBlank = ketcher?.editor?.struct().isBlank();
    const oldModeName = this.mode?.modeName;
    const newModeName = isBlank ? DEFAULT_LAYOUT_MODE : CONTENT_LAYOUT_MODE;

    if (oldModeName === newModeName) {
      return;
    }

    this.mode.destroy();
    this.previousModes.push(this.mode);
    this.mode = new (getModeConstructor(newModeName))();
    this.events.layoutModeChange.dispatch(newModeName);
  }

  public switchToMacromolecules() {
    // History restores the model before React makes the canvas visible.
    if (this.isMonomerWizardSessionActive) {
      return;
    }
    this.resetCanvasOffset();
    this.resetKetcherRootElementOffset();
    if (this._type === EditorType.Macromolecules) {
      return;
    }
    this.micromoleculesEditor?.selection(null);
    const restorePreviousMode = this.captureModeState();
    this.drawingEntitiesManager = new DrawingEntitiesManager();
    this.zoomTool.drawingEntitiesManager = this.drawingEntitiesManager;
    this.resetModeIfNeeded();
    this.clearTransientViews();
    this.clearSelection();

    const struct = this.micromoleculesEditor?.struct().clone() ?? new Struct();

    // Rescale coords from micro to macro so the visual position is preserved
    // when microModeScale (ACS bond length) differs from macroModeScale.
    this.rescaleStructForModeTransition(struct, 'microToMacro');

    const { modelChanges } =
      MacromoleculesConverter.convertStructToDrawingEntities(
        struct,
        this.drawingEntitiesManager,
      );
    this.viewModel.initialize([...this.drawingEntitiesManager.bonds.values()]);

    if (this.mode.modeName === 'snake-layout-mode') {
      modelChanges.merge(
        this.drawingEntitiesManager.applySnakeLayout(true, true, false),
      );
    }

    if (this.mode.modeName === 'flex-layout-mode') {
      modelChanges.merge(
        this.drawingEntitiesManager.recalculateAntisenseChains(),
      );
    }

    if (this.mode.modeName === 'sequence-layout-mode') {
      this.mode.initialize(false, false, false);
    } else {
      this.renderersContainer.update(modelChanges);
    }

    this.micromoleculesEditor?.render.setMolecule(new Struct());
    this.micromoleculesEditor?.zoom(1);
    this._type = EditorType.Macromolecules;
    this.micromoleculesEditor?.addHistoryAction(
      new EditorHistoryAction(restorePreviousMode, this.captureModeState()),
    );

    // The macro canvas's scrollbars are otherwise only redrawn by a
    // ResizeObserver on the canvas wrapper, which fires when the wrapper's
    // own size changes (e.g. becoming visible), not when the structures
    // drawn inside it change. Since the switch to Macromolecules now waits
    // on the lazily loaded default monomers library before converting and
    // rendering the struct here, that ResizeObserver firing can no longer be
    // relied on to happen after this content is drawn. Explicitly refresh
    // the scrollbars so they reflect the structure that was just rendered.
    ZoomTool.instance.drawScrollBars();
  }

  private captureModeState(): () => void {
    const type = this._type;
    const struct = this.micromoleculesEditor?.struct();
    const drawingEntitiesManager = this.drawingEntitiesManager;
    const modeName = this.mode.modeName;
    const previousModes = [...this.previousModes];
    const conversionError =
      this.micromoleculesEditor?.macromoleculeConvertionError;

    return () => {
      this.clearTransientViews();
      this.clearSelection();
      this.drawingEntitiesManager.clearCanvas();
      this.mode.destroy();
      this._type = type;
      globalThis.isPolymerEditorTurnedOn = type === EditorType.Macromolecules;
      this.drawingEntitiesManager = drawingEntitiesManager;
      this.zoomTool.drawingEntitiesManager = drawingEntitiesManager;
      this.mode = new (getModeConstructor(modeName))();
      this.previousModes.splice(0, this.previousModes.length, ...previousModes);
      this.resetCanvasOffset();
      this.resetKetcherRootElementOffset();
      this.zoomTool.resetZoom();

      if (type === EditorType.Macromolecules) {
        this.events.switchToMacromoleculesMode.dispatch();

        // timeout is needed to render canvas before rendering entities on it, otherwise some of them
        // will be rendered incorrectly. F.e. bonds will overlap with atom labels, because
        // bond render calculates offset from bbox of atom labels.
        setTimeout(() => {
          this.viewModel.initialize([...drawingEntitiesManager.bonds.values()]);
          this.mode.initialize(false, false, false);
        }, 0);
      } else {
        this.events.switchToMoleculesMode.dispatch();

        if (!struct) {
          return;
        }

        this.micromoleculesEditor.render.setMolecule(struct);
        this.micromoleculesEditor.macromoleculeConvertionError =
          conversionError;
      }
      this.events.layoutModeChange.dispatch(modeName);
      this.events.modelChange.dispatch();
    };
  }

  private rescaleStructForModeTransition(
    struct: Struct,
    direction: 'microToMacro' | 'macroToMicro',
  ): number {
    const microModeScale =
      this.micromoleculesEditor?.render?.options?.microModeScale;
    const macroModeScale = provideEditorSettings().macroModeScale;

    if (microModeScale === macroModeScale || microModeScale == undefined) {
      return 1;
    }

    const sourceScale =
      direction === 'microToMacro' ? microModeScale : macroModeScale;
    const targetScale =
      direction === 'microToMacro' ? macroModeScale : microModeScale;
    // Both mode scales are angstrom-to-pixel factors, so model coords convert
    // between modes by sourceScale / targetScale.
    const scaleFactor = sourceScale / targetScale;

    struct.scale(scaleFactor);

    if (direction === 'microToMacro') {
      // MonomerMicromolecule centers are skipped by Struct.scale() and need
      // their own mode-transition rescale on the micro-to-macro path.
      struct.scaleMonomerMicromoleculeSgroups(scaleFactor);
    }

    return scaleFactor;
  }

  public isCurrentModeWithAutozoom(): boolean {
    return (
      this.mode.modeName === 'flex-layout-mode' ||
      this.mode.modeName === 'snake-layout-mode'
    );
  }

  public zoomToStructuresIfNeeded() {
    ZoomTool.instance.forgetRememberedZoomTransform();

    if (
      // Temporary solution to disable autozoom for the polymer editor in e2e tests
      globalThis._ketcher_isAutozoomDisabled ||
      !this.isCurrentModeWithAutozoom() ||
      !this.drawingEntitiesManager.hasMonomers
    ) {
      return;
    }
    const structureBbox = getRenderedStructuresBbox(undefined, {
      includePolymerBonds: true,
    });

    ZoomTool.instance.zoomStructureToFitHalfOfCanvas(structureBbox);
  }

  public scrollToTopLeftCorner() {
    const drawnEntitiesBoundingBox = getRenderedStructuresBbox();

    ZoomTool.instance.scrollTo(
      new Vec2(drawnEntitiesBoundingBox.left, drawnEntitiesBoundingBox.top),
      false,
      MONOMER_START_X_POSITION - SnakeLayoutCellWidth / 4,
      MONOMER_START_Y_POSITION - SnakeLayoutCellWidth / 4,
      false,
    );
  }

  public destroy() {
    if (isBaseTool(this.selectedTool)) {
      this.selectedTool.destroy();
    }
    EditorHistory.getInstance(this).destroy();
    this.unsubscribeEvents();
    resetEditorInstance(this);
  }
}
