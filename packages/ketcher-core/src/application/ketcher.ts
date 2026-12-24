import { Subscription } from 'subscription';
/****************************************************************************
 * Copyright 2021 EPAM Systems
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *    https://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 ***************************************************************************/

import { saveAs } from 'file-saver';
import {
  type FormatterFactory,
  identifyStructFormat,
  SupportedFormat,
} from './formatters';
import type {
  GenerateImageOptions,
  StructService,
  CalculateData,
  CalculateResult,
  SingleChainMacromoleculeProperties,
} from 'domain/services';

import {
  type Editor,
  getSelectionFromStruct,
  MonomerLibraryConvertError,
} from './editor';
import { SequenceType } from 'domain/entities/monomer-chains/types';

import { provideEditorInstance } from './editor/editorSingleton';
import {
  Indigo,
  type CalculateMacromoleculePropertiesOptions,
} from 'application/indigo';
import { ChainsCollection } from 'domain/entities/monomer-chains/ChainsCollection';
import { getAllConnectedMonomersRecursively } from 'domain/helpers/monomers';
import { KetSerializer } from 'domain/serializers/ket/ketSerializer';
import type { MolfileFormat } from 'domain/serializers/serializers.types';
import { SGroup } from 'domain/entities/sgroup';
import { Struct } from 'domain/entities/struct';
import { EventEmitter } from 'events';
import {
  type LogSettings,
  LogLevel,
  runAsyncAction,
  SettingsManager,
  getSvgFromDrawnStructures,
  KetcherLogger,
  ensureString,
  assert,
} from 'utilities';
import { ketcherProvider } from './ketcherProvider';
import {
  deleteAllEntitiesOnCanvas,
  convertMacromoleculesStringToKet,
  parseAndAddMacromoleculesOnCanvas,
  prepareStructToRender,
  resolveMacromoleculesImportFormat,
  type MacromoleculesImportHintOptions,
  type MacromoleculesImportFormat,
} from './utils';
import { DrawingEntitiesManager } from 'domain/entities/DrawingEntitiesManager';
import {
  type EditorSelection,
  EditorType,
  MONOMER_LIBRARY_TABS,
  type MonomerLibraryTab,
} from './editor/editor.types';
import {
  type DisabledFunctionalityConfig,
  type ExportImageParams,
  type KetcherApiSettings,
  type KetcherFunctionality,
  type SupportedImageFormats,
  type SupportedModes,
  type UpdateMonomersLibraryParams,
  BlobTypes,
  ModeTypes,
} from 'application/ketcher.types';
import { isNumber, uniqueId } from 'lodash';
import { ChemicalMimeType } from 'domain/services/struct/structService.types';
import type { ISettingsService } from 'application/settings';
import { getStructure } from 'application/getStructure';
import { assertApiModeAllowed } from 'application/apiModeGuard';

type SetMoleculeOptions = MacromoleculesImportHintOptions & {
  position?: { x: number; y: number };
  needZoom?: boolean;
  preserveCanvasPosition?: boolean;
};

export type GetDuplexOptions = {
  format?: MacromoleculesImportFormat;
  antisenseType: 'RNA' | 'DNA';
  outputFormat: 'KET' | 'MOLV3000' | 'HELM';
};

const DUPLEX_OUTPUT_FORMAT: Record<
  GetDuplexOptions['outputFormat'],
  SupportedFormat
> = {
  KET: SupportedFormat.ket,
  MOLV3000: SupportedFormat.molV3000,
  HELM: SupportedFormat.helm,
};

// Matches the Settings panel's own defaults (editorSlice.ts's
// unipositiveIonsValue/oligonucleotidesValue), converted from their display
// units (140 mM, 200 µM) to mol/L, since there is no persisted setting for
// them to read instead.
const DEFAULT_UNIPOSITIVE_ION_CONCENTRATION = 140 / 1000;
const DEFAULT_OLIGONUCLEOTIDE_CONCENTRATION = 200 / 1_000_000;

type MacromoleculePropertyResult<T> = { value: T } | { error: string };

export type MacromoleculeChainProperties = {
  molecularWeight: MacromoleculePropertyResult<number>;
  formula: MacromoleculePropertyResult<string>;
  isoelectricPoint: MacromoleculePropertyResult<number>;
  extinctionCoefficient: MacromoleculePropertyResult<number>;
  monomerComposition: MacromoleculePropertyResult<{
    nucleotides: Array<{ naturalAnalogue: string; frequency: number }>;
    peptides: Array<{ naturalAnalogue: string; frequency: number }>;
  }>;
  // The backend reports hydrophobicity per chain, one number per monomer in
  // that chain's own sequence order, so position 1 is always that chain's
  // first monomer. This has not been verified against a live backend (no
  // indigo service available while implementing); it mirrors the only other
  // place in the codebase that reads this array (HydrophobicityChart, which
  // likewise assumes array index + 1 is the monomer's position).
  hydrophobicity: MacromoleculePropertyResult<
    Array<{ monomerNumber: number; hydrophobicity: number }>
  >;
  meltingTemperature: MacromoleculePropertyResult<number>;
};

const MACROMOLECULE_PROPERTY_DISPLAY_NAME: Record<
  keyof MacromoleculeChainProperties,
  string
> = {
  molecularWeight: 'Molecular weight',
  formula: 'Formula',
  isoelectricPoint: 'Isoelectric point',
  extinctionCoefficient: 'Extinction coefficient',
  monomerComposition: 'Monomer composition',
  hydrophobicity: 'Hydrophobicity',
  meltingTemperature: 'Melting temperature',
};

function resolveMacromoleculeProperty<T>(
  key: keyof MacromoleculeChainProperties,
  value: T | undefined,
): MacromoleculePropertyResult<T> {
  return value === undefined
    ? {
        error: `${MACROMOLECULE_PROPERTY_DISPLAY_NAME[key]} cannot be calculated for this input.`,
      }
    : { value };
}

