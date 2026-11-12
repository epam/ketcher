import { select } from 'd3';
import { type Mock } from 'vitest';
import { AtomRenderer } from '../AtomRenderer';
import {
  AtomLabel,
  type CoreAtomLabel,
  type GenericAtomLabel,
} from 'domain/constants';
import { AtomList } from 'domain/entities/atomList';
import { type Atom, AtomRadical } from 'domain/entities/CoreAtom';
import { provideEditorInstance } from 'application/editor/editorSingleton';
import { ElementColor } from 'domain/constants';
import type { Settings } from 'application/settings';

const SVG_NAMESPACE_URI = 'http://www.w3.org/2000/svg';

// The singleton needs a live canvas; isLabelVisible only reads its viewModel.
vi.mock('application/editor/editorSingleton', () => ({
  provideEditorInstance: vi.fn(),
}));

/**
 * Helper to call a getter on AtomRenderer without going through the
 * full constructor (which requires a live D3/SVG canvas and editor instance).
 * We set `this.atom` directly on the prototype context using a partial mock.
 */
function callGetter<K extends keyof AtomRenderer>(
  getterName: K,
  atom: Pick<Atom, 'label' | 'properties'>,
): AtomRenderer[K] {
  const descriptor = Object.getOwnPropertyDescriptor(
    AtomRenderer.prototype,
    getterName,
  );
  if (!descriptor?.get) {
    throw new Error(`No getter found for ${String(getterName)}`);
  }
  // Call the getter with a context whose `atom` property is the mock atom
  return descriptor.get.call({ atom }) as AtomRenderer[K];
}

function mockAtom(
  label: CoreAtomLabel,
  properties: Atom['properties'] = {},
): Pick<Atom, 'label' | 'properties'> {
  return { label, properties };
}

describe('AtomRenderer.labelText', () => {
  it('returns the element label for a regular atom', () => {
    expect(callGetter('labelText', mockAtom(AtomLabel.C))).toBe('C');
  });

  it('returns the alias when the atom has an alias', () => {
    expect(
      callGetter('labelText', mockAtom(AtomLabel.C, { alias: 'MyAlias' })),
    ).toBe('MyAlias');
  });

  it('returns bracket notation for an atom-list atom', () => {
    // Elements: C=6, N=7, O=8
    const atomList = new AtomList({ notList: false, ids: [6, 7, 8] });
    expect(
      callGetter('labelText', mockAtom('L#' as GenericAtomLabel, { atomList })),
    ).toBe('[C,N,O]');
  });

  it('returns negated bracket notation for a not-list atom', () => {
    const atomList = new AtomList({ notList: true, ids: [6, 7, 8] });
    expect(
      callGetter('labelText', mockAtom('L#' as GenericAtomLabel, { atomList })),
    ).toBe('![C,N,O]');
  });

  it('returns the generic label string for a generic atom', () => {
    expect(callGetter('labelText', mockAtom('Q' as GenericAtomLabel))).toBe(
      'Q',
    );
  });

  it('returns the R-group label for a single-R-group placeholder atom', () => {
    expect(
      callGetter(
        'labelText',
        mockAtom('R#' as GenericAtomLabel, { rglabel: 1 }),
      ),
    ).toBe('R1');
  });

  it('returns the concatenated R-group label for a multi-R-group placeholder atom', () => {
    // bit 0 (R1) and bit 3 (R4) set: 1 | 8 = 9
    expect(
      callGetter(
        'labelText',
        mockAtom('R#' as GenericAtomLabel, { rglabel: 9 }),
      ),
    ).toBe('R1R4');
  });

  it('prefers alias over rglabel', () => {
    expect(
      callGetter(
        'labelText',
        mockAtom('R#' as GenericAtomLabel, { rglabel: 1, alias: 'MyAlias' }),
      ),
    ).toBe('MyAlias');
  });
});

describe('AtomRenderer.isGenericLabel', () => {
  it('returns false for a regular element atom', () => {
    expect(callGetter('isGenericLabel', mockAtom(AtomLabel.C))).toBe(false);
  });

  it('returns true for all 8 atom generic labels', () => {
    const genericLabels: GenericAtomLabel[] = [
      'A',
      'AH',
      'Q',
      'QH',
      'M',
      'MH',
      'X',
      'XH',
    ];
    for (const label of genericLabels) {
      expect(callGetter('isGenericLabel', mockAtom(label))).toBe(true);
    }
  });

  it('returns false for atom-list marker label', () => {
    expect(
      callGetter('isGenericLabel', mockAtom('L#' as GenericAtomLabel)),
    ).toBe(false);
  });
});

