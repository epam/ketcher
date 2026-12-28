import { Vec2 } from 'domain/entities/vec2';
import { BondType } from 'domain/entities/CoreBond';
import type { BondVectors } from 'application/render/renderers/BondPathRenderer/constants';
import type { HalfEdge } from 'application/render/view-model/HalfEdge';
import SingleBondPathRenderer from '../SingleBondPathRenderer';
import DoubleBondPathRenderer from '../DoubleBondPathRenderer';
import SingleDownBondPathRenderer from '../SingleDownBondPathRenderer';

function makeBondVectors(): BondVectors {
  return {
    startPosition: new Vec2(0, 0),
    endPosition: new Vec2(10, 0),
    firstHalfEdge: { leftNormal: new Vec2(0, 1) } as HalfEdge,
    secondHalfEdge: {} as HalfEdge,
  };
}

describe('SingleBondPathRenderer geometry', () => {
  it('uses the default bond width with no geometry', () => {
    const [path] = SingleBondPathRenderer.preparePaths(makeBondVectors());
    expect(path.attrs['stroke-width']).toBe('2');
  });

  it('uses bondWidth from geometry when provided', () => {
    const [path] = SingleBondPathRenderer.preparePaths(
      makeBondVectors(),
      undefined,
      { bondWidth: 5 },
    );
    expect(path.attrs['stroke-width']).toBe('5');
  });
});

describe('DoubleBondPathRenderer geometry', () => {
  it('uses the default bond width and spacing with no geometry', () => {
    const [path] = DoubleBondPathRenderer.preparePaths(
      makeBondVectors(),
      0,
      BondType.Double,
    );
    expect(path.attrs['stroke-width']).toBe('2');
    // Default BondSpace is 6, so linesOffset (3) shifts each line by 3 along the normal.
    expect(path.d).toContain('M0,3');
    expect(path.d).toContain('M0,-3');
  });

  it('uses bondWidth and bondSpace from geometry when provided', () => {
    const [path] = DoubleBondPathRenderer.preparePaths(
      makeBondVectors(),
      0,
      BondType.Double,
      { bondWidth: 4, bondSpace: 10 },
    );
    expect(path.attrs['stroke-width']).toBe('4');
    expect(path.d).toContain('M0,5');
    expect(path.d).toContain('M0,-5');
  });
});

describe('SingleDownBondPathRenderer geometry', () => {
  const countLines = (d: string) => d.match(/M/g)?.length ?? 0;

  it('uses the default hash spacing with no geometry', () => {
    const [path] = SingleDownBondPathRenderer.preparePaths(makeBondVectors());
    expect(path.attrs['stroke-width']).toBe('2');
    expect(countLines(path.d)).toBe(3);
  });

  it('draws fewer, wider-spaced hash lines when hashSpacing is larger', () => {
    const defaultLines = countLines(
      SingleDownBondPathRenderer.preparePaths(makeBondVectors())[0].d,
    );
    const [path] = SingleDownBondPathRenderer.preparePaths(makeBondVectors(), {
      hashSpacing: 10,
    });
    expect(countLines(path.d)).toBeLessThan(defaultLines);
  });

  it('uses stereoBondWidth from geometry to widen the hash fan', () => {
    const narrow = SingleDownBondPathRenderer.preparePaths(makeBondVectors(), {
      stereoBondWidth: 1,
    })[0];
    const wide = SingleDownBondPathRenderer.preparePaths(makeBondVectors(), {
      stereoBondWidth: 20,
    })[0];
    expect(wide.d).not.toBe(narrow.d);
  });

  it('uses bondWidth from geometry for the stroke width', () => {
    const [path] = SingleDownBondPathRenderer.preparePaths(makeBondVectors(), {
      bondWidth: 7,
    });
    expect(path.attrs['stroke-width']).toBe('7');
  });
});