function toFrequencyList(record: Record<string, number> | undefined) {
  return Object.entries(record ?? {}).map(([naturalAnalogue, frequency]) => ({
    naturalAnalogue,
    frequency,
  }));
}

function mapSingleChainMacromoleculeProperties(
  raw: SingleChainMacromoleculeProperties,
): MacromoleculeChainProperties {
  const hasMonomerComposition =
    raw.monomerCount.nucleotides !== undefined ||
    raw.monomerCount.peptides !== undefined;

  return {
    molecularWeight: resolveMacromoleculeProperty('molecularWeight', raw.mass),
    formula: resolveMacromoleculeProperty('formula', raw.grossFormula),
    isoelectricPoint: resolveMacromoleculeProperty('isoelectricPoint', raw.pKa),
    extinctionCoefficient: resolveMacromoleculeProperty(
      'extinctionCoefficient',
      raw.extinctionCoefficient,
    ),
    monomerComposition: resolveMacromoleculeProperty(
      'monomerComposition',
      hasMonomerComposition
        ? {
            nucleotides: toFrequencyList(raw.monomerCount.nucleotides),
            peptides: toFrequencyList(raw.monomerCount.peptides),
          }
        : undefined,
    ),
    hydrophobicity: resolveMacromoleculeProperty(
      'hydrophobicity',
      raw.hydrophobicity?.map((hydrophobicity, index) => ({
        monomerNumber: index + 1,
        hydrophobicity,
      })),
    ),
    meltingTemperature: resolveMacromoleculeProperty(
      'meltingTemperature',
      raw.Tm,
    ),
  };
}

const allowedApiSettings = [
  ['general.dearomatize-on-load', 'dearomatize-on-load'],
  ['ignoreChiralFlag', 'ignoreChiralFlag'],
  ['disableQueryElements', 'disableQueryElements'],
  ['bondThickness', 'bondThickness'],
] as const;

type AllowedApiSetting = (typeof allowedApiSettings)[number][0];
type AllowedClientSetting = (typeof allowedApiSettings)[number][1];
type KetcherGetSettingsResult = Partial<
  Record<AllowedApiSetting, KetcherApiSettings[AllowedApiSetting]>
>;
type KetcherSetOptionsPayload = Partial<
  Record<AllowedClientSetting, KetcherApiSettings[AllowedApiSetting]>
>;

const MONOMER_LIBRARY_FORMAT_OPTIONS = {
  inputFormat: ChemicalMimeType.MonomerLibrary,
  outputFormat: ChemicalMimeType.MonomerLibrary,
  outputContentType: ChemicalMimeType.MonomerLibrary,
} as const;

// A whole-library convert can carry thousands of monomers, so give it more
// room than a single interactive edit, but still a finite bound so a
// crashed/unresponsive worker rejects instead of hanging forever.
const MONOMER_LIBRARY_CONVERT_TIMEOUT_MS = 5 * 60 * 1000;

export class Ketcher {
  readonly #formatterFactory: FormatterFactory;
  #editor: Editor | undefined;
  readonly #eventBus: EventEmitter;
  readonly #settingsService?: ISettingsService;
  _id: string;
  logging: LogSettings;
  structService: StructService;
  _indigo: Indigo;
  readonly #disabledFunctionality: ReadonlySet<KetcherFunctionality>;
  changeEvent: Subscription;
  libraryUpdateEvent: Subscription;

  constructor(
    structService: StructService,
    formatterFactory: FormatterFactory,
    settingsService?: ISettingsService,
    disabledFunctionality?: DisabledFunctionalityConfig,
  ) {
    assert(structService != undefined);
    assert(formatterFactory != undefined);
    this._id = uniqueId();
    this.changeEvent = new Subscription();
    this.libraryUpdateEvent = new Subscription();
    this.structService = structService;
    this.#formatterFactory = formatterFactory;
    this.#settingsService = settingsService;
    this.#disabledFunctionality = new Set(disabledFunctionality ?? []);
    this._indigo = new Indigo(this.structService);
    this.#eventBus = new EventEmitter();
    this.logging = {
      enabled: false,
      level: LogLevel.ERROR,
      showTrace: false,
    };
  }

  get editor(): Editor {
    // we should assign editor exactly after ketcher creation, so #editor
    // being unset here would indicate a programming error (accessing the
    // editor before Ketcher has finished initializing), not a normal
    // runtime case
    if (!this.#editor) {
      throw new Error(
        'Editor is not initialized yet. It should be assigned right after Ketcher creation.',
      );
    }
    return this.#editor;
  }

  get eventBus(): EventEmitter {
    return this.#eventBus;
  }

  /**
  Get settings service for managing application settings
  Returns undefined if settings service was not provided during construction
  */
  get settingsService(): ISettingsService | undefined {
    return this.#settingsService;
  }

  /**
  Checks whether a given piece of functionality was disabled via the
  `disabledFunctionality` configuration option. Any UI entry point that
  can trigger that functionality (context menu item, toolbar button,
  etc.) should consult this method and hide/disable itself accordingly.
  */
  isFunctionalityDisabled(functionality: KetcherFunctionality): boolean {
    return this.#disabledFunctionality.has(functionality);
  }

  get id() {
    return this._id;
  }

  get formatterFactory() {
    return this.#formatterFactory;
  }

  get indigo() {
    return this._indigo;
  }

  // TEMP.: getting only dearomatize-on-load setting
  get settings(): KetcherGetSettingsResult {
    const options = this.editor.options();
    const result: KetcherGetSettingsResult = {};

    for (const [apiSetting, clientSetting] of allowedApiSettings) {
      const value = options[clientSetting];

      if (value !== undefined) {
        result[apiSetting] = value;
      }
    }

    if (Object.keys(result).length === 0) {
      throw new Error('Allowed options are not provided');
    }

    return result;
  }