describe('AtomRenderer.isLabelVisible', () => {
  const getIsLabelVisible = (atom: object, neighborCount: number) => {
    const halfEdges = Array.from({ length: neighborCount }, (_, index) => ({
      direction: { x: Math.cos(index), y: Math.sin(index) },
    }));
    (provideEditorInstance as Mock).mockReturnValue({
      viewModel: { atomsToHalfEdges: new Map([[atom, halfEdges]]) },
    });
    const descriptor = Object.getOwnPropertyDescriptor(
      AtomRenderer.prototype,
      'isLabelVisible',
    );
    if (!descriptor?.get) {
      throw new Error('No getter found for isLabelVisible');
    }
    return descriptor.get.call({
      atom,
      isAtomTerminal: neighborCount <= 1,
    });
  };

  const plainCarbon = {
    label: AtomLabel.C,
    hasCharge: false,
    hasRadical: false,
    hasAlias: false,
    hasExplicitValence: false,
    hasExplicitIsotope: false,
  };

  it('hides the label of a carbon with several bonds and a good valence', () => {
    expect(getIsLabelVisible({ ...plainCarbon, hasBadValence: false }, 3)).toBe(
      false,
    );
  });

  it('shows the label of a carbon with a bad valence', () => {
    expect(getIsLabelVisible({ ...plainCarbon, hasBadValence: true }, 6)).toBe(
      true,
    );
  });

  it('hides the label of a terminal carbon that owns an R-group attachment point, matching micro mode', () => {
    // Micro mode's `isLabelVisible` (reatom.ts) never labels a plain carbon
    // that owns an R-group attachment point, regardless of degree - the
    // attachment-point stub itself marks the site.
    const atom = { ...plainCarbon, hasBadValence: false };
    const halfEdges = [{ direction: { x: 1, y: 0 } }];

    (provideEditorInstance as Mock).mockReturnValue({
      viewModel: { atomsToHalfEdges: new Map([[atom, halfEdges]]) },
    });

    const descriptor = Object.getOwnPropertyDescriptor(
      AtomRenderer.prototype,
      'isLabelVisible',
    );
    if (!descriptor?.get) {
      throw new Error('No getter found for isLabelVisible');
    }

    expect(
      descriptor.get.call({
        atom,
        isAtomTerminal: true,
        hasRGroupAttachmentPoint: true,
      }),
    ).toBe(false);
  });
});

describe('AtomRenderer.hasRGroupAttachmentPoint', () => {
  // Reads `Atom.rgroupAttachmentPoint` directly - a back-reference
  // `DrawingEntitiesManager` keeps in sync - rather than asking the editor
  // singleton to search `drawingEntitiesManager.rgroupAttachmentPoints` for
  // a match, so no `provideEditorInstance` mock is needed here.
  const getHasRGroupAttachmentPoint = (atom: Partial<Atom>) => {
    const descriptor = Object.getOwnPropertyDescriptor(
      AtomRenderer.prototype,
      'hasRGroupAttachmentPoint',
    );
    if (!descriptor?.get) {
      throw new Error('No getter found for hasRGroupAttachmentPoint');
    }

    return descriptor.get.call({ atom });
  };

  it('is true when the atom owns an R-group attachment point', () => {
    expect(
      getHasRGroupAttachmentPoint({
        rgroupAttachmentPoint: {} as Atom['rgroupAttachmentPoint'],
      }),
    ).toBe(true);
  });

  it('is false when the atom owns no R-group attachment point', () => {
    expect(getHasRGroupAttachmentPoint({})).toBe(false);
  });
});

