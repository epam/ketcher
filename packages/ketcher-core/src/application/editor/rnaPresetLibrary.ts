import { cloneDeep, isEqual, pick } from 'lodash';
import {
  type IKetIdtAliases,
  type IKetMacromoleculesContent,
  type IKetMonomerGroupTemplate,
  type IKetMonomerTemplate,
  KetMonomerGroupTemplateClass,
  KetNodeType,
  KetTemplateType,
} from 'application/formatters/types/ket';
import {
  ChemicalMimeType,
  type ConvertData,
  type ConvertResult,
} from 'domain/services';
import {
  setMonomerGroupTemplatePrefix,
  setMonomerTemplatePrefix,
} from 'domain/serializers/ket/helpers';
import type { MonomerItemType } from 'domain/types';
import {
  getDisallowedModificationTypes,
  getTooLongIdtAliasEntries,
  isValidBilnAlias,
  isValidHelmAlias,
  isValidHelmAliasLength,
  isValidIdtAlias,
  isValidModificationTypes,
  MONOMER_GROUP_TEMPLATE_NAME_MAX_LENGTH,
} from '../../utilities/monomers';
import { validateMonomerName } from './helpers';

export type RnaPresetLibraryUpdateContext = { presetRef: string } & (
  | { mode: 'create'; sourcePresetRef?: never; sourcePreset?: never }
  | {
      mode: 'instance' | 'duplicate' | 'all' | 'library';
      sourcePresetRef: string;
      /** Validates a cache-only source without publishing its editable record. */
      sourcePreset?: IKetMonomerGroupTemplate;
    }
);

export type RnaPresetLibraryUpdate = {
  data: string | JSON;
  presetContext: RnaPresetLibraryUpdateContext;
};

export const getRnaPresetCopyCode = (
  mode: RnaPresetLibraryUpdateContext['mode'],
  sourceCode?: string,
) =>
  sourceCode !== undefined && (mode === 'duplicate' || mode === 'instance')
    ? `${sourceCode}_Copy`
    : undefined;

export const isValidRnaPresetCopyCode = (
  code: string,
  mode: RnaPresetLibraryUpdateContext['mode'],
  sourceCode?: string,
) => {
  const copyCode = getRnaPresetCopyCode(mode, sourceCode);
  return (
    copyCode !== undefined &&
    code === copyCode &&
    code.length <= MONOMER_GROUP_TEMPLATE_NAME_MAX_LENGTH
  );
};

export type RnaPresetLibraryMetadata = {
  componentOwners: Set<string>;
  lineages: Map<string, string>;
  aliasOwners?: Map<string, ReadonlyMap<string, string>>;
};