  addEditor(editor: Editor) {
    this.#editor = editor;
  }

  setSettings(settings: KetcherApiSettings): void {
    // TODO: need to expand this and refactor this method
    if (!settings) {
      throw new Error('Please provide settings');
    }
    const options: KetcherSetOptionsPayload = {};

    for (const [apiSetting, clientSetting] of allowedApiSettings) {
      const value = settings[apiSetting];

      if (value !== undefined) {
        options[clientSetting] = value;
      }
    }

    if (Object.hasOwn(settings, 'disableCustomQuery')) {
      SettingsManager.disableCustomQuery = !!settings.disableCustomQuery;
    }

    if (Object.hasOwn(settings, 'persistMonomerLibraryUpdates')) {
      SettingsManager.persistMonomerLibraryUpdates =
        !!settings.persistMonomerLibraryUpdates;
    }

    return this.editor.setOptions(JSON.stringify(options));
  }

  getSmiles(isExtended = false): Promise<string> {
    if (globalThis.isPolymerEditorTurnedOn) {
      throw new Error('SMILES format is not available in macro mode');
    }
    const format = isExtended
      ? SupportedFormat.smilesExt
      : SupportedFormat.smiles;
    return getStructure(
      this.id,
      this.#formatterFactory,
      this.editor.struct(),
      format,
    );
  }

  getExtendedSmiles(): Promise<string> {
    return this.getSmiles(true);
  }

  async getMolfile(molfileFormat?: MolfileFormat): Promise<string> {
    if (this.containsReaction()) {
      throw new Error(
        'The structure cannot be saved as *.MOL due to reaction arrows.',
      );
    }

    const formatPassed =
      molfileFormat === 'v3000'
        ? SupportedFormat.molV3000
        : SupportedFormat.mol;
    const format = molfileFormat ? formatPassed : SupportedFormat.molAuto;

    const molfile = await getStructure(
      this.id,
      this.#formatterFactory,
      this.editor.struct(),
      format,
      provideEditorInstance()?.drawingEntitiesManager,
    );

    return molfile;
  }

  getIdt(): Promise<string> {
    return getStructure(
      this.id,
      this.#formatterFactory,
      this.editor.struct(),
      SupportedFormat.idt,
      provideEditorInstance()?.drawingEntitiesManager,
    );
  }

  getAxoLabs(): Promise<string> {
    return getStructure(
      this.id,
      this.#formatterFactory,
      this.editor.struct(),
      SupportedFormat.axoLabs,
      provideEditorInstance()?.drawingEntitiesManager,
    );
  }

  async getRxn(molfileFormat: MolfileFormat = 'v2000'): Promise<string> {
    if (globalThis.isPolymerEditorTurnedOn) {
      throw new Error('RXN format is not available in macro mode');
    }
    if (!this.containsReaction()) {
      throw new Error(
        'The structure cannot be saved as *.RXN: there is no reaction arrows.',
      );
    }
    const format =
      molfileFormat === 'v3000'
        ? SupportedFormat.rxnV3000
        : SupportedFormat.rxn;
    const rxnfile = await getStructure(
      this.id,
      this.#formatterFactory,
      this.editor.struct(),
      format,
    );

    return rxnfile;
  }

  async getKet(): Promise<string> {
    const coreEditor = provideEditorInstance();
    await coreEditor?.ensureDefaultMonomersLibraryLoaded();

    const isMoleculesMode =
      (coreEditor?._type ?? EditorType.Micromolecules) ===
      EditorType.Micromolecules;

    return getStructure(
      this.id,
      this.#formatterFactory,
      isMoleculesMode
        ? this.editor.struct()
        : coreEditor?.drawingEntitiesManager.micromoleculesHiddenEntities?.clone(),
      SupportedFormat.ket,
      isMoleculesMode ? undefined : coreEditor?.drawingEntitiesManager,
      // The editor selection describes atoms, so it's only meaningful for the
      // Micromolecules struct above. In Macromolecules mode it describes
      // monomers/bonds instead; passing it through would skip KetSerializer's
      // reset of initiallySelected flags on micromolecules fragments, which
      // throws if the structure was loaded via setMolecule()/addFragment().
      isMoleculesMode
        ? (this.editor.selection() as EditorSelection)
        : undefined,
    );
  }

  getFasta(): Promise<string> {
    return getStructure(
      this.id,
      this.#formatterFactory,
      this.editor.struct(),
      SupportedFormat.fasta,
      provideEditorInstance()?.drawingEntitiesManager,
    );
  }

  async getHELM(): Promise<string> {
    assertApiModeAllowed(
      'HELM format export is available only in macromolecules mode',
    );
    return getStructure(
      this.id,
      this.#formatterFactory,
      this.editor.struct(),
      SupportedFormat.helm,
      provideEditorInstance()?.drawingEntitiesManager,
    );
  }

  async getBILN(): Promise<string> {
    assertApiModeAllowed(
      'BILN format export is available only in macromolecules mode',
    );
    return getStructure(
      this.id,
      this.#formatterFactory,
      this.editor.struct(),
      SupportedFormat.biln,
      provideEditorInstance()?.drawingEntitiesManager,
    );
  }