describe('AtomRenderer isotope and radical layout (#12616)', () => {
  const SVG_NAMESPACE = 'http://www.w3.org/2000/svg';

  // The element letter moves from `before` to `after` once the isotope is put
  // in front of it, as the browser lays the label out
  const appendIsotope = (
    elementLetterBoxes: Array<Pick<DOMRect, 'x' | 'width'>>,
    labelX: number,
  ) => {
    const textNode = document.createElementNS(SVG_NAMESPACE, 'text');
    textNode.setAttribute('x', String(labelX));
    const getBBox = vi.fn();
    elementLetterBoxes.forEach((box) => getBBox.mockReturnValueOnce(box));
    const appendExplicitIsotope = Reflect.get(
      AtomRenderer.prototype,
      'appendExplicitIsotope',
    );
    const getElementLabelCenterX = Reflect.get(
      AtomRenderer.prototype,
      'getElementLabelCenterX',
    );
    const renderer = {
      atom: { hasExplicitIsotope: true, properties: { isotope: 14 } },
      labelColor: '#000',
      textElement: select(textNode),
      elementLabelElement: { node: () => ({ getBBox }) },
      getElementLabelCenterX,
    };

    appendExplicitIsotope.call(renderer);

    return textNode;
  };

  it('keeps the element letter on the atom point when an isotope is added', () => {
    // the isotope pushed the letter 8 px to the right
    const textNode = appendIsotope(
      [
        { x: -5, width: 9 },
        { x: 3, width: 9 },
      ],
      -5,
    );

    expect(textNode.getAttribute('x')).toBe('-13');
    expect(textNode.firstElementChild?.textContent).toBe('14');
  });

  it('keeps the label where it is when the letter is not moved', () => {
    const textNode = appendIsotope(
      [
        { x: -4, width: 9 },
        { x: -4, width: 9 },
      ],
      5,
    );

    expect(textNode.getAttribute('x')).toBe('5');
  });

  it('draws the radical at the atom point, above the element letter', () => {
    const rootNode = document.createElementNS(SVG_NAMESPACE, 'g');
    const appendRadical = Reflect.get(AtomRenderer.prototype, 'appendRadical');

    appendRadical.call({
      atom: { hasRadical: true, properties: { radical: AtomRadical.Single } },
      labelColor: '#000',
      rootElement: select(rootNode),
    });

    expect(
      [...rootNode.querySelectorAll('circle')].map((dot) =>
        Number(dot.getAttribute('cx')),
      ),
    ).toEqual([3, -3]);
  });
});

describe('AtomRenderer.isLabelVisible with settings', () => {
  const plainCarbon = {
    label: AtomLabel.C,
    hasCharge: false,
    hasRadical: false,
    hasAlias: false,
    hasExplicitValence: false,
    hasExplicitIsotope: false,
    hasBadValence: false,
  };

  const getIsLabelVisible = (
    atom: object,
    neighborCount: number,
    settings: Partial<Settings> | undefined,
  ) => {
    const halfEdges = Array.from({ length: neighborCount }, (_, index) => ({
      direction: { x: Math.cos(index), y: Math.sin(index) },
    }));
    (provideEditorInstance as Mock).mockReturnValue({
      viewModel: { atomsToHalfEdges: new Map([[atom, halfEdges]]) },
    });
    const descriptor = Object.getOwnPropertyDescriptor(
      AtomRenderer.prototype,
      'isLabelVisible',
    );
    if (!descriptor?.get) {
      throw new Error('No getter found for isLabelVisible');
    }
    return descriptor.get.call({
      atom,
      isAtomTerminal: neighborCount <= 1,
      settings,
    });
  };

  it('shows a mid-chain carbon label when carbonExplicitly is enabled', () => {
    expect(getIsLabelVisible(plainCarbon, 3, { carbonExplicitly: true })).toBe(
      true,
    );
  });

  it('hides a mid-chain carbon label when carbonExplicitly is disabled', () => {
    expect(getIsLabelVisible(plainCarbon, 3, { carbonExplicitly: false })).toBe(
      false,
    );
  });

  it('shows a mid-chain carbon label when showHydrogenLabels is On', () => {
    expect(
      getIsLabelVisible(plainCarbon, 3, { showHydrogenLabels: 'On' }),
    ).toBe(true);
  });

  it('hides a terminal atom label when showHydrogenLabels is off', () => {
    expect(
      getIsLabelVisible(plainCarbon, 1, { showHydrogenLabels: 'off' }),
    ).toBe(false);
  });

  it('shows a terminal atom label by default (no settings)', () => {
    expect(getIsLabelVisible(plainCarbon, 1, undefined)).toBe(true);
  });

  it('forces a mid-chain carbon label visible for bad valence only when showValenceWarnings is enabled', () => {
    const badValenceCarbon = { ...plainCarbon, hasBadValence: true };
    expect(
      getIsLabelVisible(badValenceCarbon, 3, { showValenceWarnings: true }),
    ).toBe(true);
    expect(
      getIsLabelVisible(badValenceCarbon, 3, { showValenceWarnings: false }),
    ).toBe(false);
  });
});

