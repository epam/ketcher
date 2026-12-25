import {
  AttachmentGroup,
  Atom,
  Bond,
  Box2Abs,
  KetSerializer,
  Render,
  ReStruct,
  Scale,
  Struct,
  Vec2,
  type RenderOptions,
} from 'ketcher-core';
import closest from './closest';

function buildReStruct() {
  const options = {
    microModeScale: 20,
    width: 100,
    height: 100,
  } as RenderOptions;
  const render = new Render(document as unknown as HTMLElement, options);
  return new ReStruct(new Struct(), render);
}

// Regression test for https://github.com/epam/ketcher/issues/346:
// findCloseMerge (closest.merge) must skip a bond whose atom was already
// deleted by an earlier merge in the same batch, not throw.
describe('closest.merge (findCloseMerge): stale bond references', () => {
  it('does not throw when a selected bond references an already-deleted atom', () => {
    const restruct = buildReStruct();
    const struct = restruct.molecule;

    const beginId = struct.atoms.add(
      new Atom({ label: 'C', pp: new Vec2(0, 0), fragment: 0 }),
    );
    const endId = struct.atoms.add(
      new Atom({ label: 'C', pp: new Vec2(1, 0), fragment: 0 }),
    );
    const bondId = struct.bonds.add(
      new Bond({ begin: beginId, end: endId, type: Bond.PATTERN.TYPE.SINGLE }),
    );

    // Bond still present, but one of its atoms was already merged away.
    struct.atoms.delete(endId);

    expect(() =>
      closest.merge(
        restruct,
        { atoms: [], bonds: [bondId] },
        restruct.render.options,
        [],
      ),
    ).not.toThrow();
  });
});

describe('closest.item', () => {
  it('prioritizes an Attachment Group marker that coincides with a member atom', () => {
    const options = {
      microModeScale: 20,
      width: 100,
      height: 100,
    } as RenderOptions;
    const struct = new Struct();
    const atomIds = [0, 1, 2].map((x) =>
      struct.atoms.add(new Atom({ label: 'C', pp: new Vec2(x, 0) })),
    );
    const attachmentGroup = new AttachmentGroup({ atomIds });
    attachmentGroup.recalculatePosition(struct.atoms);
    const attachmentGroupId = struct.addAttachmentGroup(attachmentGroup);
    const render = new Render(document as unknown as HTMLElement, options);
    const restruct = new ReStruct(struct, render);
    restruct.recalculateVisibleAtomsAndBonds();

    expect(
      closest.item(
        restruct,
        attachmentGroup.pp,
        ['atoms', 'attachmentGroups'],
        null,
        options,
      ),
    ).toMatchObject({ map: 'attachmentGroups', id: attachmentGroupId });
  });

  it('finds a haptic-connected Attachment Group marker without treating it as an atom', () => {
    const options = {
      microModeScale: 20,
      width: 100,
      height: 100,
    } as RenderOptions;
    const struct = new Struct();
    const memberAtomIds = [-1, 1].map((x) =>
      struct.atoms.add(
        new Atom({ label: 'C', pp: new Vec2(x, 0), fragment: 0 }),
      ),
    );
    const centralAtomId = struct.atoms.add(
      new Atom({ label: 'Fe', pp: new Vec2(0, 2), fragment: 0 }),
    );
    const attachmentGroup = new AttachmentGroup({ atomIds: memberAtomIds });
    attachmentGroup.recalculatePosition(struct.atoms);
    const attachmentGroupId = struct.addAttachmentGroup(attachmentGroup);
    const hapticBondId = struct.bonds.add(
      new Bond({
        begin: attachmentGroupId,
        end: centralAtomId,
        type: Bond.PATTERN.TYPE.HAPTIC,
      }),
    );
    struct.initHalfBonds();
    struct.initNeighbors();
    struct.updateHalfBonds([
      ...struct.atoms.keys(),
      ...struct.attachmentGroups.keys(),
    ]);

    const render = new Render(document as unknown as HTMLElement, options);
    const restruct = new ReStruct(struct, render);
    restruct.recalculateVisibleAtomsAndBonds();
    const markerCanvasPosition = Scale.modelToCanvas(
      attachmentGroup.pp,
      options,
    );
    const bond = restruct.visibleBonds.get(hapticBondId)!;
    vi.spyOn(bond, 'getSelectionPoints').mockReturnValue([
      markerCanvasPosition.add(new Vec2(-1, -1)),
      markerCanvasPosition.add(new Vec2(-1, 1)),
      markerCanvasPosition.add(new Vec2(1, 1)),
      markerCanvasPosition.add(new Vec2(1, -1)),
    ]);

    expect(
      closest.item(restruct, attachmentGroup.pp, null, null, options),
    ).toMatchObject({ map: 'attachmentGroups', id: attachmentGroupId });
  });
});