  /**
  Builds the sense/antisense duplex for `senseStrand` and returns it in
  `options.outputFormat`, without touching the live canvas, its selection,
  or its undo history.
  */
  async getDuplex(
    senseStrand: string,
    options: GetDuplexOptions,
  ): Promise<string> {
    assertApiModeAllowed(
      'Sense/antisense duplex creation is available only in macromolecules mode',
    );
    assert(typeof senseStrand === 'string');
    if (options.antisenseType !== 'RNA' && options.antisenseType !== 'DNA') {
      throw new Error(
        `getDuplex: unsupported antisenseType "${options.antisenseType}". Use "RNA" or "DNA".`,
      );
    }
    if (!(options.outputFormat in DUPLEX_OUTPUT_FORMAT)) {
      throw new Error(
        `getDuplex: unsupported outputFormat "${options.outputFormat}". Use "KET", "MOLV3000", or "HELM".`,
      );
    }

    // getDuplex has no separate polymerType hint: the sense strand and the
    // antisense strand are the same RNA/DNA choice, so antisenseType plays
    // polymerType's role when format is 'Sequence'/'FASTA'. 'HELM'/'KET'/
    // 'MOLV3000' are self-describing, same as resolveMacromoleculesImportFormat
    // treats them for setMolecule/addFragment.
    const formatOverride = resolveMacromoleculesImportFormat(
      options.format === undefined
        ? undefined
        : options.format === 'HELM' ||
            options.format === 'KET' ||
            options.format === 'MOLV3000'
          ? { format: options.format }
          : { format: options.format, polymerType: options.antisenseType },
    );
    const ketStruct = await convertMacromoleculesStringToKet(
      senseStrand,
      this.structService,
      formatOverride,
    );

    const ketSerializer = new KetSerializer();
    const deserialisedKet =
      ketSerializer.deserializeToDrawingEntities(ketStruct);
    assert(deserialisedKet);

    const standaloneManager = new DrawingEntitiesManager();
    deserialisedKet.drawingEntitiesManager.mergeInto(standaloneManager);

    const monomerCountBeforeAntisense = standaloneManager.monomers.size;
    standaloneManager.createAntisenseChainForMonomers(
      standaloneManager.monomersArray,
      options.antisenseType === 'DNA',
      { isLiveCanvas: false },
    );

    if (standaloneManager.monomers.size === monomerCountBeforeAntisense) {
      throw new Error(
        'Sense/antisense duplex cannot be created for the input structure.',
      );
    }

    return getStructure(
      this.id,
      this.#formatterFactory,
      new Struct(),
      DUPLEX_OUTPUT_FORMAT[options.outputFormat],
      standaloneManager,
    );
  }

  /**
  Mirrors useRecalculateMacromoleculeProperties's own eligibility rule
  exactly: the current selection (or the whole canvas, when nothing is
  selected) only gates whether the call proceeds at all. The KET string
  submitted for calculation is always the whole canvas, same as the
  "Calculate properties" window the UI already ships.
  */
  async calculateMacromoleculeProperties(
    options?: CalculateMacromoleculePropertiesOptions,
  ): Promise<MacromoleculeChainProperties[]> {
    assertApiModeAllowed(
      'Macromolecule property calculation is available only in macromolecules mode',
    );

    const editor = provideEditorInstance();
    assert(editor);

    const selectionDrawingEntitiesManager =
      editor.drawingEntitiesManager.filterSelection();
    const hasNoSelection = !selectionDrawingEntitiesManager.hasDrawingEntities;
    const drawingEntitiesManagerToCalculateProperties =
      selectionDrawingEntitiesManager.hasDrawingEntities
        ? selectionDrawingEntitiesManager
        : editor.drawingEntitiesManager;

    const chainsCollection = ChainsCollection.fromMonomers([
      ...drawingEntitiesManagerToCalculateProperties.monomers.values(),
    ]);
    const firstMonomer = chainsCollection.firstNode?.monomer;
    const allowedMonomers = new Set(
      drawingEntitiesManagerToCalculateProperties.monomers.values(),
    );
    const areAllMonomersConnectedByCovalentOrHydrogenBonds =
      !firstMonomer ||
      chainsCollection.chains.reduce(
        (totalMonomerCount, chain) => totalMonomerCount + chain.monomers.length,
        0,
      ) <=
        getAllConnectedMonomersRecursively(firstMonomer, allowedMonomers)
          .length;

    const hasNoChainsButMultipleFragments =
      chainsCollection.chains.length === 0 &&
      [...drawingEntitiesManagerToCalculateProperties.monomers.values()].filter(
        (monomer) => monomer.monomerItem.props.isMicromoleculeFragment,
      ).length > 1;

    if (
      !areAllMonomersConnectedByCovalentOrHydrogenBonds ||
      !drawingEntitiesManagerToCalculateProperties.hasDrawingEntities ||
      (hasNoSelection && hasNoChainsButMultipleFragments)
    ) {
      throw new Error(
        'Macromolecule properties cannot be calculated for the current structure.',
      );
    }

    const ketSerializer = new KetSerializer();
    const serializedKet = ketSerializer.serialize(
      new Struct(),
      editor.drawingEntitiesManager,
      undefined,
      false,
      true,
    );

    const { properties } = await this._indigo.calculateMacromoleculeProperties(
      serializedKet,
      {
        upc: options?.upc ?? DEFAULT_UNIPOSITIVE_ION_CONCENTRATION,
        nac: options?.nac ?? DEFAULT_OLIGONUCLEOTIDE_CONCENTRATION,
      },
    );

    const rawChainProperties: SingleChainMacromoleculeProperties[] = properties
      ? JSON.parse(properties)
      : [];

    const hasAnyComputedProperty = rawChainProperties.some(
      (chainProperties) =>
        chainProperties.mass !== undefined ||
        chainProperties.grossFormula !== undefined ||
        chainProperties.pKa !== undefined ||
        chainProperties.extinctionCoefficient !== undefined ||
        chainProperties.Tm !== undefined ||
        chainProperties.hydrophobicity !== undefined ||
        chainProperties.monomerCount.nucleotides !== undefined ||
        chainProperties.monomerCount.peptides !== undefined,
    );

    if (rawChainProperties.length === 0 || !hasAnyComputedProperty) {
      throw new Error(
        'Macromolecule properties cannot be calculated for the current structure.',
      );
    }

    return rawChainProperties.map(mapSingleChainMacromoleculeProperties);
  }