describe('AtomRenderer.shouldDisplayHydrogen', () => {
  const getShouldDisplayHydrogen = (
    atom: Pick<Atom, 'label'>,
    isAtomTerminal: boolean,
    settings: Partial<Settings> | undefined,
  ) => {
    const descriptor = Object.getOwnPropertyDescriptor(
      AtomRenderer.prototype,
      'shouldDisplayHydrogen',
    );
    if (!descriptor?.get) {
      throw new Error('No getter found for shouldDisplayHydrogen');
    }
    return descriptor.get.call({ atom, isAtomTerminal, settings });
  };

  it('is always true when showHydrogenLabels is On', () => {
    expect(
      getShouldDisplayHydrogen({ label: AtomLabel.C }, false, {
        showHydrogenLabels: 'On',
      }),
    ).toBe(true);
  });

  it('is always false when showHydrogenLabels is off', () => {
    expect(
      getShouldDisplayHydrogen({ label: AtomLabel.N }, true, {
        showHydrogenLabels: 'off',
      }),
    ).toBe(false);
  });

  it('follows terminal-only when showHydrogenLabels is Terminal', () => {
    expect(
      getShouldDisplayHydrogen({ label: AtomLabel.C }, true, {
        showHydrogenLabels: 'Terminal',
      }),
    ).toBe(true);
    expect(
      getShouldDisplayHydrogen({ label: AtomLabel.C }, false, {
        showHydrogenLabels: 'Terminal',
      }),
    ).toBe(false);
  });

  it('follows hetero-only when showHydrogenLabels is Hetero', () => {
    expect(
      getShouldDisplayHydrogen({ label: AtomLabel.N }, false, {
        showHydrogenLabels: 'Hetero',
      }),
    ).toBe(true);
    expect(
      getShouldDisplayHydrogen({ label: AtomLabel.C }, false, {
        showHydrogenLabels: 'Hetero',
      }),
    ).toBe(false);
  });
});

describe('AtomRenderer.labelColor', () => {
  const getLabelColor = (
    atom: Pick<Atom, 'label' | 'properties'>,
    settings: Partial<Settings> | undefined,
  ) => {
    const descriptor = Object.getOwnPropertyDescriptor(
      AtomRenderer.prototype,
      'labelColor',
    );
    if (!descriptor?.get) {
      throw new Error('No getter found for labelColor');
    }
    return descriptor.get.call({ atom, settings });
  };

  it('uses per-element coloring when atomColoring is enabled', () => {
    expect(getLabelColor(mockAtom(AtomLabel.N), { atomColoring: true })).toBe(
      ElementColor[AtomLabel.N],
    );
  });

  it('uses monochrome when atomColoring is disabled', () => {
    expect(getLabelColor(mockAtom(AtomLabel.N), { atomColoring: false })).toBe(
      '#000',
    );
  });

  it('defaults to per-element coloring with no settings', () => {
    expect(getLabelColor(mockAtom(AtomLabel.N), undefined)).toBe(
      ElementColor[AtomLabel.N],
    );
  });
});

describe('AtomRenderer.getStereoLabelColor', () => {
  const getStereoLabelColor = (
    stereoLabel: string | undefined,
    settings: Partial<Settings> | undefined,
  ) => {
    const atom = { properties: { stereoLabel } };
    const descriptor = Object.getOwnPropertyDescriptor(
      AtomRenderer.prototype,
      'getStereoLabelColor',
    );
    if (!descriptor?.value) {
      throw new Error('No method found for getStereoLabelColor');
    }
    return descriptor.value.call({ atom, settings });
  };

  it('uses a custom color for AND centers', () => {
    expect(getStereoLabelColor('&1', { colorOfAndCenters: '#123456' })).toBe(
      '#123456',
    );
  });

  it('uses a custom color for OR centers', () => {
    expect(getStereoLabelColor('or1', { colorOfOrCenters: '#654321' })).toBe(
      '#654321',
    );
  });

  it('uses a custom color for absolute centers', () => {
    expect(
      getStereoLabelColor('abs', { colorOfAbsoluteCenters: '#abcdef' }),
    ).toBe('#abcdef');
  });

  it('falls back to monochrome when colorStereogenicCenters is Off', () => {
    expect(
      getStereoLabelColor('&1', {
        colorOfAndCenters: '#123456',
        colorStereogenicCenters: 'Off',
      }),
    ).toBe('#000');
  });

  it('falls back to monochrome when colorStereogenicCenters is BondsOnly', () => {
    expect(
      getStereoLabelColor('&1', {
        colorOfAndCenters: '#123456',
        colorStereogenicCenters: 'BondsOnly',
      }),
    ).toBe('#000');
  });
});

