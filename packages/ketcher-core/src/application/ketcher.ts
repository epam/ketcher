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
} from 'domain/services';

import {
  type Editor,
  getSelectionFromStruct,
  MonomerLibraryConvertError,
} from './editor';

import { provideEditorInstance } from './editor/editorSingleton';
import { Indigo } from 'application/indigo';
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
  parseAndAddMacromoleculesOnCanvas,
  prepareStructToRender,
} from './utils';
import { type EditorSelection, EditorType } from './editor/editor.types';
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
import type { ISettingsService, Settings } from 'application/settings';
import { getStructure } from 'application/getStructure';

type SetMoleculeOptions = {
  position?: { x: number; y: number };
  needZoom?: boolean;
  preserveCanvasPosition?: boolean;
};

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

    // Subscribe to settings changes if settings service is provided
    if (this.#settingsService) {
      this.#settingsService.subscribe((newSettings) => {
        this.#onSettingsChanged(newSettings);
      });
    }
  }

  /**
  Handle settings changes from settings service.
  Macro mode's renderers already read `SettingsService` live at render time
  (see `AtomRenderer`/`BondRenderer`/`StereoFlagRenderer`), but that only
  picks up the new value on the next Command-driven redraw - already-rendered
  atom labels (text, color, font), bonds (geometry, stereo wedges/hashes,
  aromatic circles), and stereo flags (ABS/AND/OR/Mixed box visibility and
  label text) never get touched by a settings change alone. Force that
  redraw here for the macro editor registered for this ketcher instance, if
  any.
  */
  #onSettingsChanged(settings: Settings): void {
    KetcherLogger.info('Settings changed', settings);

    try {
      const macroEditor = provideEditorInstance();
      if (macroEditor.ketcherId === this._id) {
        macroEditor.renderersContainer.redrawAtomLabels();
        macroEditor.renderersContainer.redrawBonds();
        macroEditor.renderersContainer.redrawStereoFlags();
      }
    } catch {
      // No macro editor instance registered (e.g. micro-only usage).
    }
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
    if (globalThis.isPolymerEditorTurnedOn) {
      throw new Error('SDF format is not available in macro mode');
    }
    const format =
      molfileFormat === 'v2000'
        ? SupportedFormat.sdf
        : SupportedFormat.sdfV3000;
    return getStructure(
      this.id,
      this.#formatterFactory,
      this.editor.struct(),
      format,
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
        deleteAllEntitiesOnCanvas();
        await parseAndAddMacromoleculesOnCanvas(
          structString,
          this.structService,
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

        await parseAndAddMacromoleculesOnCanvas(
          structString,
          this.structService,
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

      const settings = this.settingsService?.getSettings();

      const result = await this.structService.layout(
        {
          struct: serializedKet,
          output_format: ChemicalMimeType.KET,
        },
        {
          // Ring arrangement is a fixed geometric layout, not Indigo's
          // heuristic "smart" layout - the user's smart-layout setting has
          // no meaning here and must not affect it.
          'smart-layout': false,
          'reaction-component-margin-size':
            settings?.reactionComponentMarginSize,
          'reaction-component-margin-size-unit':
            settings?.reactionComponentMarginSizeUnit,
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
