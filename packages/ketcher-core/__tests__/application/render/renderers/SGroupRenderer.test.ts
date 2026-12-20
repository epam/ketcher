import { vi } from 'vitest';
import { SGroupRenderer } from 'application/render/renderers/SGroupRenderer';
import { notifyRenderComplete } from 'application/render/notifyRenderComplete';
import {
  Atom,
  Bond,
  MonomerMicromolecule,
  SGroup,
  SGroupAttachmentPoint,
  Struct,
  Vec2,
} from 'domain/entities';
import { Peptide } from 'domain/entities/Peptide';
import { SGroupDrawingEntity } from 'domain/entities/SGroupDrawingEntity';
import { createPolymerEditorCanvas } from '../../../helpers/dom';
import { peptideMonomerItem } from '../../../mock-data';

vi.mock('paper', () => ({ default: { setup: vi.fn() } }));

describe('SGroupRenderer hover', () => {
  let canvas: SVGSVGElement;
  const onRenderComplete = vi.fn();

  beforeEach(() => {
    vi.useFakeTimers();
    notifyRenderComplete.cancel();
    window.addEventListener('renderComplete', onRenderComplete);
    canvas = createPolymerEditorCanvas();
  });

  afterEach(() => {
    canvas.remove();
    window.removeEventListener('renderComplete', onRenderComplete);
    notifyRenderComplete.cancel();
    vi.useRealTimers();
  });

  it('notifies after drawing the highlight, but not when it is already visible', () => {
    const struct = new Struct();
    const atomId = struct.atoms.add(
      new Atom({ label: 'C', pp: new Vec2(0, 0) }),
    );
    const group = new SGroup(SGroup.TYPES.SRU);
    group.atoms = [atomId];
    const monomer = new Peptide({ ...peptideMonomerItem, struct });
    const renderer = new SGroupRenderer(
      new SGroupDrawingEntity(group, monomer, 0),
    );
    renderer.show();

    const area = canvas.querySelector('[data-testid="s-group"] > rect');
    expect(area).not.toBeNull();
    area?.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }));
    expect(canvas.querySelector('[stroke="#0097A8"]')).not.toBeNull();
    expect(onRenderComplete).not.toHaveBeenCalled();

    vi.advanceTimersByTime(50);
    expect(onRenderComplete).toHaveBeenCalledTimes(1);

    area?.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }));
    vi.advanceTimersByTime(50);
    expect(onRenderComplete).toHaveBeenCalledTimes(1);

    area?.dispatchEvent(new MouseEvent('mouseleave'));
    vi.advanceTimersByTime(50);
    expect(onRenderComplete).toHaveBeenCalledTimes(1);
  });

  it('excludes hidden leaving-group atoms when calculating bracketBox', () => {
    const struct = new Struct();
    const visibleAtomId = struct.atoms.add(
      new Atom({ label: 'N', pp: new Vec2(10, 0), fragment: 0 }),
    );
    const hiddenLeavingAtomId = struct.atoms.add(
      new Atom({ label: 'H', pp: new Vec2(0, -10), fragment: 0 }),
    );
    const neighborAtomId = struct.atoms.add(
      new Atom({ label: 'C', pp: new Vec2(5, 0), fragment: 1 }),
    );

    const monomer = new Peptide({ ...peptideMonomerItem, struct });
    const group = new MonomerMicromolecule(SGroup.TYPES.SUP, monomer);
    group.data.expanded = true;
    group.data.name = 'A';
    group.atoms = [visibleAtomId, hiddenLeavingAtomId];
    group.addAttachmentPoints(
      [new SGroupAttachmentPoint(visibleAtomId, hiddenLeavingAtomId, 'R1', 1)],
      false,
    );
    const sGroupId = struct.sgroups.add(group);
    group.id = sGroupId;
    struct.atoms.get(visibleAtomId)?.sgs.add(sGroupId);
    struct.atoms.get(hiddenLeavingAtomId)?.sgs.add(sGroupId);

    struct.bonds.add(
      new Bond({
        type: Bond.PATTERN.TYPE.SINGLE,
        begin: visibleAtomId,
        end: neighborAtomId,
        beginSuperatomAttachmentPointNumber: 1,
      }),
    );

    const renderer = new SGroupRenderer(
      new SGroupDrawingEntity(group, monomer, 0),
    );
    renderer.show();

    expect(group.bracketBox).not.toBeNull();
    expect(group.bracketBox?.p0.x).toBeGreaterThan(9);
    expect(group.bracketBox?.p0.y).toBeGreaterThan(-1);
    expect(group.bracketBox?.p1.x).toBeLessThan(11);
    expect(group.bracketBox?.p1.y).toBeLessThan(1);
  });
});