/** Projects preset references for sequence conversion without changing the library. */
export const prepareRnaPresetLibraryConversion = (
  library: IKetMacromoleculesContent,
  componentOwners: ReadonlySet<string>,
  data: ConvertData,
) => {
  const inputFormat = data.input_format;
  const isAxoLabsExport =
    data.output_format === ChemicalMimeType.AXOLABS &&
    data.struct.trimStart().startsWith('{');
  if (
    !isAxoLabsExport &&
    (data.output_format !== ChemicalMimeType.KET ||
      data.struct.trimStart().startsWith('{') ||
      (inputFormat !== undefined &&
        ![
          ChemicalMimeType.UNKNOWN,
          ChemicalMimeType.FASTA,
          ChemicalMimeType.SEQUENCE,
          ChemicalMimeType.PeptideSequenceThreeLetter,
          ChemicalMimeType.RNA,
          ChemicalMimeType.DNA,
          ChemicalMimeType.PEPTIDE,
          ChemicalMimeType.IDT,
          ChemicalMimeType.AXOLABS,
          ChemicalMimeType.HELM,
          ChemicalMimeType.BILN,
        ].includes(inputFormat)))
  ) {
    return undefined;
  }
  const aliasFields = [
    'alias',
    'aliasHELM',
    'aliasBILN',
    'aliasAxoLabs',
    'idtAliases',
  ] as const;
  const aliases = new Map<
    string,
    {
      id: string;
      fields: Pick<IKetMonomerTemplate, (typeof aliasFields)[number]>;
    }
  >();
  const convertedLibrary = { ...library };
  componentOwners.forEach((ref) => {
    const template = library[ref];
    if (
      template?.type !== KetTemplateType.MONOMER_TEMPLATE ||
      !('atoms' in template)
    ) {
      return;
    }
    aliases.set(ref, {
      id: template.id,
      fields: cloneDeep(pick(template, aliasFields)),
    });
    const projected = { ...template, alias: template.id };
    delete projected.aliasHELM;
    delete projected.aliasBILN;
    delete projected.aliasAxoLabs;
    delete projected.idtAliases;
    convertedLibrary[ref] = projected;
  });
  if (isAxoLabsExport) {
    const excludedGroups = new Set<string>();
    Object.entries(library).forEach(([ref, template]) => {
      if (
        template?.type === KetTemplateType.MONOMER_GROUP_TEMPLATE &&
        !template.aliasAxoLabs
      ) {
        excludedGroups.add(ref);
        delete convertedLibrary[ref];
      }
    });
    convertedLibrary.root = {
      ...library.root,
      templates: library.root.templates.filter(
        ({ $ref }) => !excludedGroups.has($ref),
      ),
    };
    const content: IKetMacromoleculesContent = JSON.parse(data.struct);
    const projectedAliases = new Set<string>();
    aliases.forEach(({ id }, ref) => {
      const template = content[ref];
      if (
        template?.type !== KetTemplateType.MONOMER_TEMPLATE ||
        !('atoms' in template) ||
        template.id !== id
      ) {
        return;
      }
      template.alias = id;
      delete template.aliasHELM;
      delete template.aliasBILN;
      delete template.aliasAxoLabs;
      delete template.idtAliases;
      projectedAliases.add(id);
    });
    content.root.nodes.forEach(({ $ref }) => {
      const node = content[$ref];
      if (
        node?.type === KetNodeType.MONOMER &&
        projectedAliases.has(node.templateId)
      ) {
        node.alias = node.templateId;
      }
    });
    return {
      data: { ...data, struct: JSON.stringify(content) },
      library: convertedLibrary,
      restore: (result: ConvertResult): ConvertResult => result,
    };
  }
  if (aliases.size === 0) return undefined;

  return {
    data,
    library: convertedLibrary,
    restore: (result: ConvertResult): ConvertResult => {
      const content: IKetMacromoleculesContent = JSON.parse(result.struct);
      const restoredAliases = new Map<string, string>();
      let changed = false;
      aliases.forEach(({ id, fields }, ref) => {
        const template = content[ref];
        if (
          template?.type !== KetTemplateType.MONOMER_TEMPLATE ||
          !('atoms' in template) ||
          template.id !== id ||
          template.alias !== id
        ) {
          return;
        }
        const previous = pick(template, aliasFields);
        Object.assign(template, {
          ...fields,
          ...pick(
            template,
            aliasFields.filter((field) => field !== 'alias'),
          ),
        });
        template.alias = fields.alias;
        changed ||= !isEqual(previous, pick(template, aliasFields));
        restoredAliases.set(id, fields.alias ?? id);
      });
      if (restoredAliases.size === 0) return result;
      content.root.nodes.forEach(({ $ref }) => {
        const node = content[$ref];
        if (
          node?.type === KetNodeType.MONOMER &&
          node.alias === node.templateId
        ) {
          const alias = restoredAliases.get(node.templateId);
          if (alias === undefined) return;
          changed ||= node.alias !== alias;
          node.alias = alias;
        }
      });
      return changed ? { ...result, struct: JSON.stringify(content) } : result;
    },
  };
};

type Alias = { field: string; value: string; namespace: 'idt' | 'axoLabs' };