  /**
  Switches the monomer library's active tab. `ketcher-core` has no Redux
  dependency, so this dispatches a CoreEditor event that
  ketcher-macromolecules's EditorEvents subscribes to and turns into the
  existing setSelectedTabIndex Redux action (state/library/librarySlice.ts).
  */
  async setLibraryTab(tab: MonomerLibraryTab): Promise<void> {
    assertApiModeAllowed(
      'Library tabs can be set only in macromolecules mode.',
    );
    if (!MONOMER_LIBRARY_TABS.includes(tab)) {
      throw new Error(
        `Library tab must be one of ${MONOMER_LIBRARY_TABS.join(', ')}.`,
      );
    }
    provideEditorInstance()?.events.setLibraryTab.dispatch(tab);
  }

  /**
  Switches the sequence layout mode's typing-type switcher. Reuses the
  existing changeSequenceTypeEnterMode event (the same one the
  Ctrl+Alt+R/D/P shortcuts and SequenceTypeGroupButton already dispatch)
  rather than adding a new event for it.
  */
  async setPolymerType(type: 'Peptide' | 'RNA' | 'DNA'): Promise<void> {
    assertApiModeAllowed(
      'Polymer type switcher can be set only in sequence layout mode.',
      ['sequence-layout-mode'],
    );
    const sequenceType =
      type === 'Peptide'
        ? SequenceType.PEPTIDE
        : type === 'RNA'
          ? SequenceType.RNA
          : SequenceType.DNA;
    provideEditorInstance()?.events.changeSequenceTypeEnterMode.dispatch(
      sequenceType,
    );
  }

  /**
  Hides the monomer library panel. Unlike the library tab and polymer type,
  this UI state (Editor.tsx's isMonomerLibraryHidden) is local component
  state, not Redux, so the CoreEditor event this dispatches is subscribed to
  directly in Editor.tsx rather than in EditorEvents.tsx.
  */
  async hideLibrary(): Promise<void> {
    assertApiModeAllowed(
      'Hiding the library is available only in macromolecules mode.',
    );
    provideEditorInstance()?.events.hideLibrary.dispatch();
  }

  /**
  Sets the monomers-per-line count for snake or sequence layout mode,
  writing through the same setEditorLineLength event the Ruler input
  dispatches, so the canvas re-wraps exactly as it does for a manual edit.
  */
  async setMonomersInLine(
    mode: 'snake' | 'sequence',
    count: number,
  ): Promise<void> {
    assertApiModeAllowed(
      'Setting monomers in a line is available in snake and sequence layout modes.',
      ['snake-layout-mode', 'sequence-layout-mode'],
    );

    const isValidCount =
      mode === 'sequence'
        ? Number.isInteger(count) && count > 0 && count % 10 === 0
        : Number.isInteger(count) && count > 0;

    if (!isValidCount) {
      throw new Error(
        `The inputted value cannot be set for ${mode} layout mode.`,
      );
    }

    const layoutModeKey =
      mode === 'sequence' ? 'sequence-layout-mode' : 'snake-layout-mode';
    provideEditorInstance()?.events.setEditorLineLength.dispatch({
      [layoutModeKey]: count,
    });
  }

  /**
  Rejects if the macromolecules editor is unavailable or disabled.
  */
  async getSequence(
    format: '1-letter' | '3-letter' = '1-letter',
  ): Promise<string> {
    if (format === '1-letter' || format === '3-letter') {
      const editor = provideEditorInstance();
      if (!editor) {
        throw new Error(
          'Cannot get a sequence because the macromolecules editor is unavailable.',
        );
      }
      const indigo = this.indigo;

      const ketSerializer = new KetSerializer();
      const serializedKet = ketSerializer.serialize(
        editor.drawingEntitiesManager.micromoleculesHiddenEntities.clone(),
        editor.drawingEntitiesManager,
      );

      const formatToUse =
        format === '1-letter'
          ? ChemicalMimeType.SEQUENCE
          : ChemicalMimeType.PeptideSequenceThreeLetter;

      try {
        const result = await indigo.convert(serializedKet, {
          outputFormat: formatToUse,
        });
        return result.struct;
      } catch (error: unknown) {
        const errorMessage =
          error instanceof Error ? error.message : 'Unknown error occurred';
        throw new Error(
          `Failed to convert structure to ${format} format: ${errorMessage}`,
          { cause: error },
        );
      }
    }

    return getStructure(
      this.id,
      this.#formatterFactory,
      this.editor.struct(),
      format === '3-letter'
        ? SupportedFormat.sequence3Letter
        : SupportedFormat.sequence,
      provideEditorInstance()?.drawingEntitiesManager,
    );
  }

  getSmarts(): Promise<string> {
    if (globalThis.isPolymerEditorTurnedOn) {
      throw new Error('SMARTS format is not available in macro mode');
    }
    return getStructure(
      this.id,
      this.#formatterFactory,
      this.editor.struct(),
      SupportedFormat.smarts,
    );
  }

  getCml(): Promise<string> {
    if (globalThis.isPolymerEditorTurnedOn) {
      throw new Error('CML format is not available in macro mode');
    }
    return getStructure(
      this.id,
      this.#formatterFactory,
      this.editor.struct(),
      SupportedFormat.cml,
    );
  }

  getSdf(molfileFormat: MolfileFormat = 'v2000'): Promise<string> {
    // Macromolecules structures can't be represented as an MDL V2000
    // Molfile, so macro mode always serializes as V3000, the same format
    // getMolfile('v3000') uses there, regardless of molfileFormat.
    const format = globalThis.isPolymerEditorTurnedOn
      ? SupportedFormat.sdfV3000
      : molfileFormat === 'v2000'
        ? SupportedFormat.sdf
        : SupportedFormat.sdfV3000;
    return getStructure(
      this.id,
      this.#formatterFactory,
      this.editor.struct(),
      format,
      provideEditorInstance()?.drawingEntitiesManager,
    );
  }

