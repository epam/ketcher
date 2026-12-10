import { type Mock } from 'vitest';
import { RGroupRenderer } from '../RGroupRenderer';
import { Vec2 } from 'domain/entities/vec2';
import type { Atom } from 'domain/entities/CoreAtom';
import { provideEditorInstance } from 'application/editor/editorSingleton';

// calculateBracketBox reads the singleton's drawingEntitiesManager to find
// attachment points on its member atoms; neither needs a live canvas (same
// constraint AtomRenderer.test.ts notes for its own `provideEditorInstance`
// usage).
vi.mock('application/editor/editorSingleton', () => ({
  provideEditorInstance: vi.fn(),
}));

/**
 * Exercises the renderer's pure bracket-box geometry without constructing a
 * real instance - the constructor needs a live D3/SVG canvas (see
 * AtomRenderer.test.ts's callGetter for the same constraint on
 * AtomRenderer), which a unit test does not have.
 */
function calculateBracketBox(memberAtoms: Atom[]) {
  const context = Object.assign(Object.create(RGroupRenderer.prototype), {
    rgroupDrawingEntity: { memberAtoms },
  });
  return (
    RGroupRenderer.prototype as unknown as {
      calculateBracketBox: (this: typeof context) => unknown;
    }
  ).calculateBracketBox.call(context);
}

function mockAtom(x: number, y: number): Atom {
  return { position: new Vec2(x, y) } as Atom;
}

beforeEach(() => {
  (provideEditorInstance as Mock).mockReturnValue({
    drawingEntitiesManager: { rgroupAttachmentPoints: new Map() },
  });
});

describe('RGroupRenderer bracket box', () => {
  it('returns null when there are no member atoms', () => {
    expect(calculateBracketBox([])).toBeNull();
  });

  it('spans a single member atom with padding', () => {
    const box = calculateBracketBox([mockAtom(1, 1)]) as {
      p0: Vec2;
      p1: Vec2;
    };

    expect(box.p0.x).toBeLessThan(1);
    expect(box.p1.x).toBeGreaterThan(1);
    expect(box.p0.y).toBeLessThan(1);
    expect(box.p1.y).toBeGreaterThan(1);
  });

  it('spans the union of all member atoms, even when they are far apart (task 2.8: a multi-fragment R-group gets one bracket around the union, not one per fragment)', () => {
    const box = calculateBracketBox([mockAtom(0, 0), mockAtom(10, 5)]) as {
      p0: Vec2;
      p1: Vec2;
    };

    expect(box.p0.x).toBeLessThan(0);
    expect(box.p1.x).toBeGreaterThan(10);
    expect(box.p0.y).toBeLessThan(0);
    expect(box.p1.y).toBeGreaterThan(5);
  });

  it('recomputes to follow a member atom after it moves (task 2.7)', () => {
    const atom = mockAtom(0, 0);
    const boxBeforeMove = calculateBracketBox([atom]) as { p1: Vec2 };

    atom.position.x = 100;
    const boxAfterMove = calculateBracketBox([atom]) as { p1: Vec2 };

    expect(boxAfterMove.p1.x).toBeGreaterThan(boxBeforeMove.p1.x);
  });
});

describe('RGroupRenderer bracket box leaves room for attachment-point stubs', () => {
  it("widens the box to cover a member atom's attachment-point stub, not just the atom itself", () => {
    const atom = mockAtom(0, 0);

    (provideEditorInstance as Mock).mockReturnValue({
      drawingEntitiesManager: {
        rgroupAttachmentPoints: new Map([[0, { atom, type: 'primary' }]]),
      },
      viewModel: {
        // No bonds: direction defaults to (1, 0), same as
        // RGroupAttachmentPointRenderer's own no-neighbor case.
        atomsToHalfEdges: new Map(),
        getLargestSectorFromAtomNeighbours: () => ({
          neighborAngle: 0,
          largestAngle: 0,
        }),
      },
    });

    const box = calculateBracketBox([atom]) as { p1: Vec2 };

    // The stub reaches x = 0.85 (RGROUP_ATTACHMENT_POINT_STEM_LENGTH); the
    // box must extend past that, not stop at the bare-atom padding (0.35).
    expect(box.p1.x).toBeGreaterThan(0.85);
  });
});

describe('RGroupRenderer hover-only overlay (task 2.6)', () => {
  it('drawSelection and moveSelection are no-ops, matching the SGroupRenderer precedent', () => {
    const renderer = Object.create(RGroupRenderer.prototype) as RGroupRenderer;

    expect(() => renderer.drawSelection()).not.toThrow();
    expect(() => renderer.moveSelection()).not.toThrow();
  });
});