const getAliasKey = ({ namespace, field, value }: Alias) =>
  JSON.stringify([namespace, field, value]);

const getAliases = (definition: {
  idtAliases?: IKetIdtAliases;
  aliasAxoLabs?: string;
}): Alias[] => {
  const aliases: Alias[] = [];
  const add = (
    field: string,
    value: string | undefined,
    namespace: Alias['namespace'],
  ) => {
    if (value) aliases.push({ field, value, namespace });
  };
  add('base', definition.idtAliases?.base, 'idt');
  add('internal', definition.idtAliases?.modifications?.internal, 'idt');
  add('endpoint3', definition.idtAliases?.modifications?.endpoint3, 'idt');
  add('endpoint5', definition.idtAliases?.modifications?.endpoint5, 'idt');
  add('aliasAxoLabs', definition.aliasAxoLabs, 'axoLabs');
  return aliases;
};

const validateIdtAliases = (idtAliases?: IKetIdtAliases) => {
  if (
    idtAliases &&
    (!idtAliases.base ||
      getAliases({ idtAliases }).some(({ value }) => !isValidIdtAlias(value)) ||
      getTooLongIdtAliasEntries(idtAliases).length > 0)
  ) {
    throw new Error('The RNA preset contains invalid IDT aliases.');
  }
};

const getGroup = (library: IKetMacromoleculesContent, ref: string) => {
  const definition = library[ref];
  if (
    definition?.type !== KetTemplateType.MONOMER_GROUP_TEMPLATE ||
    definition.class !== KetMonomerGroupTemplateClass.RNA ||
    !library.root.templates.some(({ $ref }) => $ref === ref)
  ) {
    throw new Error('The original RNA preset is no longer available.');
  }
  return definition as IKetMonomerGroupTemplate;
};