  getRdf(molfileFormat: MolfileFormat = 'v2000'): Promise<string> {
    if (globalThis.isPolymerEditorTurnedOn) {
      throw new Error('RDF format is not available in macro mode');
    }
    const format =
      molfileFormat === 'v2000'
        ? SupportedFormat.rdf
        : SupportedFormat.rdfV3000;
    return getStructure(
      this.id,
      this.#formatterFactory,
      this.editor.struct(),
      format,
    );
  }

  getCDXml(): Promise<string> {
    if (globalThis.isPolymerEditorTurnedOn) {
      throw new Error('CDXML format is not available in macro mode');
    }
    return getStructure(
      this.id,
      this.#formatterFactory,
      this.editor.struct(),
      SupportedFormat.cdxml,
    );
  }

  getCDX(): Promise<string> {
    if (globalThis.isPolymerEditorTurnedOn) {
      throw new Error('CDX format is not available in macro mode');
    }
    return getStructure(
      this.id,
      this.#formatterFactory,
      this.editor.struct(),
      SupportedFormat.cdx,
    );
  }

  getInchi(shouldIncludeAuxInfo = false): Promise<string> {
    return getStructure(
      this.id,
      this.#formatterFactory,
      this.editor.struct(),
      shouldIncludeAuxInfo
        ? SupportedFormat.inChIAuxInfo
        : SupportedFormat.inChI,
    );
  }

  async getInChIKey(): Promise<string> {
    const struct: string = await getStructure(
      this.id,
      this.#formatterFactory,
      this.editor.struct(),
      SupportedFormat.ket,
    );

    return this.structService.getInChIKey(struct);
  }

  containsReaction(): boolean {
    const editor = provideEditorInstance();
    return (
      this.editor.struct().hasRxnArrow() ||
      editor?.drawingEntitiesManager?.micromoleculesHiddenEntities.hasRxnArrow()
    );
  }

  isQueryStructureSelected(): boolean {
    const structure = this.editor.struct();
    const selection = this.editor.selection();

    if (!selection) {
      return false;
    }

    let hasQueryAtoms = false;
    if (selection.atoms) {
      hasQueryAtoms = selection.atoms.some((atomId) => {
        const atom = structure.atoms.get(atomId);
        assert(atom);
        const sGroupIds = [...atom.sgs.values()];
        const isQueryComponentSGroup = sGroupIds.some((sGroupId) => {
          const sGroup = structure.sgroups.get(sGroupId);
          assert(sGroup);
          return SGroup.isQuerySGroup(sGroup);
        });
        return atom.isQuery() || isQueryComponentSGroup;
      });
    }

    let hasQueryBonds = false;
    if (selection.bonds) {
      hasQueryBonds = selection.bonds.some((bondId) => {
        const bond = structure.bonds.get(bondId);
        assert(bond);
        return bond.isQuery();
      });
    }
    return hasQueryAtoms || hasQueryBonds;
  }

  async setMolecule(
    structString: string,
    options?: SetMoleculeOptions,
  ): Promise<void | undefined> {
    const macromoleculesEditor = provideEditorInstance();
    if (macromoleculesEditor?.isSequenceEditInRNABuilderMode) return;

    await macromoleculesEditor?.ensureDefaultMonomersLibraryLoaded();

    await runAsyncAction<void>(async () => {
      assert(typeof structString === 'string');

      if (globalThis.isPolymerEditorTurnedOn) {
        const formatOverride = resolveMacromoleculesImportFormat(options);
        deleteAllEntitiesOnCanvas();
        await parseAndAddMacromoleculesOnCanvas(
          structString,
          this.structService,
          false,
          formatOverride,
        );

        if (options?.needZoom !== false) {
          macromoleculesEditor?.zoomToStructuresIfNeeded();
          macromoleculesEditor.mode.initialize();
        }
      } else {
        const struct: Struct = await prepareStructToRender(
          structString,
          this.structService,
          this,
        );

        const shouldPreserveCanvasPosition =
          options?.preserveCanvasPosition === true;

        if (!shouldPreserveCanvasPosition) {
          struct.rescale();
        }

        const { x, y } = options?.position ?? {};

        // System coordinates for browser and for chemistry files format (mol, ket, etc.) area are different.
        // It needs to rotate them by 180 degrees in y-axis.
        this.editor.struct(struct, false, x, isNumber(y) ? -y : y);

        // Restore selection from initiallySelected flags in the loaded structure
        this.editor.selection(getSelectionFromStruct(this.editor.struct()));
        // Clean up initiallySelected flags after restoring selection
        this.editor.struct().disableInitiallySelected();

        if (!shouldPreserveCanvasPosition) {
          this.editor.zoomAccordingContent(struct);
        }
        if (!shouldPreserveCanvasPosition && x == undefined && y == undefined) {
          this.editor.centerStruct();
        }
      }
    }, this.eventBus);
  }

  /**
  @deprecated Use `setMolecule(helmString, { format: 'HELM' })` instead.
  */
  async setHelm(helmString: string): Promise<void | undefined> {
    await runAsyncAction<void>(async () => {
      assert(typeof helmString === 'string');
      const struct: Struct = await prepareStructToRender(
        helmString,
        this.structService,
        this,
      );
      struct.rescale();
      this.editor.struct(struct);
      this.editor.zoomAccordingContent(struct);
      this.editor.centerStruct();
    }, this.eventBus);
  }

