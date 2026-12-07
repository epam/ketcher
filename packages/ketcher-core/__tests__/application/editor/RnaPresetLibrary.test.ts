import { parseMonomersLibrary } from 'application/editor/helpers';
import { CoreEditor } from 'application/editor';
import { CUSTOM_PRESETS } from 'application/editor/shared/constants';
import { findExactRnaPreset } from 'application/editor/rnaPresetRecognition';
import {
  type RnaPresetLibraryUpdate,
  type RnaPresetLibraryUpdateContext,
  prepareRnaPresetLibraryConversion,
  prepareRnaPresetLibraryUpdates,
  prepareWizardPresetBuilderEdit,
} from 'application/editor/rnaPresetLibrary';
import {
  type IKetMacromoleculesContent,
  type IKetMonomerGroupTemplate,
  KetConnectionType,
  KetMonomerGroupTemplateClass,
  KetNodeType,
  KetTemplateType,
} from 'application/formatters/types/ket';
import { KetMonomerClass } from 'domain/constants/monomers';
import { ChemicalMimeType, type ConvertData } from 'domain/services';
import { AttachmentPointName } from 'domain/types';
import { KETCHER_SAVED_SETTINGS_KEY, SettingsManager } from 'utilities';

const template = (
  id: string,
  alias: string,
  monomerClass = KetMonomerClass.Sugar,
) => {
  const pointCount = monomerClass === KetMonomerClass.Sugar ? 3 : 1;
  return {
    type: KetTemplateType.MONOMER_TEMPLATE,
    id,
    class: monomerClass,
    classHELM: 'RNA',
    alias,
    fullName: `${id} name`,
    naturalAnalogShort: alias,
    aliasHELM: alias,
    aliasBILN: alias,
    aliasAxoLabs: `s${alias}`,
    idtAliases: { base: `r${alias}` },
    modificationTypes: [],
    atoms: [
      { label: 'C', location: [0, 0, 0] },
      ...Array.from({ length: pointCount }, (_, index) => ({
        label: 'H',
        location: [index + 1, 0, 0],
      })),
    ],
    bonds: Array.from({ length: pointCount }, (_, index) => ({
      type: 1,
      atoms: [0, index + 1],
    })),
    attachmentPoints: Array.from({ length: pointCount }, (_, index) => ({
      label: `R${index + 1}`,
      type: ['left', 'right', 'side'][index],
      attachmentAtom: 0,
      leavingGroup: { atoms: [index + 1] },
    })),
  };
};

const group = (id: string, sugarId: string, aliasAxoLabs?: string) => ({
  type: KetTemplateType.MONOMER_GROUP_TEMPLATE,
  class: KetMonomerGroupTemplateClass.RNA,
  id,
  name: id,
  ...(aliasAxoLabs && { aliasAxoLabs }),
  templates: [
    { $ref: `monomerTemplate-${sugarId}` },
    { $ref: 'monomerTemplate-base' },
  ],
  connections: [
    {
      connectionType: KetConnectionType.SINGLE,
      endpoint1: {
        templateId: `monomerTemplate-${sugarId}`,
        attachmentPointId: AttachmentPointName.R3,
      },
      endpoint2: {
        templateId: 'monomerTemplate-base',
        attachmentPointId: AttachmentPointName.R1,
      },
    },
  ],
});

const library = (
  ...definitions: Array<ReturnType<typeof template> | ReturnType<typeof group>>
): IKetMacromoleculesContent =>
  JSON.parse(
    JSON.stringify({
      root: {
        nodes: [],
        connections: [],
        templates: definitions.map(({ type, id }) => ({
          $ref: `${type}-${id}`,
        })),
      },
      ...Object.fromEntries(
        definitions.map((definition) => [
          `${definition.type}-${definition.id}`,
          definition,
        ]),
      ),
    }),
  );

