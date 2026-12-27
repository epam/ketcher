import {
  AttachmentGroup,
  Atom,
  Bond,
  FunctionalGroup,
  Render,
  ReStruct,
  SGroup,
  SGroupAttachmentPoint,
  Struct,
  Vec2,
} from 'ketcher-core';
import type { RenderOptions } from 'ketcher-core';
import locate from './locate';

describe('selection locator Attachment Groups', () => {
  function buildReStruct() {
    const options = {
      microModeScale: 20,
      width: 100,
      height: 100,
    } as RenderOptions;
    const struct = new Struct();
    const atomIds = [-2, 2].map((x) =>
      struct.atoms.add(new Atom({ label: 'C', pp: new Vec2(x, 0) })),
    );
    const attachmentGroup = new AttachmentGroup({ atomIds });
    attachmentGroup.recalculatePosition(struct.atoms);
    const attachmentGroupId = struct.addAttachmentGroup(attachmentGroup);
    const render = new Render(document as unknown as HTMLElement, options);
    const restruct = new ReStruct(struct, render);
    restruct.recalculateVisibleAtomsAndBonds();

    return { attachmentGroupId, restruct };
  }

  it('includes a marker framed by rectangle selection', () => {
    const { attachmentGroupId, restruct } = buildReStruct();

    expect(
      locate.inRectangle(restruct, new Vec2(-1, -1), new Vec2(1, 1))
        .attachmentGroups,
    ).toEqual([attachmentGroupId]);
  });

  it('includes a marker framed by freehand selection', () => {
    const { attachmentGroupId, restruct } = buildReStruct();

    expect(
      locate.inPolygon(restruct, [
        new Vec2(-1, -1),
        new Vec2(1, -1),
        new Vec2(1, 1),
        new Vec2(-1, 1),
      ]).attachmentGroups,
    ).toEqual([attachmentGroupId]);
  });
});

describe('selection locator contracted functional groups', () => {
  function buildReStruct() {
    const options = {
      microModeScale: 20,
      width: 100,
      height: 100,
    } as RenderOptions;
    const struct = new Struct();
    const atomIds = [0, 1, 2, 3].map((index) =>
      struct.atoms.add(
        new Atom({
          label: 'C',
          pp: new Vec2(index, 0),
          fragment: 0,
        }),
      ),
    );

    const firstGroup = new SGroup(SGroup.TYPES.SUP);
    firstGroup.data.name = 'Cbz';
    firstGroup.data.expanded = false;
    firstGroup.atoms = atomIds.slice(0, 2);
    const firstGroupId = struct.sgroups.add(firstGroup);
    firstGroup.id = firstGroupId;
    firstGroup.addAttachmentPoint(
      new SGroupAttachmentPoint(atomIds[1], undefined, undefined),
    );
    struct.functionalGroups.add(new FunctionalGroup(firstGroup));

    const secondGroup = new SGroup(SGroup.TYPES.SUP);
    secondGroup.data.name = 'Cbz';
    secondGroup.data.expanded = false;
    secondGroup.atoms = atomIds.slice(2);
    const secondGroupId = struct.sgroups.add(secondGroup);
    secondGroup.id = secondGroupId;
    secondGroup.addAttachmentPoint(
      new SGroupAttachmentPoint(atomIds[2], undefined, undefined),
    );
    struct.functionalGroups.add(new FunctionalGroup(secondGroup));
    struct.bonds.add(
      new Bond({
        begin: atomIds[1],
        end: atomIds[2],
        type: Bond.PATTERN.TYPE.SINGLE,
      }),
    );

    const render = new Render(document as unknown as HTMLElement, options);
    const restruct = new ReStruct(struct, render);
    restruct.recalculateVisibleAtomsAndBonds();

    return { restruct, firstGroupId, secondGroupId };
  }

  it('includes the contracted label position in rectangle selection', () => {
    const { restruct } = buildReStruct();

    expect(
      locate.inRectangle(restruct, new Vec2(0.25, -0.25), new Vec2(0.75, 0.25))
        .atoms,
    ).toEqual([1]);
  });

  it('includes the contracted label position in freehand selection', () => {
    const { restruct } = buildReStruct();

    expect(
      locate.inPolygon(restruct, [
        new Vec2(0.25, -0.25),
        new Vec2(0.75, -0.25),
        new Vec2(0.75, 0.25),
        new Vec2(0.25, 0.25),
      ]).atoms,
    ).toEqual([1]);
  });
});