  async addFragment(
    structString: string,
    options?: SetMoleculeOptions,
  ): Promise<void | undefined> {
    const macromoleculesEditor = provideEditorInstance();

    if (macromoleculesEditor?.isSequenceEditInRNABuilderMode) return;

    await macromoleculesEditor?.ensureDefaultMonomersLibraryLoaded();

    await runAsyncAction<void>(async () => {
      assert(typeof structString === 'string');

      if (globalThis.isPolymerEditorTurnedOn) {
        const isCanvasEmptyBeforeOpenStructure =
          !macromoleculesEditor.drawingEntitiesManager.hasDrawingEntities;
        const formatOverride = resolveMacromoleculesImportFormat(options);

        await parseAndAddMacromoleculesOnCanvas(
          structString,
          this.structService,
          false,
          formatOverride,
        );

        if (isCanvasEmptyBeforeOpenStructure) {
          macromoleculesEditor?.zoomToStructuresIfNeeded();
        }
      } else {
        const struct: Struct = await prepareStructToRender(
          structString,
          this.structService,
          this,
        );

        struct.rescale();
        const { x, y } = options?.position ?? {};

        // System coordinates for browser and for chemistry files format (mol, ket, etc.) area are different.
        // It needs to rotate them by 180 degrees in y-axis.
        this.editor.structToAddFragment(struct, x, isNumber(y) ? -y : y);

        // Restore selection from initiallySelected flags in the loaded structure
        this.editor.selection(getSelectionFromStruct(this.editor.struct()));
        // Clean up initiallySelected flags after restoring selection
        this.editor.struct().disableInitiallySelected();
      }
    }, this.eventBus);
  }

  async circularLayoutMonomers() {
    const editor = provideEditorInstance();

    await runAsyncAction<void>(async () => {
      if (!globalThis.isPolymerEditorTurnedOn) {
        return;
      }

      const ketSerializer = new KetSerializer();
      const serializedKet = ketSerializer.serialize(
        new Struct(),
        editor.drawingEntitiesManager,
        undefined,
        false,
        true,
      );

      const result = await this.structService.layout(
        {
          struct: serializedKet,
          output_format: ChemicalMimeType.KET,
        },
        {
          'smart-layout': false,
        },
      );

      deleteAllEntitiesOnCanvas();
      await parseAndAddMacromoleculesOnCanvas(
        result.struct,
        this.structService,
        true,
      );
    }, this.eventBus);
  }

  async layout(): Promise<void> {
    if (globalThis.isPolymerEditorTurnedOn) {
      throw new Error('Layout is not available in macro mode');
    }

    await runAsyncAction<void>(async () => {
      const struct = await this._indigo.layout(
        this.editor.struct(),
        this.editor.serverSettings,
      );
      const ketSerializer = new KetSerializer();
      await this.setMolecule(ketSerializer.serialize(struct));
    }, this.eventBus);
  }

  async aromatize(): Promise<void> {
    if (globalThis.isPolymerEditorTurnedOn) {
      throw new Error('Aromatize is not available in macro mode');
    }

    await runAsyncAction<void>(async () => {
      const struct = await this._indigo.aromatize(this.editor.struct());
      const ketSerializer = new KetSerializer();
      await this.setMolecule(ketSerializer.serialize(struct), {
        preserveCanvasPosition: true,
      });
    }, this.eventBus);
  }

  async dearomatize(): Promise<void> {
    if (globalThis.isPolymerEditorTurnedOn) {
      throw new Error('Dearomatize is not available in macro mode');
    }

    await runAsyncAction<void>(async () => {
      const struct = await this._indigo.dearomatize(this.editor.struct());
      const ketSerializer = new KetSerializer();
      await this.setMolecule(ketSerializer.serialize(struct), {
        preserveCanvasPosition: true,
      });
    }, this.eventBus);
  }

  async calculate(options?: CalculateData): Promise<CalculateResult> {
    if (globalThis.isPolymerEditorTurnedOn) {
      throw new Error('Calculate is not available in macro mode');
    }
    return await this._indigo.calculate(this.editor.struct(), options);
  }

  /**
  @param {number} value - in a range [ZoomTool.instance.MINZOOMSCALE, ZoomTool.instance.MAXZOOMSCALE]
  */
  setZoom(value: number) {
    const editor = provideEditorInstance();
    if (editor && value) editor.zoomTool.zoomTo(value);
  }

  setMode(mode: SupportedModes) {
    const editor = provideEditorInstance();
    if (!editor || !mode) {
      return;
    }

    editor.events.selectMode.dispatch(ModeTypes[mode]);
    editor.events.layoutModeChange.dispatch(ModeTypes[mode]);
  }

  exportImage(format: SupportedImageFormats, params?: ExportImageParams) {
    const editor = provideEditorInstance();
    const fileName = 'ketcher';
    let blobPart: string | undefined;

    if (format === 'svg' && editor?.canvas) {
      blobPart = getSvgFromDrawnStructures(
        editor.canvas,
        'file',
        params?.margin,
      );
    }
    if (!blobPart) {
      throw new Error('Cannot export image');
    }

    const blob = new Blob([blobPart], {
      type: BlobTypes[format],
    });
    saveAs(blob, `${fileName}.${format}`);
  }

  recognize(image: Blob, version?: string): Promise<Struct> {
    if (globalThis.isPolymerEditorTurnedOn) {
      throw new Error('Recognize is not available in macro mode');
    }
    return this._indigo.recognize(image, { version });
  }

  async generateImage(
    data: string,
    options?: GenerateImageOptions,
  ): Promise<Blob> {
    const { outputFormat = 'png', ...imageOptions } = (options ??
      {}) as Partial<GenerateImageOptions>;
    let meta: string;

    switch (outputFormat) {
      case 'svg': {
        meta = 'image/svg+xml';
        break;
      }

      case 'png':
      default: {
        meta = 'image/png';
      }
    }
    const serverSettings = this.editor.serverSettings;

    const base64 = await this.structService.generateImageAsBase64(data, {
      ...serverSettings,
      ...imageOptions,
      outputFormat: outputFormat === 'svg' ? 'svg' : 'png',
    });
    const byteCharacters = atob(base64);
    const byteNumbers = new Array(byteCharacters.length);
    for (let i = 0; i < byteCharacters.length; i++) {
      byteNumbers[i] = byteCharacters.charCodeAt(i);
    }
    const byteArray = new Uint8Array(byteNumbers);
    const blob = new Blob([byteArray], { type: meta });
    return blob;
  }