const createConversionFixture = () => {
  const owned = template('owned', 'R');
  const standalone = template('standalone', 'R');
  const base = template('base', 'A', KetMonomerClass.Base);
  const canonical = library(
    standalone,
    owned,
    base,
    group('Known', 'owned', 'A'),
    group('Copy', 'owned'),
  );
  const document = {
    root: {
      nodes: [{ $ref: 'ownedNode' }, { $ref: 'standaloneNode' }],
      connections: [],
      templates: [
        { $ref: 'monomerTemplate-owned' },
        { $ref: 'monomerTemplate-standalone' },
      ],
    },
    ownedNode: {
      type: KetNodeType.MONOMER,
      id: '0',
      templateId: 'owned',
      alias: 'R',
      position: { x: 0, y: 0 },
    },
    standaloneNode: {
      type: KetNodeType.MONOMER,
      id: '1',
      templateId: 'standalone',
      alias: 'R',
      position: { x: 2, y: 0 },
    },
    'monomerTemplate-owned': owned,
    'monomerTemplate-standalone': standalone,
  };
  return {
    canonical,
    document,
    owners: new Set(['monomerTemplate-owned']),
    owned,
    standalone,
  };
};

describe('RNA preset-owned conversion aliases', () => {
  it('isolates owned aliases from standalone aliases without changing input data', () => {
    const { canonical, owners, standalone } = createConversionFixture();
    const before = JSON.stringify(canonical);
    const data = {
      struct: 'RNA1{R(A)}$$$$V2.0',
      input_format: ChemicalMimeType.HELM,
      output_format: ChemicalMimeType.KET,
    };

    const conversion = prepareRnaPresetLibraryConversion(
      canonical,
      owners,
      data,
    );

    expect(conversion?.data).toBe(data);
    expect(conversion?.library['monomerTemplate-owned']).toMatchObject({
      id: 'owned',
      alias: 'owned',
    });
    for (const field of [
      'aliasHELM',
      'aliasBILN',
      'aliasAxoLabs',
      'idtAliases',
    ]) {
      expect(conversion?.library['monomerTemplate-owned']).not.toHaveProperty(
        field,
      );
    }
    expect(conversion?.library['monomerTemplate-standalone']).toEqual(
      standalone,
    );
    expect(conversion?.library['monomerGroupTemplate-Known']).toEqual(
      canonical['monomerGroupTemplate-Known'],
    );
    expect(JSON.stringify(canonical)).toBe(before);
  });

  it('restores captured aliases while retaining returned chemistry and explicit metadata', () => {
    const { canonical, owners, document, owned } = createConversionFixture();
    const data = {
      struct: 'RNA1{R(A)}$$$$V2.0',
      output_format: ChemicalMimeType.KET,
    };
    const conversion = prepareRnaPresetLibraryConversion(
      canonical,
      owners,
      data,
    );
    if (!conversion) throw new Error('Expected sequence import conversion');
    const {
      aliasBILN: _biln,
      aliasAxoLabs: _axo,
      idtAliases: _idt,
      ...maskedOwned
    } = owned;
    const returned = {
      ...document,
      ownedNode: { ...document.ownedNode, alias: 'owned' },
      'monomerTemplate-owned': {
        ...maskedOwned,
        alias: 'owned',
        aliasHELM: 'ExplicitReturnedAlias',
        fullName: 'Returned name',
        atoms: [{ ...owned.atoms[0], charge: 1 }, ...owned.atoms.slice(1)],
      },
    };
    const result = {
      struct: JSON.stringify(returned),
      format: ChemicalMimeType.KET,
    };
    const originalResult = result.struct;

    const restored = JSON.parse(conversion.restore(result).struct);

    expect(restored.ownedNode.alias).toBe('R');
    expect(restored['monomerTemplate-owned']).toEqual({
      ...returned['monomerTemplate-owned'],
      alias: 'R',
      aliasBILN: owned.aliasBILN,
      aliasAxoLabs: owned.aliasAxoLabs,
      idtAliases: owned.idtAliases,
    });
    expect(restored.standaloneNode).toEqual(document.standaloneNode);
    expect(restored['monomerTemplate-standalone']).toEqual(
      document['monomerTemplate-standalone'],
    );
    expect(result.struct).toBe(originalResult);
  });

  it('projects exact owned templates and nodes for AxoLabs and filters alias-free groups', () => {
    const { canonical, owners, document, standalone } =
      createConversionFixture();
    const before = JSON.stringify(canonical);
    const data = {
      struct: JSON.stringify(document),
      output_format: ChemicalMimeType.AXOLABS,
    };

    const conversion = prepareRnaPresetLibraryConversion(
      canonical,
      owners,
      data,
    );
    if (!conversion) throw new Error('Expected AxoLabs export conversion');
    const projected = JSON.parse(conversion.data.struct);

    expect(projected.ownedNode).toEqual({
      ...document.ownedNode,
      alias: 'owned',
    });
    expect(projected['monomerTemplate-owned'].alias).toBe('owned');
    expect(projected['monomerTemplate-owned']).not.toHaveProperty('aliasHELM');
    expect(projected['monomerTemplate-owned']).not.toHaveProperty(
      'aliasAxoLabs',
    );
    expect(projected['monomerTemplate-owned']).not.toHaveProperty('idtAliases');
    expect(projected.standaloneNode).toEqual(document.standaloneNode);
    expect(projected['monomerTemplate-standalone']).toEqual(standalone);
    expect(conversion.library).not.toHaveProperty('monomerGroupTemplate-Copy');
    expect(conversion.library.root.templates).not.toContainEqual({
      $ref: 'monomerGroupTemplate-Copy',
    });
    expect(conversion.library['monomerGroupTemplate-Known']).toEqual(
      canonical['monomerGroupTemplate-Known'],
    );
    expect(conversion.library['monomerTemplate-owned']).toBeDefined();
    expect(JSON.stringify(canonical)).toBe(before);
    expect(data.struct).toBe(JSON.stringify(document));
    const output = { struct: "5'-Ap-3'", format: ChemicalMimeType.AXOLABS };
    expect(conversion.restore(output)).toBe(output);
  });

  it('filters alias-free groups with no owned components and accepts plain-molecule KET', () => {
    const { canonical } = createConversionFixture();
    const molecule = {
      root: { nodes: [{ $ref: 'mol0' }] },
      mol0: {
        type: 'molecule',
        atoms: [{ label: 'C', location: [0, 0, 0] }],
        bonds: [],
      },
    };
    const before = JSON.stringify(canonical);
    const conversion = prepareRnaPresetLibraryConversion(canonical, new Set(), {
      struct: JSON.stringify(molecule),
      output_format: ChemicalMimeType.AXOLABS,
    });

    expect(conversion).toBeDefined();
    expect(conversion?.library).not.toHaveProperty('monomerGroupTemplate-Copy');
    expect(conversion?.library['monomerTemplate-owned']).toEqual(
      canonical['monomerTemplate-owned'],
    );
    expect(JSON.parse(conversion?.data.struct ?? '')).toEqual(molecule);
    expect(JSON.stringify(canonical)).toBe(before);
  });

  it.each<ConvertData>([
    { struct: '{}', output_format: ChemicalMimeType.KET },
    { struct: '{}', output_format: ChemicalMimeType.HELM },
    { struct: "5'-Ap-3'", output_format: ChemicalMimeType.AXOLABS },
    {
      struct: 'molecule',
      input_format: ChemicalMimeType.Mol,
      output_format: ChemicalMimeType.KET,
    },
  ])(
    'keeps the existing conversion path for $output_format / $struct',
    (data) => {
      const { canonical, owners } = createConversionFixture();

      expect(
        prepareRnaPresetLibraryConversion(canonical, owners, data),
      ).toBeUndefined();
    },
  );
});

