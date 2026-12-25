import omit from 'lodash/omit';
import {
  buildRnaPresetConnections,
  getRnaPresetPhosphatePosition,
  IKetIdtAliases,
  IRnaLabeledPreset,
  IRnaPreset,
  MonomerItemType,
  RnaPresetWithOptionalFields,
  setAmbiguousMonomerTemplatePrefix,
  setMonomerTemplatePrefix,
} from 'ketcher-core';

// Only the monomer id is used to match presets, never the monomer's struct
// (a class instance that Immer's Draft<T> can't type accurately). Typing on
// this narrower shape lets an Immer draft array satisfy it structurally,
// with no cast, since every field below is plain data.
type PresetIdentitySource = {
  sugar?: Pick<MonomerItemType, 'props'>;
  base?: Pick<MonomerItemType, 'props'>;
  phosphate?: Pick<MonomerItemType, 'props'>;
  idtAliases?: IKetIdtAliases;
};

// Identifies a preset by its component monomer ids. Returns null when any
// component is missing (a preset can be saved with only sugar+base or
// sugar+phosphate), so that two incomplete presets never match each other
// through an empty-string placeholder.
const getPresetComponentsKey = (
  preset: PresetIdentitySource,
): string | null => {
  const getComponentId = (monomer?: Pick<MonomerItemType, 'props'>) =>
    monomer?.props?.id;
  const ids = [
    getComponentId(preset.sugar),
    getComponentId(preset.base),
    getComponentId(preset.phosphate),
  ];

  return ids.some((id) => !id) ? null : ids.join('|');
};

// A freshly saved custom preset has no IDT alias of its own. When it is built
// from the same sugar/base/phosphate monomers as one of the default library
// presets, reuse that preset's IDT alias so the preview tooltip shows it
// (see #5227).
export const deriveIdtAliasFromDefaults = (
  preset: IRnaPreset,
  defaultPresets: ReadonlyArray<PresetIdentitySource>,
): IKetIdtAliases | undefined => {
  if (preset.idtAliases) {
    return undefined;
  }

  const presetKey = getPresetComponentsKey(preset);
  if (presetKey === null) {
    return undefined;
  }

  const matchingDefaultPreset = defaultPresets.find(
    (defaultPreset) => getPresetComponentsKey(defaultPreset) === presetKey,
  );

  return matchingDefaultPreset?.idtAliases;
};

// transform preset from IRnaPreset to IRnaLabeledPreset
export const transformRnaPresetToRnaLabeledPreset = (
  rnaPreset: IRnaPreset,
): IRnaLabeledPreset => {
  const fieldsToLabel = ['sugar', 'base', 'phosphate'];
  const rnaLabeledPreset = omit(rnaPreset, fieldsToLabel) as IRnaLabeledPreset;

  rnaLabeledPreset.templates = [];
  for (const monomerName of fieldsToLabel) {
    const monomerLibraryItem = rnaPreset[monomerName];
    const templateId = monomerLibraryItem?.props?.id ?? monomerLibraryItem?.id;

    if (!templateId) continue;

    rnaLabeledPreset.templates.push({
      $ref: monomerLibraryItem.isAmbiguous
        ? setAmbiguousMonomerTemplatePrefix(templateId)
        : setMonomerTemplatePrefix(templateId),
    });
  }

  rnaLabeledPreset.connections = buildRnaPresetConnections(
    rnaPreset as RnaPresetWithOptionalFields,
    getRnaPresetPhosphatePosition(rnaPreset as RnaPresetWithOptionalFields),
  );

  return rnaLabeledPreset;
};
