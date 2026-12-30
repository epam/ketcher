import { Vec2 } from 'domain/entities';
import { DrawingEntitiesManager } from 'domain/entities/DrawingEntitiesManager';
import { Struct } from 'domain/entities/struct';
import { KetMonomerClass } from 'domain/constants/monomers';
import { monomerFactory } from 'application/editor/operations/monomer/monomerFactory';
import { parseMonomersLibrary } from 'application/editor/helpers';
import { KetSerializer } from '../ketSerializer';
import {
  KetTemplateType,
  type IKetMacromoleculesContent,
  type IKetMonomerTemplate,
} from 'application/formatters/types/ket';

KetSerializer.setMonomerFactory(monomerFactory);

const phosphateTemplate: IKetMonomerTemplate = {
  type: KetTemplateType.MONOMER_TEMPLATE,
  atoms: [
    { label: 'P', location: [0, 0, 0] },
    { label: 'O', location: [0.5, -0.866, 0] },
  ],
  bonds: [],
  root: { nodes: [{ $ref: 'node0' }] },
  class: KetMonomerClass.Phosphate,
  classHELM: 'RNA',
  id: 'P___Phosphate',
  fullName: 'Phosphate',
  alias: 'P',
  aliasHELM: 'P',
  attachmentPoints: [
    { attachmentAtom: 0, leavingGroup: { atoms: [1] }, type: 'left' },
  ],
  naturalAnalogShort: 'P',
  tags: ['My Library'],
};

describe('tags field survives the KET monomer-template parse/serialize round trip', () => {
  it('carries tags from a parsed monomer template onto the runtime MonomerItemType (fromKet)', () => {
    const monomerItem = new KetSerializer().convertMonomerTemplateToLibraryItem(
      phosphateTemplate,
    );

    expect(monomerItem.props.tags).toEqual(['My Library']);
  });

  it('carries tags from the runtime MonomerItemType back into the serialized KET template (toKet)', () => {
    const serializer = new KetSerializer();
    const monomerItem =
      serializer.convertMonomerTemplateToLibraryItem(phosphateTemplate);

    const drawingEntitiesManager = new DrawingEntitiesManager();
    drawingEntitiesManager.addMonomer(monomerItem, new Vec2(0, 0));

    const { serializedMacromolecules } = serializer.serializeMacromolecules(
      new Struct(),
      drawingEntitiesManager,
    );

    const templateRef = serializedMacromolecules.root.templates[0].$ref;
    const content = serializedMacromolecules as IKetMacromoleculesContent;
    expect((content[templateRef] as IKetMonomerTemplate).tags).toEqual([
      'My Library',
    ]);
  });
});

describe('tags field survives the KET monomer-group-template parse round trip', () => {
  it('preserves tags on a preset/group template parsed from the library JSON', () => {
    const ref = 'monomerGroupTemplate-Test-Preset';
    const ket = JSON.stringify({
      root: { templates: [] },
      [ref]: {
        type: 'monomerGroupTemplate',
        id: 'Test-Preset',
        name: 'Test Preset',
        templates: [],
        tags: ['My Library'],
      },
    });

    const { monomersLibraryParsedJson } = parseMonomersLibrary(ket);

    expect(monomersLibraryParsedJson[ref].tags).toEqual(['My Library']);
  });
});