describe('RNA preset component ownership', () => {
  const createInputs = () => {
    const standalone = template('standalone', 'R');
    const base = template('base', 'A', KetMonomerClass.Base);
    const owned = template('owned', 'R');
    const canonical = library(standalone, base);
    const monomers = parseMonomersLibrary(
      JSON.stringify(canonical),
    ).monomersLibrary;
    const incoming = library(owned, base, group('Version', 'owned'));
    return { canonical, monomers, incoming, standalone, owned, base };
  };

  it('keeps an owned component display alias without changing standalone definitions or index', () => {
    const { canonical, monomers, incoming, owned } = createInputs();
    const before = JSON.stringify(canonical);
    const indexProps = JSON.stringify(monomers.map((item) => item.props));

    const staged = prepareRnaPresetLibraryUpdates(
      canonical,
      [
        {
          library: incoming,
          context: {
            mode: 'create',
            presetRef: 'monomerGroupTemplate-Version',
          },
        },
      ],
      undefined,
      monomers,
    );

    expect(staged.library['monomerTemplate-owned']).toEqual(owned);
    expect(staged.metadata.componentOwners).toEqual(
      new Set(['monomerTemplate-owned']),
    );
    expect(staged.refs).toEqual([
      'monomerTemplate-owned',
      'monomerGroupTemplate-Version',
    ]);
    expect(JSON.stringify(canonical)).toBe(before);
    expect(JSON.stringify(monomers.map((item) => item.props))).toBe(indexProps);
    expect(monomers).toHaveLength(2);
  });

  it('rejects overwriting a reused component definition without mutating the library', () => {
    const { canonical, monomers, standalone, base } = createInputs();
    const before = JSON.stringify(canonical);
    const incoming = library(
      { ...standalone, fullName: 'Changed existing definition' },
      base,
      group('Version', 'standalone'),
    );

    expect(() =>
      prepareRnaPresetLibraryUpdates(
        canonical,
        [
          {
            library: incoming,
            context: {
              mode: 'create',
              presetRef: 'monomerGroupTemplate-Version',
            },
          },
        ],
        undefined,
        monomers,
      ),
    ).toThrow('An existing RNA preset component cannot be overwritten.');
    expect(JSON.stringify(canonical)).toBe(before);
  });

  it('rejects a preset alias collision with a standalone monomer', () => {
    const { canonical, monomers, owned, base } = createInputs();
    const incoming = library(owned, base, group('Version', 'owned', 'sR'));

    expect(() =>
      prepareRnaPresetLibraryUpdates(
        canonical,
        [
          {
            library: incoming,
            context: {
              mode: 'create',
              presetRef: 'monomerGroupTemplate-Version',
            },
          },
        ],
        undefined,
        monomers,
      ),
    ).toThrow('RNA preset alias collision: sR.');
  });
});

