import { provideEditorInstance } from 'application/editor/editorSingleton';
import type { Struct } from 'domain/entities';
import {
  FormatterFactory,
  SupportedFormat,
  identifyStructFormat,
} from './formatters';
import type { Ketcher } from './ketcher';
import type { StructService } from 'domain/services';
import { ChemicalMimeType } from 'domain/services/struct/structService.types';
import { SequenceType } from 'domain/entities/monomer-chains/types';
import { EditorHistory } from './editor/internal';
import { KetSerializer } from 'domain/serializers';
import { assert, SettingsManager } from 'utilities';

export type MacromoleculesImportFormat =
  | 'Sequence'
  | 'FASTA'
  | 'HELM'
  | 'KET'
  | 'MOLV3000';

export type SelfDescribingMacromoleculesImportFormat =
  | 'HELM'
  | 'KET'
  | 'MOLV3000';

/**
Formats that need no polymerType/letterCode hint because the content
identifies itself (KET and Molfile V3000 are recognized by
`identifyStructFormat`/Indigo, HELM by Indigo). Shared by
`resolveMacromoleculesImportFormat` and `Ketcher.getDuplex`, which both
reject `polymerType`/`letterCode` alongside one of these formats.
*/
export function isSelfDescribingMacromoleculesFormat(
  format: MacromoleculesImportFormat | undefined,
): format is SelfDescribingMacromoleculesImportFormat {
  return format === 'HELM' || format === 'KET' || format === 'MOLV3000';
}
export type MacromoleculesImportPolymerType = 'RNA' | 'DNA' | 'Peptide';
export type MacromoleculesImportLetterCode = '1-letter' | '3-letter';

export type MacromoleculesImportHintOptions = {
  format?: MacromoleculesImportFormat;
  polymerType?: MacromoleculesImportPolymerType;
  letterCode?: MacromoleculesImportLetterCode;
};

// No ChemicalMimeType override: a hint only ever contributes a `sequence-type`
// (see below). `{}` still distinguishes "a hint resolved" (self-describing
// format, e.g. HELM/KET/MOLV3000) from `undefined` ("no hint given"), though
// both currently behave the same way in `convertMacromoleculesStringToKet`.
export type MacromoleculesFormatOverride = {
  sequenceType?: SequenceType;
};

const SEQUENCE_TYPE_BY_POLYMER_TYPE: Record<
  MacromoleculesImportPolymerType,
  SequenceType
> = {
  RNA: SequenceType.RNA,
  DNA: SequenceType.DNA,
  Peptide: SequenceType.PEPTIDE,
};

/**
Resolves `setMolecule`/`addFragment`'s optional `format`/`polymerType`/
`letterCode` hints. `identifyStructFormat` already recognizes KET and Molfile
V3000 content on its own, and Indigo recognizes HELM, Molfile, and FASTA
content (the `>` prefix) on its own too, given the bare string with no
`input_format` - so the only thing a hint ever contributes is `polymerType`
disambiguating a plain, polymer-type-ambiguous Sequence/FASTA string, passed
through as Indigo's `sequence-type` option (confirmed against the standalone
Indigo build: Indigo auto-detects 1-letter vs. 3-letter Peptide notation from
the content itself, so `letterCode` does not need to feed `sequence-type`
either - it is validated only, same as before). Returns `undefined` when no
hint was given. Throws for a combination outside the supported set
(Sequence×{RNA,DNA,Peptide-1-letter,Peptide-3-letter}, FASTA×{RNA,DNA,Peptide},
or KET/MOLV3000/HELM on their own) rather than silently falling back to
auto-detection.
*/
export function resolveMacromoleculesImportFormat(
  options?: MacromoleculesImportHintOptions,
): MacromoleculesFormatOverride | undefined {
  const { format, polymerType, letterCode } = options ?? {};

  if (format === undefined && polymerType === undefined) {
    if (letterCode !== undefined) {
      throw new Error(
        'setMolecule/addFragment: "letterCode" requires both "format" and "polymerType" to also be given.',
      );
    }
    return undefined;
  }

  if (isSelfDescribingMacromoleculesFormat(format)) {
    if (polymerType !== undefined || letterCode !== undefined) {
      throw new Error(
        `setMolecule/addFragment: "polymerType"/"letterCode" are not used with format "${format}", which is self-describing.`,
      );
    }
    return {};
  }

  if (format === undefined || polymerType === undefined) {
    throw new Error(
      'setMolecule/addFragment: "format" and "polymerType" must be given together.',
    );
  }

  if (format === 'Sequence') {
    if (letterCode !== undefined && polymerType !== 'Peptide') {
      throw new Error(
        `setMolecule/addFragment: unsupported combination Sequence + ${polymerType} + ${letterCode}.`,
      );
    }

    return { sequenceType: SEQUENCE_TYPE_BY_POLYMER_TYPE[polymerType] };
  }

  if (format === 'FASTA') {
    if (letterCode !== undefined) {
      throw new Error(
        `setMolecule/addFragment: unsupported combination FASTA + ${polymerType} + ${letterCode}.`,
      );
    }

    return { sequenceType: SEQUENCE_TYPE_BY_POLYMER_TYPE[polymerType] };
  }

  throw new Error(`setMolecule/addFragment: unsupported format "${format}".`);
}