/** Prepares an immutable preset version without changing the standalone monomer index. */
export const prepareRnaPresetLibraryUpdate = (
  library: IKetMacromoleculesContent,
  incoming: IKetMacromoleculesContent,
  context: RnaPresetLibraryUpdateContext,
  metadata: RnaPresetLibraryMetadata,
  monomers: readonly MonomerItemType[],
  phase: 'live' | 'journal' = 'live',
) => {
  const group = getGroup(incoming, context.presetRef);
  const sourcePreset = context.sourcePreset;
  // An independently named copy keeps its captured Code policy across host
  // replacements. Its new lineage still competes with every current group.
  const independentCopy =
    phase === 'journal' &&
    context.mode !== 'create' &&
    sourcePreset &&
    group.name !== sourcePreset.name;
  if (
    context.mode !== 'create' &&
    sourcePreset &&
    (sourcePreset.type !== KetTemplateType.MONOMER_GROUP_TEMPLATE ||
      sourcePreset.class !== KetMonomerGroupTemplateClass.RNA ||
      typeof sourcePreset.id !== 'string' ||
      !sourcePreset.id ||
      context.sourcePresetRef === context.presetRef ||
      context.sourcePresetRef !==
        setMonomerGroupTemplatePrefix(sourcePreset.id) ||
      typeof sourcePreset.name !== 'string' ||
      !sourcePreset.name.trim() ||
      (!library[context.sourcePresetRef] &&
        library.root.templates.some(
          ({ $ref }) => $ref === context.sourcePresetRef,
        )) ||
      (!independentCopy &&
        library[context.sourcePresetRef] &&
        !isEqual(library[context.sourcePresetRef], sourcePreset)))
  ) {
    throw new Error('The original RNA preset has changed.');
  }
  const currentSource =
    context.mode === 'create'
      ? undefined
      : library[context.sourcePresetRef] || !sourcePreset
        ? getGroup(library, context.sourcePresetRef)
        : sourcePreset;
  const source = independentCopy ? sourcePreset : currentSource;
  const inheritsAliases =
    (context.mode === 'all' || context.mode === 'library') &&
    source?.name === group.name;
  if (
    library[context.presetRef] ||
    !group.id ||
    context.presetRef !== setMonomerGroupTemplatePrefix(group.id) ||
    (!inheritsAliases &&
      !validateMonomerName(group.name).isValid &&
      !isValidRnaPresetCopyCode(group.name, context.mode, source?.name))
  ) {
    throw new Error(
      'The RNA preset must have a valid code and a fresh group identity.',
    );
  }
  const lineage = inheritsAliases
    ? (metadata.lineages.get(context.sourcePresetRef) ??
      context.sourcePresetRef)
    : context.presetRef;
  const existingGroups = library.root.templates
    .filter(
      ({ $ref }) =>
        library[$ref]?.type === KetTemplateType.MONOMER_GROUP_TEMPLATE,
    )
    .map(({ $ref }) => ({ ref: $ref, group: getGroup(library, $ref) }));
  if (
    context.mode !== 'create' &&
    sourcePreset &&
    (!library[context.sourcePresetRef] || independentCopy)
  ) {
    existingGroups.push({
      ref: context.sourcePresetRef,
      group: sourcePreset,
    });
  }
  const isSameLineage = (ref: string) =>
    inheritsAliases && (metadata.lineages.get(ref) ?? ref) === lineage;
  if (
    existingGroups.some(
      ({ ref, group: existing }) =>
        existing.name === group.name && !isSameLineage(ref),
    )
  ) {
    throw new Error('An RNA preset with this code already exists.');
  }

  const componentRefs = new Set(group.templates.map(({ $ref }) => $ref));
  const allowedRefs = new Set([context.presetRef, ...componentRefs]);
  const payloadRefs = incoming.root.templates.map(({ $ref }) => $ref);
  if (
    componentRefs.size !== group.templates.length ||
    payloadRefs.length !== allowedRefs.size ||
    new Set(payloadRefs).size !== payloadRefs.length ||
    payloadRefs.some((ref) => !allowedRefs.has(ref)) ||
    Object.keys(incoming).some((ref) => ref !== 'root' && !allowedRefs.has(ref))
  ) {
    throw new Error(
      'The RNA preset update must contain only its group and component definitions.',
    );
  }
  const newComponentRefs: string[] = [];
  componentRefs.forEach((ref) => {
    const component = incoming[ref];
    if (
      component?.type !== KetTemplateType.MONOMER_TEMPLATE ||
      !component.id ||
      ref !== setMonomerTemplatePrefix(component.id)
    ) {
      throw new Error(
        'The RNA preset contains an invalid component reference.',
      );
    }
    if (library[ref]) {
      if (!isEqual(library[ref], component)) {
        throw new Error(
          'An existing RNA preset component cannot be overwritten.',
        );
      }
      return;
    }
    validateComponent(component as IKetMonomerTemplate);
    newComponentRefs.push(ref);
  });
  if (
    group.connections?.some(
      ({ endpoint1, endpoint2 }) =>
        !endpoint1.templateId ||
        !componentRefs.has(endpoint1.templateId) ||
        !endpoint2.templateId ||
        !componentRefs.has(endpoint2.templateId),
    )
  ) {
    throw new Error('The RNA preset contains an invalid component connection.');
  }

  validateIdtAliases(group.idtAliases);
  const sourceAliases = source ? getAliases(source) : [];
  const aliasOwners = new Map(metadata.aliasOwners?.get(lineage));
  const getAliasOwner = (ownerLineage: string, alias: Alias) =>
    (ownerLineage === lineage
      ? aliasOwners
      : metadata.aliasOwners?.get(ownerLineage)
    )?.get(getAliasKey(alias)) ?? ownerLineage;
  if (
    inheritsAliases &&
    sourcePreset &&
    !library[context.sourcePresetRef] &&
    sourceAliases.length
  ) {
    const [donor, ...otherDonors] = existingGroups.filter(
      ({ ref, group: existing }) =>
        ref !== context.sourcePresetRef &&
        isEqual(getAliases(existing), sourceAliases),
    );
    if (donor) {
      const donorLineage = metadata.lineages.get(donor.ref) ?? donor.ref;
      if (
        otherDonors.every(({ ref }) =>
          sourceAliases.every(
            (alias) =>
              getAliasOwner(metadata.lineages.get(ref) ?? ref, alias) ===
              getAliasOwner(donorLineage, alias),
          ),
        )
      ) {
        sourceAliases.forEach((alias) => {
          aliasOwners.set(
            getAliasKey(alias),
            getAliasOwner(donorLineage, alias),
          );
        });
      }
    }
  }
  getAliases(group).forEach((alias) => {
    const conflicts = (other: Alias) =>
      alias.namespace === other.namespace && alias.value === other.value;
    const inherited =
      inheritsAliases &&
      sourceAliases.some(
        (other) => alias.field === other.field && conflicts(other),
      );
    if (
      monomers.some((monomer) =>
        getAliases(monomer.props ?? monomer).some(conflicts),
      ) ||
      existingGroups.some(({ ref, group: existing }) => {
        const existingAliases = getAliases(existing);
        return (
          existingAliases.some(conflicts) &&
          !(
            inherited &&
            getAliasOwner(lineage, alias) ===
              getAliasOwner(metadata.lineages.get(ref) ?? ref, alias) &&
            existingAliases.some(
              (other) => alias.field === other.field && conflicts(other),
            )
          )
        );
      })
    ) {
      throw new Error(`RNA preset alias collision: ${alias.value}.`);
    }
  });
  return { group, newComponentRefs, lineage, aliasOwners };
};