describe('RNA Builder edits to wizard presets', () => {
  it.each([
    [AttachmentPointName.R2, AttachmentPointName.R1, true],
    [AttachmentPointName.R1, AttachmentPointName.R2, false],
  ] as const)(
    'keeps the edited group distinct when sugar %s connects to phosphate %s',
    (sugarPoint, phosphatePoint, matchesBundledPreset) => {
      const phosphateRef = { $ref: 'monomerTemplate-phosphate' };
      const original = group('Custom', 'owned');
      const defaultGroup = group('A', 'ribose');
      const bundled = {
        ...defaultGroup,
        templates: [...defaultGroup.templates, phosphateRef],
        connections: undefined,
      };
      const canonical = {
        ...library(
          template('owned', 'dR'),
          template('ribose', 'R'),
          template('base', 'A', KetMonomerClass.Base),
          template('phosphate', 'P', KetMonomerClass.Phosphate),
          original,
          defaultGroup,
        ),
        'monomerGroupTemplate-A': bundled,
      };
      const { group: edited, component } = prepareWizardPresetBuilderEdit(
        canonical,
        original,
        {
          ...original,
          templates: bundled.templates,
          connections: [
            ...defaultGroup.connections,
            {
              connectionType: KetConnectionType.SINGLE,
              endpoint1: {
                templateId: 'monomerTemplate-ribose',
                attachmentPointId: sugarPoint,
              },
              endpoint2: {
                templateId: phosphateRef.$ref,
                attachmentPointId: phosphatePoint,
              },
            },
          ],
        },
        new Set(['monomerTemplate-owned']),
        [],
      );

      expect(edited.id).toBe(original.id);
      expect(Boolean(component)).toBe(matchesBundledPreset);
      const sugarRef = component?.ref ?? 'monomerTemplate-ribose';
      expect(edited.templates[0].$ref).toBe(sugarRef);
      expect(edited.connections?.[1].endpoint1.templateId).toBe(sugarRef);
    },
  );
});