export async function prepareStructToRender(
  structStr: string,
  structService: StructService,
  ketcherInstance: Ketcher,
): Promise<Struct> {
  const struct: Struct = await parseStruct(
    structStr,
    structService,
    ketcherInstance,
  );
  struct.initHalfBonds();
  struct.initNeighbors();
  struct.setImplicitHydrogen();
  struct.setStereoLabelsToAtoms();
  struct.markFragments();

  return struct;
}

export function parseStruct(
  structStr: string,
  structService: StructService,
  ketcherInstance: Ketcher,
) {
  const format = identifyStructFormat(structStr);
  const factory = new FormatterFactory(structService);
  const options = ketcherInstance.editor.options();

  const service = factory.create(format, {
    'dearomatize-on-load': options['dearomatize-on-load'],
    ignoreChiralFlag: options.ignoreChiralFlag,
  });
  return service.getStructureFromStringAsync(structStr);
}

export function deleteAllEntitiesOnCanvas() {
  const editor = provideEditorInstance();
  const modelChanges = editor.drawingEntitiesManager.deleteAllEntities();

  EditorHistory.getInstance(editor).update(modelChanges);
  editor.renderersContainer.update(modelChanges);
}

/**
Converts a macromolecules-mode structure string to KET. KET content never
needs a round trip through Indigo, regardless of `formatOverride` - a caller
that passes a hint is still asserting what the string already is, not asking
for a conversion. Anything else is sent to Indigo with no `input_format`, so
Indigo identifies the format itself (Molfile, HELM, FASTA, or a plain
sequence, from the content alone); `formatOverride`'s only contribution is
`sequenceType`, which `setMolecule`/`addFragment`'s `polymerType` hint
resolves to, forwarded as Indigo's `sequence-type` option to disambiguate a
polymer-type-ambiguous plain Sequence/FASTA string. Shared by
`parseAndAddMacromoleculesOnCanvas` (which merges the result into the live
canvas) and `Ketcher.getDuplex` (which merges it into a standalone,
off-canvas `DrawingEntitiesManager` instead).
*/
export async function convertMacromoleculesStringToKet(
  struct: string,
  structService: StructService,
  formatOverride?: MacromoleculesFormatOverride,
): Promise<string> {
  if (identifyStructFormat(struct, true) === SupportedFormat.ket) {
    return struct;
  }

  const dearomatizeOnLoad =
    SettingsManager.getLiveSettings()?.['dearomatize-on-load'];

  const convertResult = await structService.convert(
    {
      struct,
      output_format: ChemicalMimeType.KET,
    },
    {
      'dearomatize-on-load': dearomatizeOnLoad,
      'sequence-type': formatOverride?.sequenceType,
    },
  );

  return convertResult.struct;
}

export async function parseAndAddMacromoleculesOnCanvas(
  struct: string,
  structService: StructService,
  shouldMergeWithLatestHistoryCommand = false,
  formatOverride?: MacromoleculesFormatOverride,
) {
  const editor = provideEditorInstance();
  const ketSerializer = new KetSerializer();
  const ketStruct = await convertMacromoleculesStringToKet(
    struct,
    structService,
    formatOverride,
  );

  const deserialisedKet = ketSerializer.deserializeToDrawingEntities(ketStruct);
  assert(deserialisedKet);
  const { command: modelChanges } =
    deserialisedKet.drawingEntitiesManager.mergeInto(
      editor.drawingEntitiesManager,
    );

  EditorHistory.getInstance(editor).update(
    modelChanges,
    shouldMergeWithLatestHistoryCommand,
  );
  editor.renderersContainer.update(modelChanges);
}
