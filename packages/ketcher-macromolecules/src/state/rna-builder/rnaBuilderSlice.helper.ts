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

// Identifies a preset by its component monomer ids. Returns null when any
// component is missing (a preset can be saved with only sugar+base or
// sugar+phosphate), so that two incomplete presets never match each other
// through an empty-string placeholder.
const getPresetComponentsKey = (preset: IRnaPreset): string | null => {
  const getComponentId = (monomer?: MonomerItemType) => monomer?.props?.id;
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
  defaultPresets: ReadonlyArray<IRnaPreset>,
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
