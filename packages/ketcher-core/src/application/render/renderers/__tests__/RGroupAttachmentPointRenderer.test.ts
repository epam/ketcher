import { type Mock } from 'vitest';
import { RGroupAttachmentPointRenderer } from '../RGroupAttachmentPointRenderer';
import { Vec2 } from 'domain/entities/vec2';
import type { Atom } from 'domain/entities/CoreAtom';
import { BondType } from 'domain/entities/CoreBond';
import { provideEditorInstance } from 'application/editor/editorSingleton';

// The renderer's direction/numbering logic reads the singleton's viewModel
// and drawingEntitiesManager; neither needs a live canvas (same constraint
// AtomRenderer.test.ts notes for its own `provideEditorInstance` usage).
vi.mock('application/editor/editorSingleton', () => ({
  provideEditorInstance: vi.fn(),
}));

function mockAtom(x: number, y: number): Atom {
  return { position: new Vec2(x, y) } as Atom;
}

/**
 * Exercises the renderer's pure direction-vector geometry without
 * constructing a real instance - the constructor needs a live D3/SVG canvas
 * (see AtomRenderer.test.ts's callGetter for the same constraint).
 */
function calculateDirectionVector(atom: Atom) {
  const context = Object.create(RGroupAttachmentPointRenderer.prototype);
  context.rgroupAttachmentPointDrawingEntity = { atom };

  return (
    RGroupAttachmentPointRenderer.prototype as unknown as {
      calculateDirectionVector: (this: typeof context) => Vec2;
    }
  ).calculateDirectionVector.call(context);
}

function isNumberingRequired() {
  return (
    RGroupAttachmentPointRenderer.prototype as unknown as {
      isNumberingRequired: () => boolean;
    }
  ).isNumberingRequired.call({});
}

describe('RGroupAttachmentPointRenderer direction vector', () => {
  it('offsets 120 degrees from a single bonded neighbor, matching micro mode', () => {
    // An atom with exactly one bond is a special case ported from micro
    // mode's `getAttachmentDirectionForOnlyOneBond`: it offsets from that
    // bond's angle rather than bisecting the "largest open sector", which
    // for a single bond is the full circle (2π) and would otherwise land
    // exactly opposite it (π).
    const atom = mockAtom(0, 0);
    const halfEdge = { angle: 0, bond: { type: BondType.Single } };

    (provideEditorInstance as Mock).mockReturnValue({
      viewModel: {
        atomsToHalfEdges: new Map([[atom, [halfEdge]]]),
        getLargestSectorFromAtomNeighbours: () => ({
          neighborAngle: 0,
          largestAngle: 2 * Math.PI,
        }),
      },
    });

    const direction = calculateDirectionVector(atom);
    const expectedAngle = (2 * Math.PI) / 3;

    expect(direction.x).toBeCloseTo(Math.cos(expectedAngle));
    expect(direction.y).toBeCloseTo(Math.sin(expectedAngle));
  });

  it('offsets 180 degrees from a single triple-bonded neighbor', () => {
    const atom = mockAtom(0, 0);
    const halfEdge = { angle: 0, bond: { type: BondType.Triple } };

    (provideEditorInstance as Mock).mockReturnValue({
      viewModel: {
        atomsToHalfEdges: new Map([[atom, [halfEdge]]]),
        getLargestSectorFromAtomNeighbours: () => ({
          neighborAngle: 0,
          largestAngle: 2 * Math.PI,
        }),
      },
    });

    const direction = calculateDirectionVector(atom);

    expect(direction.x).toBeCloseTo(-1);
    expect(direction.y).toBeCloseTo(0, 5);
  });

  it('defaults to a fixed direction for an atom with no neighbors', () => {
    const atom = mockAtom(0, 0);

    (provideEditorInstance as Mock).mockReturnValue({
      viewModel: {
        atomsToHalfEdges: new Map(),
        getLargestSectorFromAtomNeighbours: () => ({
          neighborAngle: 0,
          largestAngle: 0,
        }),
      },
    });

    const direction = calculateDirectionVector(atom);

    expect(direction.x).toBeCloseTo(1);
    expect(direction.y).toBeCloseTo(0, 5);
  });
});

describe('RGroupAttachmentPointRenderer numbering rule (task 4.5)', () => {
  it('requires no number when no secondary attachment point exists on the canvas', () => {
    (provideEditorInstance as Mock).mockReturnValue({
      drawingEntitiesManager: {
        rgroupAttachmentPoints: new Map([
          [0, { type: 'primary' }],
          [1, { type: 'primary' }],
        ]),
      },
    });

    expect(isNumberingRequired()).toBe(false);
  });

  it('requires numbers on every attachment point once a secondary one exists anywhere on the canvas', () => {
    (provideEditorInstance as Mock).mockReturnValue({
      drawingEntitiesManager: {
        rgroupAttachmentPoints: new Map([
          [0, { type: 'primary' }],
          [1, { type: 'secondary' }],
        ]),
      },
    });

    expect(isNumberingRequired()).toBe(true);
  });
});

describe('RGroupAttachmentPointRenderer hover-only overlay (task 4.6)', () => {
  it('drawSelection and moveSelection are no-ops, matching the RGroupRenderer precedent', () => {
    const renderer = Object.create(
      RGroupAttachmentPointRenderer.prototype,
    ) as RGroupAttachmentPointRenderer;

    expect(() => renderer.drawSelection()).not.toThrow();
    expect(() => renderer.moveSelection()).not.toThrow();
  });
});