describe('AtomRenderer.getStereoLabelOpacity', () => {
  const getStereoLabelOpacity = (
    stereoLabel: string | undefined,
    settings: Partial<Settings> | undefined,
  ) => {
    const atom = { properties: { stereoLabel } };
    const descriptor = Object.getOwnPropertyDescriptor(
      AtomRenderer.prototype,
      'getStereoLabelOpacity',
    );
    if (!descriptor?.value) {
      throw new Error('No method found for getStereoLabelOpacity');
    }
    return descriptor.value.call({ atom, settings });
  };

  it('is fully opaque when autoFadeOfStereoLabels is disabled', () => {
    expect(getStereoLabelOpacity('&2', { autoFadeOfStereoLabels: false })).toBe(
      1,
    );
  });

  it('fades an AND label by its group number when enabled', () => {
    expect(getStereoLabelOpacity('&2', { autoFadeOfStereoLabels: true })).toBe(
      0.9,
    );
  });

  it('never fades an absolute-center label', () => {
    expect(getStereoLabelOpacity('abs', { autoFadeOfStereoLabels: true })).toBe(
      1,
    );
  });

  it('is fully opaque when colorStereogenicCenters is Off', () => {
    expect(
      getStereoLabelOpacity('&2', {
        autoFadeOfStereoLabels: true,
        colorStereogenicCenters: 'Off',
      }),
    ).toBe(1);
  });
});

/**
These exercise the real D3 append/attr chain (rather than calling a getter
with a plain-object context) since the fix under test is a 'font-size'
attribute set on an appended `tspan`, mirroring micro mode's
`fontszsubInPx`-driven subscript/superscript text (hydrogen count, charge,
explicit valence, isotope) in `reatom.ts`.
*/
describe('AtomRenderer subscript/superscript font size (fontszsub)', () => {
  function createTextElement() {
    const svg = document.createElementNS(SVG_NAMESPACE_URI, 'svg');
    const text = document.createElementNS(SVG_NAMESPACE_URI, 'text');
    svg.append(text);
    return select(text);
  }

  function callAppend<K extends keyof AtomRenderer>(
    methodName: K,
    context: Record<string, unknown>,
  ) {
    const descriptor = Object.getOwnPropertyDescriptor(
      AtomRenderer.prototype,
      methodName,
    );
    if (!descriptor?.value) {
      throw new Error(`No method found for ${String(methodName)}`);
    }
    descriptor.value.call(context);
  }

  it('sizes the hydrogen count subscript by fontszsub', () => {
    const textElement = createTextElement();
    callAppend('appendLabel' as never, {
      isLabelVisible: true,
      atom: {
        calculateValence: () => ({ hydrogenAmount: 3 }),
        hasExplicitIsotope: false,
        hasAlias: false,
      },
      shouldHydrogenBeOnLeft: false,
      shouldDisplayHydrogen: true,
      isHydrogenLabel: false,
      settings: { fontszsub: 42, fontsz: 13, font: '30px Arial' },
      rootElement: textElement,
      isItalicLabel: false,
      displayLabelText: 'C',
      labelColor: '#000',
    });

    const hydrogenCountTspan = textElement
      .selectAll<SVGTSpanElement, unknown>('tspan')
      .nodes()
      .find((node) => node.textContent === '3');
    expect(hydrogenCountTspan?.getAttribute('font-size')).toBe('42px');
  });

  it('falls back to 13px for the hydrogen count subscript with no settings', () => {
    const textElement = createTextElement();
    callAppend('appendLabel' as never, {
      isLabelVisible: true,
      atom: {
        calculateValence: () => ({ hydrogenAmount: 2 }),
        hasExplicitIsotope: false,
        hasAlias: false,
      },
      shouldHydrogenBeOnLeft: false,
      shouldDisplayHydrogen: true,
      isHydrogenLabel: false,
      settings: undefined,
      rootElement: textElement,
      isItalicLabel: false,
      displayLabelText: 'C',
      labelColor: '#000',
    });

    const hydrogenCountTspan = textElement
      .selectAll<SVGTSpanElement, unknown>('tspan')
      .nodes()
      .find((node) => node.textContent === '2');
    expect(hydrogenCountTspan?.getAttribute('font-size')).toBe('13px');
  });

  it('sizes the charge tspan by fontszsub', () => {
    const textElement = createTextElement();
    callAppend('appendCharge' as never, {
      atom: { hasCharge: true, properties: { charge: 2 } },
      settings: { showCharge: true, fontszsub: 20 },
      labelColor: '#000',
      textElement,
    });

    expect(textElement.select('tspan').attr('font-size')).toBe('20px');
  });

  it('sizes the explicit valence tspan by fontszsub', () => {
    const textElement = createTextElement();
    callAppend('appendExplicitValence' as never, {
      atom: { hasExplicitValence: true, properties: { explicitValence: 2 } },
      settings: { showValence: true, fontszsub: 25 },
      labelColor: '#000',
      textElement,
    });

    expect(textElement.select('tspan').attr('font-size')).toBe('25px');
  });

  it('sizes the explicit isotope tspan by fontszsub', () => {
    const textElement = createTextElement();
    callAppend('appendExplicitIsotope' as never, {
      atom: { hasExplicitIsotope: true, properties: { isotope: 14 } },
      settings: { fontszsub: 30 },
      labelColor: '#000',
      textElement,
      getElementLabelCenterX: Reflect.get(
        AtomRenderer.prototype,
        'getElementLabelCenterX',
      ),
    });

    expect(textElement.select('tspan').attr('font-size')).toBe('30px');
  });
});