function setLabelBox(
  item: { cip?: unknown; stereo?: unknown } | undefined,
  x0: number,
  y0: number,
  kind: 'cip' | 'stereo' = 'cip',
) {
  if (!item) throw new Error('Expected a render item');
  item[kind] = { box: new Box2Abs(x0, y0, x0 + 0.5, y0 + 0.3) };
}

// CIP labels come from KET, as they do after Calculate CIP.
const KET_WITH_CIP_LABELS = JSON.stringify({
  root: { nodes: [{ $ref: 'mol0' }] },
  mol0: {
    type: 'molecule',
    atoms: [
      { label: 'C', location: [0, 0, 0], cip: 'R' },
      { label: 'C', location: [2, 0, 0] },
    ],
    bonds: [{ type: 2, atoms: [0, 1], cip: 'E' }],
  },
});

// Real ReStruct; the drawn label boxes are set by hand (jsdom can't lay
// out text), in model units as the renderer records them.
function buildWithLabels() {
  const struct = new KetSerializer().deserialize(KET_WITH_CIP_LABELS);
  const [a1, a2] = [...struct.atoms.keys()];
  const [bid] = [...struct.bonds.keys()];
  // Reading KET recomputes enhanced labels from wedge bonds, which this
  // fixture lacks, so the label is set after reading.
  const atom = struct.atoms.get(a1);
  if (atom) atom.stereoLabel = 'or1';
  const restruct = new ReStruct(
    struct,
    new Render(document as unknown as HTMLElement, {
      microModeScale: 20,
      width: 100,
      height: 100,
    }),
  );
  setLabelBox(restruct.atoms.get(a1), 0.2, 0.2);
  setLabelBox(restruct.atoms.get(a1), 0.2, -0.8, 'stereo');
  setLabelBox(restruct.bonds.get(bid), 1, -0.5);
  return { restruct, a1, a2, bid };
}

describe('closest.stereoLabel', () => {
  it('finds an atom CIP label under the pointer', () => {
    const { restruct, a1 } = buildWithLabels();

    expect(closest.stereoLabel(restruct, new Vec2(0.3, 0.3))).toEqual({
      owner: 'atoms',
      id: a1,
      kind: 'cip',
    });
  });

  it('finds a bond CIP label under the pointer', () => {
    const { restruct, bid } = buildWithLabels();

    expect(closest.stereoLabel(restruct, new Vec2(1.2, -0.4))).toEqual({
      owner: 'bonds',
      id: bid,
      kind: 'cip',
    });
  });

  it('finds an atom enhanced-stereo label under the pointer', () => {
    const { restruct, a1 } = buildWithLabels();

    expect(closest.stereoLabel(restruct, new Vec2(0.3, -0.7))).toEqual({
      owner: 'atoms',
      id: a1,
      kind: 'enhanced',
    });
  });

  it('skips an enhanced-stereo box left over after the label was removed', () => {
    const { restruct, a1 } = buildWithLabels();
    const atom = restruct.molecule.atoms.get(a1);
    if (atom) atom.stereoLabel = null;

    expect(closest.stereoLabel(restruct, new Vec2(0.3, -0.7))).toBeNull();
  });

  it('finds nothing outside the label boxes, even on the atom', () => {
    const { restruct } = buildWithLabels();

    expect(closest.stereoLabel(restruct, new Vec2(0, 0))).toBeNull();
  });

  it('skips a box left over after the CIP value was removed', () => {
    const { restruct, a1 } = buildWithLabels();
    const atom = restruct.molecule.atoms.get(a1);
    if (atom) atom.cip = null;

    expect(closest.stereoLabel(restruct, new Vec2(0.3, 0.3))).toBeNull();
  });

  it('is not one of the maps other tools search', () => {
    const { restruct } = buildWithLabels();

    const item = closest.item(restruct, new Vec2(0.3, 0.3), null, null, {
      microModeScale: 20,
    } as RenderOptions);

    expect(item?.map).not.toBe('stereoLabels');
  });
});