describe('RNA preset sources and persistence', () => {
  const createInputs = (conflictingAlias = false) => {
    const sugar = template('sugar', 'R');
    const base = template('base', 'A', KetMonomerClass.Base);
    const source = {
      ...group('legacy', 'sugar', 'legacyAxo'),
      name: 'Legacy',
      idtAliases: { base: 'legacyIdt' },
    };
    const canonical = library(
      sugar,
      base,
      ...(conflictingAlias ? [group('Other', 'sugar', 'legacyAxo')] : []),
    );
    const { monomersLibrary: monomers } = parseMonomersLibrary(
      JSON.stringify(canonical),
    );
    return { sugar, base, source, canonical, monomers };
  };

  const makeEditor = (canonical: IKetMacromoleculesContent) => {
    const parsed = parseMonomersLibrary(JSON.stringify(canonical));
    const editor = Object.create(CoreEditor.prototype) as CoreEditor;
    Object.assign(editor, {
      _monomersLibrary: parsed.monomersLibrary,
      _monomersLibraryParsedJson: parsed.monomersLibraryParsedJson,
      events: { updateMonomersLibrary: { dispatch: vi.fn() } },
    });
    return editor;
  };

  it('restores an independent copy when the host source differs from the default preset', () => {
    const { sugar, base } = createInputs();
    const bundled = { ...group('C', 'sugar'), idtAliases: { base: 'rC' } };
    const copy = group('TransientCopy', 'sugar');
    const editor = makeEditor(library(sugar, base, bundled));
    const update: RnaPresetLibraryUpdate = {
      data: JSON.stringify(library(sugar, base, copy)),
      presetContext: {
        mode: 'duplicate',
        presetRef: 'monomerGroupTemplate-TransientCopy',
        sourcePresetRef: 'monomerGroupTemplate-C',
        sourcePreset: { ...bundled, idtAliases: { base: 'rA' } },
      },
    };
    expect(() => editor.updateRnaPresetLibrary([update])).toThrow(
      'The original RNA preset has changed.',
    );

    const applied = SettingsManager.appliedMonomerLibraryUpdates;
    const journal = vi
      .spyOn(SettingsManager, 'monomerLibraryUpdates', 'get')
      .mockReturnValue([JSON.stringify({ presetUpdates: [update] })]);
    const replay = (target: CoreEditor) =>
      Reflect.get(target, 'applyStoredMonomerLibraryUpdates').call(target);
    try {
      replay(editor);
      expect(editor.monomersLibraryParsedJson).toEqual(
        library(sugar, base, bundled, copy),
      );
    } finally {
      journal.mockReturnValue([]);
      replay(makeEditor(library()));
      journal.mockRestore();
      SettingsManager.appliedMonomerLibraryUpdates = applied;
    }
  });

  it.each([
    ['Code', { name: 'JournalFirst' }, 'already exists'],
    ['AxoLabs', { aliasAxoLabs: 'Xq91' }, 'alias collision: Xq91'],
    ['IDT', { idtAliases: { base: 'Xq92' } }, 'alias collision: Xq92'],
  ] as const)(
    'rejects a persisted %s conflict in a replacement library',
    (field, conflict, error) => {
      const { canonical, sugar, base } = createInputs();
      const first = makeEditor(canonical);
      const second = makeEditor(canonical);
      const update = (
        id: string,
        properties: Partial<
          Pick<IKetMonomerGroupTemplate, 'name' | 'aliasAxoLabs' | 'idtAliases'>
        >,
      ): RnaPresetLibraryUpdate => ({
        data: JSON.stringify(
          library(sugar, base, { ...group(id, 'sugar'), ...properties }),
        ),
        presetContext: {
          mode: 'create',
          presetRef: `monomerGroupTemplate-${id}`,
        },
      });
      const accepted = update(`journal-${field}-first`, {
        name: 'JournalFirst',
        aliasAxoLabs: 'Xq91',
        idtAliases: { base: 'Xq92' },
      });
      const rejected = update(`journal-${field}-second`, {
        name: 'JournalSecond',
        ...conflict,
      });
      const record = JSON.stringify({ presetUpdates: [accepted] });
      const settings = localStorage.getItem(KETCHER_SAVED_SETTINGS_KEY);
      const applied = SettingsManager.appliedMonomerLibraryUpdates;
      const persistence = vi
        .spyOn(SettingsManager, 'persistMonomerLibraryUpdates', 'get')
        .mockReturnValue(true);
      try {
        localStorage.removeItem(KETCHER_SAVED_SETTINGS_KEY);
        first.updateRnaPresetLibrary([accepted], () =>
          SettingsManager.addMonomerLibraryUpdate(record),
        );
        const publish = vi.fn();
        expect(() =>
          second.updateRnaPresetLibrary([rejected], publish),
        ).toThrow(error);
        expect(publish).not.toHaveBeenCalled();
        expect(second.monomersLibraryParsedJson).not.toHaveProperty(
          rejected.presetContext.presetRef,
        );
        expect(SettingsManager.monomerLibraryUpdates).toEqual([record]);
        const replayed = makeEditor(canonical);
        const [saved] = SettingsManager.monomerLibraryUpdates;
        const { presetUpdates } = JSON.parse(saved) as {
          presetUpdates: RnaPresetLibraryUpdate[];
        };
        replayed.updateRnaPresetLibrary(presetUpdates);
        expect(replayed.monomersLibraryParsedJson).toEqual(
          first.monomersLibraryParsedJson,
        );
      } finally {
        first.removePresetFromLibrary(accepted.presetContext.presetRef);
        second.removePresetFromLibrary(rejected.presetContext.presetRef);
        if (settings === null)
          localStorage.removeItem(KETCHER_SAVED_SETTINGS_KEY);
        else localStorage.setItem(KETCHER_SAVED_SETTINGS_KEY, settings);
        SettingsManager.appliedMonomerLibraryUpdates = applied;
        persistence.mockRestore();
      }
    },
  );

  it.each<{
    name: string;
    mode: Exclude<RnaPresetLibraryUpdateContext['mode'], 'create'>;
    code: string;
    aliases?: Pick<IKetMonomerGroupTemplate, 'aliasAxoLabs' | 'idtAliases'>;
    conflictingAlias?: boolean;
    error?: string;
  }>([
    {
      name: 'accepts an alias-free copy despite an unrelated source alias collision',
      mode: 'duplicate',
      code: 'Copy',
      conflictingAlias: true,
    },
    {
      name: 'reserves the virtual source Code for copies',
      mode: 'duplicate',
      code: 'Legacy',
      error: 'An RNA preset with this code already exists.',
    },
    {
      name: 'reserves the virtual source AxoLabs alias for changed Codes',
      mode: 'all',
      code: 'Changed',
      aliases: { aliasAxoLabs: 'legacyAxo' },
      error: 'RNA preset alias collision: legacyAxo.',
    },
    {
      name: 'reserves the virtual source IDT alias for changed Codes',
      mode: 'library',
      code: 'Changed',
      aliases: { idtAliases: { base: 'legacyIdt' } },
      error: 'RNA preset alias collision: legacyIdt.',
    },
    {
      name: 'does not inherit an IDT alias moved to a different field',
      mode: 'library',
      code: 'Legacy',
      aliases: {
        idtAliases: {
          base: 'newIdt',
          modifications: { internal: 'legacyIdt' },
        },
      },
      error: 'RNA preset alias collision: legacyIdt.',
    },
    {
      name: 'rejects an inherited alias belonging to an unrelated lineage',
      mode: 'all',
      code: 'Legacy',
      aliases: { aliasAxoLabs: 'legacyAxo' },
      conflictingAlias: true,
      error: 'RNA preset alias collision: legacyAxo.',
    },
  ])('$name', ({ mode, code, aliases, conflictingAlias, error }) => {
    const { sugar, base, source, canonical, monomers } =
      createInputs(conflictingAlias);
    const version = { ...group('version', 'sugar'), name: code, ...aliases };
    const incoming = library(sugar, base, version);
    const before = JSON.stringify({ canonical, incoming, source });
    const indexBefore = JSON.stringify(monomers.map((item) => item.props));
    const prepare = () =>
      prepareRnaPresetLibraryUpdates(
        canonical,
        [
          {
            library: incoming,
            context: {
              mode,
              presetRef: 'monomerGroupTemplate-version',
              sourcePresetRef: 'monomerGroupTemplate-legacy',
              sourcePreset: source,
            },
          },
        ],
        undefined,
        monomers,
      );

    if (error) {
      expect(prepare).toThrow(error);
    } else {
      const staged = prepare();
      expect(staged.library['monomerGroupTemplate-version']).toEqual(version);
      expect(staged.library).not.toHaveProperty('monomerGroupTemplate-legacy');
      expect(staged.library.root.templates).not.toContainEqual({
        $ref: 'monomerGroupTemplate-legacy',
      });
      expect(staged.refs).toEqual(['monomerGroupTemplate-version']);
    }
    expect(JSON.stringify({ canonical, incoming, source })).toBe(before);
    expect(JSON.stringify(monomers.map((item) => item.props))).toBe(
      indexBefore,
    );
  });

  it.each([
    'target identity',
    'mismatched reference',
    'dangling reference',
    'changed canonical source',
  ])('rejects a source snapshot with %s without publication', (shape) => {
    const { sugar, base, source, canonical } = createInputs();
    const editor = makeEditor(canonical);
    const current = editor.monomersLibraryParsedJson;
    if (!current) throw new Error('Expected an initialized library');
    if (
      shape === 'dangling reference' ||
      shape === 'changed canonical source'
    ) {
      current.root.templates.push({ $ref: 'monomerGroupTemplate-legacy' });
    }
    if (shape === 'changed canonical source') {
      current['monomerGroupTemplate-legacy'] = { ...source, name: 'Changed' };
    }
    const before = JSON.stringify(editor.monomersLibraryParsedJson);
    const indexBefore = JSON.stringify(editor.monomersLibrary);
    const sourcePresetRef =
      shape === 'target identity'
        ? 'monomerGroupTemplate-version'
        : shape === 'mismatched reference'
          ? 'monomerGroupTemplate-missing'
          : 'monomerGroupTemplate-legacy';

    expect(() =>
      editor.updateRnaPresetLibrary([
        {
          data: JSON.stringify(library(sugar, base, group('version', 'sugar'))),
          presetContext: {
            mode: 'duplicate',
            presetRef: 'monomerGroupTemplate-version',
            sourcePresetRef,
            sourcePreset: source,
          },
        },
      ]),
    ).toThrow('The original RNA preset has changed.');
    expect(JSON.stringify(editor.monomersLibraryParsedJson)).toBe(before);
    expect(JSON.stringify(editor.monomersLibrary)).toBe(indexBefore);
    expect(editor.events.updateMonomersLibrary.dispatch).not.toHaveBeenCalled();
  });

  it('publishes and replays same-Code versions independently of a changed or deleted Builder source', () => {
    const { sugar, base, source, canonical } = createInputs();
    const editor = makeEditor(canonical);
    const records: string[] = [];
    const modes = ['all', 'library'] as const;
    const versions = modes.map((mode, index) => {
      const component = {
        ...sugar,
        id: `sugar-${index}`,
        atoms: [
          { ...sugar.atoms[0], charge: index + 1 },
          ...sugar.atoms.slice(1),
        ],
      };
      const version = {
        ...source,
        ...group(`version-${index}`, component.id, source.aliasAxoLabs),
        name: source.name,
      };
      const data = JSON.stringify(library(component, base, version));
      const update: RnaPresetLibraryUpdate = {
        data,
        presetContext: {
          mode,
          presetRef: `monomerGroupTemplate-${version.id}`,
          sourcePresetRef: 'monomerGroupTemplate-legacy',
          sourcePreset: source,
        },
      };
      editor.updateRnaPresetLibrary([update], () => {
        records.push(JSON.stringify({ presetUpdates: [update] }));
      });
      return { component, version, data };
    });
    const saved = JSON.stringify(editor.monomersLibraryParsedJson);
    const recreatedSource = { ...source, id: 'recreated' };
    const previousCache = localStorage.getItem(CUSTOM_PRESETS);
    try {
      localStorage.setItem(CUSTOM_PRESETS, JSON.stringify([source]));
      for (const cache of [
        JSON.stringify([{ ...recreatedSource, name: 'Changed' }]),
        null,
      ]) {
        if (cache === null) localStorage.removeItem(CUSTOM_PRESETS);
        else localStorage.setItem(CUSTOM_PRESETS, cache);
        const replayed = makeEditor(canonical);
        records.forEach((record) => {
          const { presetUpdates } = JSON.parse(record) as {
            presetUpdates: RnaPresetLibraryUpdate[];
          };
          replayed.updateRnaPresetLibrary(presetUpdates);
        });

        expect(JSON.stringify(replayed.monomersLibraryParsedJson)).toBe(saved);
        expect(replayed.monomersLibrary.map((item) => item.props.id)).toEqual([
          'sugar',
          'base',
        ]);
        const published = replayed.monomersLibraryParsedJson;
        if (!published) throw new Error('Expected a published preset library');
        expect(published).not.toHaveProperty('monomerGroupTemplate-legacy');
        expect(published.root.templates).not.toContainEqual({
          $ref: 'monomerGroupTemplate-legacy',
        });
        const items = parseMonomersLibrary(
          JSON.stringify(published),
        ).monomersLibrary;
        const presets = versions.map(({ component, version }) => {
          const savedVersion = published[`monomerGroupTemplate-${version.id}`];
          expect(savedVersion).toEqual(version);
          return {
            ...version,
            sugar: items.find((item) => item.props.id === component.id),
            base: items.find((item) => item.props.id === base.id),
          };
        });
        versions.forEach(({ component, version, data }) => {
          expect(published[`monomerTemplate-${component.id}`]).toEqual(
            component,
          );
          const items = parseMonomersLibrary(data).monomersLibrary;
          expect(
            findExactRnaPreset({ sugar: items[0], base: items[1] }, presets)
              ?.id,
          ).toBe(version.id);
        });
        expect(() =>
          replayed.updateRnaPresetLibrary([
            {
              data: JSON.stringify(
                library(sugar, base, { ...source, id: 'new-lineage' }),
              ),
              presetContext: {
                mode: 'all',
                presetRef: 'monomerGroupTemplate-new-lineage',
                sourcePresetRef: 'monomerGroupTemplate-recreated',
                sourcePreset: recreatedSource,
              },
            },
          ]),
        ).toThrow('An RNA preset with this code already exists.');
      }
    } finally {
      if (previousCache === null) localStorage.removeItem(CUSTOM_PRESETS);
      else localStorage.setItem(CUSTOM_PRESETS, previousCache);
    }
  });
});