/**
Regression test: the CIP overlay's font size must track `fontsz` (scaled
the same 0.8 fraction micro mode's `reatom.ts` uses), not `fontszsub` - the
two settings happen to share the default value of 13, which let a prior
`fontszsub`-based implementation pass unit tests while still rendering CIP
labels at the wrong size (13px instead of 10px) whenever `fontsz` and
`fontszsub` diverged, and broke macro-mode screenshot tests at the shared
default.
*/
describe('AtomRenderer.getCIPLabelFontSize', () => {
  function callGetCIPLabelFontSize(context: Record<string, unknown>) {
    const descriptor = Object.getOwnPropertyDescriptor(
      AtomRenderer.prototype,
      'getCIPLabelFontSize',
    );
    if (!descriptor?.value) {
      throw new Error('No method found for getCIPLabelFontSize');
    }
    return descriptor.value.call(context) as number;
  }

  it('sizes the CIP label as 80% of fontsz, matching micro mode', () => {
    expect(
      callGetCIPLabelFontSize({ settings: { fontsz: 20, fontszsub: 42 } }),
    ).toBe(16);
  });

  it('matches the historical 10px CIP label size at the default fontsz', () => {
    expect(callGetCIPLabelFontSize({ settings: { fontsz: 13 } })).toBe(10);
  });

  it('falls back to 10px (80% of the default fontsz of 13) with no settings', () => {
    expect(callGetCIPLabelFontSize({ settings: undefined })).toBe(10);
  });
});

describe('AtomRenderer.redrawLabel', () => {
  function callRedrawLabel(context: Record<string, unknown>) {
    const descriptor = Object.getOwnPropertyDescriptor(
      AtomRenderer.prototype,
      'redrawLabel',
    );
    if (!descriptor?.value) {
      throw new Error('No method found for redrawLabel');
    }
    descriptor.value.call(context);
  }

  it('re-appends the stereo and CIP labels it removes, after the other atom properties', () => {
    const calls: string[] = [];
    const stub = (name: string) => () => calls.push(name);
    const context = {
      removeLabel: stub('removeLabel'),
      appendLabel: stub('appendLabel'),
      updateSelectionContour: stub('updateSelectionContour'),
      appendHover: stub('appendHover'),
      appendAtomProperties: stub('appendAtomProperties'),
      appendBadValenceWarning: stub('appendBadValenceWarning'),
      appendStereoLabel: stub('appendStereoLabel'),
      appendCIPLabel: stub('appendCIPLabel'),
      appendQueryLabel: stub('appendQueryLabel'),
    };

    callRedrawLabel(context);

    expect(calls).toContain('appendStereoLabel');
    expect(calls).toContain('appendCIPLabel');
    expect(calls.indexOf('appendStereoLabel')).toBeLessThan(
      calls.indexOf('appendCIPLabel'),
    );
    expect(calls.indexOf('appendCIPLabel')).toBeLessThan(
      calls.indexOf('appendQueryLabel'),
    );
  });
});