export const prepareRnaPresetLibraryUpdates = (
  library: IKetMacromoleculesContent,
  updates: readonly {
    library: IKetMacromoleculesContent;
    context: RnaPresetLibraryUpdateContext;
  }[],
  metadata: RnaPresetLibraryMetadata | undefined,
  monomers: readonly MonomerItemType[],
  phase: 'live' | 'journal' = 'live',
) => {
  const stagedLibrary = Object.assign({}, library);
  stagedLibrary.root = {
    ...library.root,
    templates: [...library.root.templates],
  };
  const stagedMetadata: RnaPresetLibraryMetadata = {
    componentOwners: new Set(metadata?.componentOwners),
    lineages: new Map(metadata?.lineages),
    aliasOwners: new Map(metadata?.aliasOwners),
  };
  const refs: string[] = [];
  updates.forEach(({ library: incoming, context }) => {
    const { group, newComponentRefs, lineage, aliasOwners } =
      prepareRnaPresetLibraryUpdate(
        stagedLibrary,
        incoming,
        context,
        stagedMetadata,
        monomers,
        phase,
      );
    newComponentRefs.forEach((ref) => {
      stagedLibrary[ref] = incoming[ref];
      stagedLibrary.root.templates.push({ $ref: ref });
      stagedMetadata.componentOwners.add(ref);
      refs.push(ref);
    });
    stagedLibrary[context.presetRef] = group;
    stagedLibrary.root.templates.push({ $ref: context.presetRef });
    stagedMetadata.lineages.set(context.presetRef, lineage);
    if (aliasOwners.size) stagedMetadata.aliasOwners?.set(lineage, aliasOwners);
    refs.push(context.presetRef);
  });
  return { library: stagedLibrary, metadata: stagedMetadata, refs };
};

function validateComponent(component: IKetMonomerTemplate) {
  if (
    !isValidModificationTypes(component.modificationTypes) ||
    getDisallowedModificationTypes(component.modificationTypes).length > 0 ||
    (component.aliasHELM &&
      (!isValidHelmAlias(component.aliasHELM) ||
        !isValidHelmAliasLength(component.aliasHELM))) ||
    (component.aliasBILN && !isValidBilnAlias(component.aliasBILN))
  ) {
    throw new Error('The RNA preset contains invalid component properties.');
  }
  validateIdtAliases(component.idtAliases);
}