  public reinitializeIndigo(structService: StructService) {
    this.structService = structService;
    this._indigo = new Indigo(structService);
  }

  public sendCustomAction(name: string) {
    this.eventBus.emit('CUSTOM_BUTTON_PRESSED', name);
  }

  /**
  Converts raw monomer data to KET format before it is sent to the editor.

  @throws {Error} When conversion fails or the server rejects the payload.
    The thrown message is prefixed with
    "Monomer item could not be loaded because of an error: ".
  */
  public async ensureMonomersLibraryDataInKetFormat(
    rawMonomersData: string | JSON,
    parameters?: UpdateMonomersLibraryParams,
  ) {
    const serverSettings = this.editor.serverSettings;
    const rawMonomersDataString = ensureString(rawMonomersData);
    const format =
      parameters?.format ?? identifyStructFormat(rawMonomersDataString);
    let dataInKetFormat: string | JSON;

    if (format === SupportedFormat.ket) {
      dataInKetFormat = rawMonomersDataString;
    } else {
      try {
        const convertResult = await this.structService.convert(
          {
            struct: rawMonomersDataString,
            input_format: MONOMER_LIBRARY_FORMAT_OPTIONS.inputFormat,
            output_format: MONOMER_LIBRARY_FORMAT_OPTIONS.outputFormat,
          },
          {
            ...serverSettings,
            outputContentType: MONOMER_LIBRARY_FORMAT_OPTIONS.outputContentType,
            'request-timeout': MONOMER_LIBRARY_CONVERT_TIMEOUT_MS,
          },
        );

        dataInKetFormat = convertResult.struct;
      } catch (error: unknown) {
        const originalMessage =
          error instanceof Error ? error.message : String(error);
        throw new MonomerLibraryConvertError(
          `Monomer item could not be loaded because of an error: ${originalMessage}`,
          error instanceof Error ? error : undefined,
        );
      }
    }

    return dataInKetFormat;
  }

  public async ensureMonomersLibraryDataInSdfFormat(
    rawMonomersData: string | JSON,
    params?: UpdateMonomersLibraryParams,
  ) {
    const rawMonomersDataString = ensureString(rawMonomersData);
    const format =
      params?.format ?? identifyStructFormat(rawMonomersDataString);

    if (format === SupportedFormat.sdf || format === SupportedFormat.sdfV3000) {
      return rawMonomersDataString;
    }

    const convertResult = await this.indigo.convert(rawMonomersDataString, {
      ...MONOMER_LIBRARY_FORMAT_OPTIONS,
      monomerLibrarySavingMode: 'sdf',
      molfileSavingSkipDate: 'true',
    });

    return convertResult.struct;
  }

  public async updateMonomersLibrary(
    rawMonomersData: string | JSON,
    parameters?: UpdateMonomersLibraryParams,
  ) {
    const editor = provideEditorInstance();

    ketcherProvider.getKetcher(this.id);

    if (!editor) {
      throw new Error(
        'Updating monomer library in small molecules mode is not allowed, please switch to macromolecules mode',
      );
    }

    // A default load still in flight would otherwise resolve afterwards and
    // overwrite this update with its own wholesale library replace.
    await editor.ensureDefaultMonomersLibraryLoaded();

    const dataInKetFormat = await this.ensureMonomersLibraryDataInKetFormat(
      rawMonomersData,
      parameters,
    );

    const dataInSdfFormat = await this.ensureMonomersLibraryDataInSdfFormat(
      rawMonomersData,
      parameters,
    );

    editor.updateMonomersLibrary(
      dataInKetFormat,
      undefined,
      parameters?.shouldPersist,
    );
    if (
      SettingsManager.persistMonomerLibraryUpdates &&
      parameters?.shouldPersist
    ) {
      const updateString = ensureString(dataInKetFormat);
      SettingsManager.addMonomerLibraryUpdate(updateString);
    }
    if (parameters?.needDispatchLibraryUpdateEvent) {
      this.libraryUpdateEvent.dispatch(dataInSdfFormat);
    }
  }

  public async replaceMonomersLibrary(
    rawMonomersData: string | JSON,
    params?: UpdateMonomersLibraryParams,
  ) {
    const editor = provideEditorInstance();

    ketcherProvider.getKetcher(this.id);

    if (!editor) {
      throw new Error(
        'Updating monomer library in small molecules mode is not allowed, please switch to macromolecules mode',
      );
    }

    await editor.ensureDefaultMonomersLibraryLoaded();

    const dataInKetFormat = await this.ensureMonomersLibraryDataInKetFormat(
      rawMonomersData,
      params,
    );

    const dataInSdfFormat = await this.ensureMonomersLibraryDataInSdfFormat(
      rawMonomersData,
      params,
    );

    editor.clearMonomersLibrary();
    editor.updateMonomersLibrary(dataInKetFormat);

    if (params?.needDispatchLibraryUpdateEvent) {
      this.libraryUpdateEvent.dispatch(dataInSdfFormat);
    }

    editor.events.updateMonomersLibrary.dispatch();
  }

  public switchToMacromoleculesMode() {
    const editor = provideEditorInstance();

    if (!editor) {
      KetcherLogger.error('Editor instance is not available');

      return;
    }

    editor.events.switchToMacromoleculesMode.dispatch();
  }

  public switchToMoleculesMode() {
    const editor = provideEditorInstance();

    if (!editor) {
      KetcherLogger.error('Editor instance is not available');

      return;
    }

    editor.events.switchToMoleculesMode.dispatch();
  }
}
