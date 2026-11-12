import { provideEditorInstance } from 'application/editor/editorSingleton';
import { BaseRenderer } from 'application/render/renderers/BaseRenderer';
import { type Atom, AtomRadical } from 'domain/entities/CoreAtom';
import { MonomerToAtomBond } from 'domain/entities/MonomerToAtomBond';
import { Coordinates } from 'application/editor/shared/coordinates';
import { editorEvents } from 'application/editor/editorEvents';
import { AtomLabel, ElementColor, Elements } from 'domain/constants';
import type { D3SvgElementSelection } from 'application/render/types';
import { VALENCE_MAP } from 'application/render/restruct/constants';
import { Box2Abs } from 'domain/entities/box2Abs';
import { Vec2 } from 'domain/entities/vec2';
import { StereoLabel } from 'domain/entities/atom';
import { StereoLabelStyleType } from 'application/render/restruct/generalEnumTypes';
import { StereoFlag } from 'domain/entities/fragment';
import { DEFAULT_SETTINGS, type Settings } from 'application/settings';
import { getStereoCenterColor } from 'application/render/renderers/stereoCenterColor';
import { getStereoLabelOpacity } from 'application/render/stereoLabelOpacity';
import utility from '../util';
import { assert, SettingsManager } from 'utilities';
import {
  BAD_VALENCE_WARNING_COLOR,
  BAD_VALENCE_LINE_OFFSET,
  CANVAS_BACKGROUND_COLOR,
  SELECTION_COLOR,
  SELECTION_HOVERED_COLOR,
} from 'application/render/renderers/constants';
import { getRGroupAtomLabel, isGenericAtom } from 'domain/helpers';
import { getAtomQueryLabelText } from 'application/render/restruct/atomQueryText';

// Extra clearance in canvas units that keeps labels away from the atom bbox.
const LABEL_CLEARANCE_OFFSET = 5;
const STEREO_CIP_GAP = 2;
const MAX_LABEL_LENGTH = 8;
const MONOCHROME_LABEL_COLOR = '#000';

export type AtomHoverContour =
  | {
      type: 'circle';
      center: Vec2;
      radius: number;
    }
  | {
      type: 'rect';
      x: number;
      y: number;
      width: number;
      height: number;
      radius: number;
    };

export class AtomRenderer extends BaseRenderer {
  private selectionElement?: D3SvgElementSelection<SVGRectElement, void>;

  private textElement?: D3SvgElementSelection<SVGTextElement, void>;
  private elementLabelElement?: D3SvgElementSelection<SVGTSpanElement, void>;
  private radicalElement?: D3SvgElementSelection<SVGGElement, void>;
  private cipLabelElement?: D3SvgElementSelection<SVGGElement, void>;
  private stereoLabelElement?: D3SvgElementSelection<SVGGElement, void>;
  private queryLabelElement?: D3SvgElementSelection<SVGGElement, void>;
  private badValenceElement?: D3SvgElementSelection<SVGLineElement, void>;

  private cipLabelElementBBox?: SVGRect;
  private cipTextElementBBox?: SVGRect;
  private stereoLabelElementBBox?: SVGRect;
  private stereoTextElementBBox?: SVGRect;
  private queryLabelElementBBox?: SVGRect;
  private cipLabelDistance = 0;

  constructor(public atom: Atom) {
    super(atom);
    atom.setRenderer(this);
  }

  get scaledPosition() {
    return Coordinates.modelToCanvas(this.atom.position);
  }

  /**
  TODO pass ketcherId for settings
  */
  private get settings(): Settings | undefined {
    return SettingsManager.getLiveSettings();
  }

  get center() {
    return this.scaledPosition;
  }

  private appendRootElement() {
    const editor = provideEditorInstance();
    const { hydrogenAmount } = this.atom.calculateValence();
    const atomId = this.atom.atomIdInMicroMode ?? this.atom.id;
    const { properties } = this.atom;
    const queryProperties = properties.queryProperties ?? {};

    const rootElement = this.canvas
      .insert('g', ':first-child')
      .data([this])
      .attr('pointer-events', 'all')
      .attr('data-testid', 'atom')
      .attr('data-atomalias', this.atom.label)
      .attr('data-atomid', this.atom.id)
      .attr('data-atom-id', atomId)
      .attr('data-atom-type', 'single')
      .attr('data-atomLabel', this.atom.label ?? '')
      .attr('data-atomCharge', this.atom.properties.charge ?? '')
      .attr('data-atomIsotopeAtomicMass', this.atom.properties.isotope ?? '')
      .attr('data-atomValence', this.atom.properties.explicitValence ?? '')
      .attr('data-atomRadical', this.atom.properties.radical ?? '')
      .attr('data-atomRingBondCount', properties.ringBondCount ?? '')
      .attr('data-atomHCount', hydrogenAmount ?? '')
      .attr('data-atomSubstitutionCount', properties.substitutionCount ?? '')
      .attr('data-atomUnsaturated', properties.unsaturatedAtom ?? '')
      .attr('data-atomAromaticity', queryProperties.aromaticity ?? '')
      .attr('data-atomImplicitHCount', properties.implicitHCount ?? '')
      .attr('data-atomRingMembership', queryProperties.ringMembership ?? '')
      .attr('data-atomRingSize', queryProperties.ringSize ?? '')
      .attr('data-atomConnectivity', queryProperties.connectivity ?? '')
      .attr('data-atomChirality', queryProperties.chirality ?? '')
      .attr('data-atomInversion', '')
      .attr('data-atomExactChange', '')
      .attr('data-atomCustomQuery', queryProperties.customQuery ?? '')
      .attr(
        'transform',
        `translate(${this.scaledPosition.x}, ${this.scaledPosition.y})`,
      ) as never as D3SvgElementSelection<SVGGElement, void>;

    rootElement
      ?.on('mouseover', (event) => {
        editorEvents.mouseOverDrawingEntity.dispatch(event);
        this.showHover();
      })
      .on('mouseleave', (event) => {
        editorEvents.mouseLeaveDrawingEntity.dispatch(event);
        this.hideHover();
      })
      .on('mouseup', (event) => {
        editor.events.mouseUpAtom.dispatch(event);
      });

    return rootElement;
  }

  private appendBody() {
    return this.rootElement
      ?.append('circle')
      .data([this])
      .attr('r', 0)
      .attr('cx', 0)
      .attr('cy', 0);
  }

  /**
  WARNING: this method always reports its return type as
  `D3SvgElementSelection<SVGRectElement, void> | undefined` even though the
  circle branch actually produces a `SVGCircleElement` selection.  The
  deliberate misreport is required because TypeScript cannot resolve D3's
  overloaded `attr()` signature on a `SVGCircleElement | SVGRectElement`
  union selection, which would force every call site to add its own cast.
  Callers must therefore restrict themselves to element-agnostic D3 methods
  (`attr`, `style`, `remove`) and must not rely on the element type itself.
  */
  private appendSelectionContour():
    | D3SvgElementSelection<SVGRectElement, void>
    | undefined {
    if (
      (this.labelLength < 2 || !this.isLabelVisible) &&
      !this.atom.hasCharge
    ) {
      // Calculate selection radius based on scale factor.
      // This formula matches the one used in options.ts for calculating atomSelectionPlateRadius
      // in micro mode: labelFontSize = Math.ceil(1.9 * (scaleFactorMicro / 6))
      const macroModeScale = this.editorSettings.macroModeScale;
      const selectionRadius = Math.ceil(1.9 * (macroModeScale / 6));

      return this.rootElement
        ?.insert('circle', ':first-child')
        .attr('r', selectionRadius)
        .attr('cx', 0)
        .attr('cy', 0) as unknown as D3SvgElementSelection<
        SVGRectElement,
        void
      >;
    } else {
      const labelBbox = this.textElement?.node()?.getBBox();
      const labelX = labelBbox?.x ?? 0;
      const labelWidth = labelBbox?.width ?? 8;
      const labelHeight = labelBbox?.height ?? 8;
      const HOVER_PADDING = 4;
      const HOVER_RECTANGLE_RADIUS = 10;

      return this.rootElement
        ?.insert('rect', ':first-child')
        .attr('x', labelX - HOVER_PADDING)
        .attr('y', -(labelHeight / 2 + HOVER_PADDING))
        .attr('width', labelWidth + HOVER_PADDING * 2)
        .attr('height', labelHeight + HOVER_PADDING * 2)
        .attr('rx', HOVER_RECTANGLE_RADIUS)
        .attr('ry', HOVER_RECTANGLE_RADIUS);
    }
  }

  public getHoverContour(): AtomHoverContour {
    if (
      (this.labelLength < 2 || !this.isLabelVisible) &&
      !this.atom.hasCharge
    ) {
      const macroModeScale = this.editorSettings.macroModeScale;

      return {
        type: 'circle',
        center: this.center,
        radius: Math.ceil(1.9 * (macroModeScale / 6)),
      };
    }

    const labelBbox = this.textElement?.node()?.getBBox();
    const labelX = labelBbox?.x ?? 0;
    const labelWidth = labelBbox?.width ?? 8;
    const labelHeight = labelBbox?.height ?? 8;
    const HOVER_PADDING = 4;
    const HOVER_RECTANGLE_RADIUS = 10;

    return {
      type: 'rect',
      x: this.center.x + labelX - HOVER_PADDING,
      y: this.center.y - (labelHeight / 2 + HOVER_PADDING),
      width: labelWidth + HOVER_PADDING * 2,
      height: labelHeight + HOVER_PADDING * 2,
      radius: HOVER_RECTANGLE_RADIUS,
    };
  }

  /**
  Updates the width and height of the SelectionContour
  */
  private updateSelectionContour() {
    if (!this.rootElement || !this.textElement) return;

    const labelBbox = this.textElement.node()?.getBBox();
    if (!labelBbox) return;

    const labelX = labelBbox.x || 0;
    const labelWidth = labelBbox.width || 8;
    const labelHeight = labelBbox.height || 8;
    const HOVER_PADDING = 4;

    const rect = this.rootElement.select('rect');
    if (rect?.node()) {
      rect
        .attr('x', labelX - HOVER_PADDING)
        .attr('y', -(labelHeight / 2 + HOVER_PADDING))
        .attr('width', labelWidth + HOVER_PADDING * 2)
        .attr('height', labelHeight + HOVER_PADDING * 2);
    }
  }

  protected appendHover() {
    return this.hoverElement
      ? this.hoverElement
      : this.appendSelectionContour()
          ?.attr('stroke', '#0097a8')
          .attr('stroke-width', '1.2')
          .attr('fill', 'none')
          .attr('opacity', '0')
          .attr('class', 'dynamic-element');
  }

  /**
  Override redrawHover to handle AtomRenderer's opacity-based hover visibility.
  AtomRenderer creates hover elements hidden (opacity 0) and toggles visibility
  via showHover/hideHover, unlike other renderers that add/remove elements.
  When the model layer turns on hover (e.g., Fragment selection tool), we need
  to explicitly show the hover element after it's created/returned by appendHover.
  */
  public redrawHover() {
    if (this.drawingEntity.hovered) {
      const hoverElement = this.appendHover();
      if (hoverElement) {
        this.hoverElement = hoverElement;
      }
      if (this.atom.selected) {
        this.selectionElement?.attr('fill', SELECTION_HOVERED_COLOR);
      }
      this.showHover();
    } else {
      this.hideHover();
      if (this.atom.selected) {
        this.selectionElement?.attr('fill', SELECTION_COLOR);
      }
    }
  }

  public showHover() {
    this.hoverElement?.attr('opacity', '1');
  }

  public hideHover() {
    this.hoverElement?.attr('opacity', '0');
  }

  private get shouldHydrogenBeOnLeft() {
    const viewModel = provideEditorInstance().viewModel;
    const atomHaldEdges = viewModel.atomsToHalfEdges.get(this.atom);

    if (!atomHaldEdges?.length) {
      if (this.atom.label === AtomLabel.D || this.atom.label === AtomLabel.T) {
        return false;
      } else {
        const element = Elements.get(this.atom.label);

        return !element || Boolean(element.leftH);
      }
    }

    if (atomHaldEdges?.length === 1) {
      const firstHalfEdge = atomHaldEdges[0];

      return firstHalfEdge.direction.x > 0;
    }

    return false;
  }

  public get labelText() {
    if (this.atom.properties.alias) {
      return this.atom.properties.alias;
    }
    if (this.atom.properties.atomList) {
      return this.atom.properties.atomList.label();
    }
    if (this.atom.properties.rglabel) {
      return getRGroupAtomLabel(this.atom.properties.rglabel);
    }
    return this.atom.label;
  }

  /**
  True when the atom's label is a generic / pseudo query atom (e.g. A, Q, M, X, *).
  */
  public get isGenericLabel(): boolean {
    return isGenericAtom(this.atom.label);
  }

  /**
  True when the label is drawn in italic: every alias, and every generic label.
  */
  public get isItalicLabel(): boolean {
    return Boolean(this.atom.properties.alias) || this.isGenericLabel;
  }

  // A bondless D/T isotope still needs its implicit hydrogen suffix (DH, TH); only a
  // bare "H" label must merge the implicit hydrogen into its own count instead of
  // repeating the letter (H2, not HH).
  private get isHydrogenLabel() {
    return this.atom.label === AtomLabel.H;
  }

  /**
  The label text shown on canvas — truncated to MAX_LABEL_LENGTH if necessary.
  */
  public get displayLabelText() {
    const text = this.labelText;
    return text.length > MAX_LABEL_LENGTH
      ? `${text.substring(0, MAX_LABEL_LENGTH)}...`
      : text;
  }

  /**
  When the label is truncated, this holds the full text for use as a tooltip.
  */
  public get labelTooltipText(): string | null {
    const text = this.labelText;
    if (text.length > MAX_LABEL_LENGTH) {
      return text;
    }

    const queryText = this.queryLabelText;
    return queryText.length > MAX_LABEL_LENGTH ? queryText : null;
  }

  public get queryLabelText() {
    return getAtomQueryLabelText(this.atom.properties);
  }

  private get isAtomTerminal() {
    const editor = provideEditorInstance();
    const viewModel = editor.viewModel;
    const atomNeighborsHalfEdges = viewModel.atomsToHalfEdges.get(this.atom);

    // Bonds to monomers are not half-edges, so count them separately
    const monomerBondsCount = this.atom.bonds.filter(
      (bond) => bond instanceof MonomerToAtomBond,
    ).length;

    return (atomNeighborsHalfEdges?.length ?? 0) + monomerBondsCount <= 1;
  }

  // Matches micro mode's `isLabelVisible` (reatom.ts): a plain carbon that
  // owns an R-group attachment point is never labeled, regardless of degree -
  // the attachment-point stub itself marks the site, so a "C" label would be
  // redundant and inconsistent with molecules mode. Read directly off the
  // atom's own back-reference (kept in sync by `DrawingEntitiesManager`,
  // the same way it maintains `Atom.bonds`) instead of asking the editor to
  // search the model for it.
  private get hasRGroupAttachmentPoint() {
    return Boolean(this.atom.rgroupAttachmentPoint);
  }

  public get isLabelVisible() {
    const editor = provideEditorInstance();
    const viewModel = editor.viewModel;
    const atomNeighborsHalfEdges = viewModel.atomsToHalfEdges.get(this.atom);
    const isCarbon = this.atom.label === AtomLabel.C;
    const settings = this.settings;
    const showHydrogenLabels =
      settings?.showHydrogenLabels ?? 'Terminal and Hetero';
    const showValenceWarnings = settings?.showValenceWarnings ?? true;
    const carbonExplicitly = settings?.carbonExplicitly ?? false;
    const isTerminalVisible =
      showHydrogenLabels !== 'off' && showHydrogenLabels !== 'Hetero';
    const isAtomTerminal = this.isAtomTerminal;
    const isAtomInMiddleOfChain = !isAtomTerminal;
    const hasCharge = this.atom.hasCharge;
    const hasRadical = this.atom.hasRadical;
    const hasAlias = this.atom.hasAlias;
    const hasExplicitValence = this.atom.hasExplicitValence;
    const hasExplicitIsotope = this.atom.hasExplicitIsotope;
    const hasBadValence = this.atom.hasBadValence && showValenceWarnings;

    if (isCarbon && this.hasRGroupAttachmentPoint) {
      return false;
    }

    if (
      isCarbon &&
      !isAtomTerminal &&
      !hasCharge &&
      !hasRadical &&
      !hasAlias &&
      !hasExplicitValence &&
      !hasExplicitIsotope &&
      !hasBadValence &&
      !carbonExplicitly &&
      showHydrogenLabels !== 'On'
    ) {
      // Show carbon label when bonds are collinear (180 degree angle),
      if (atomNeighborsHalfEdges?.length === 2) {
        const [hb1, hb2] = atomNeighborsHalfEdges;
        if (Math.abs(Vec2.cross(hb1.direction, hb2.direction)) < 0.2) {
          return true;
        }
      }
      return false;
    }

    if ((isAtomTerminal && isTerminalVisible) || isAtomInMiddleOfChain) {
      return true;
    }

    return false;
  }

  public get labelLength() {
    let { hydrogenAmount } = this.atom.calculateValence();

    if (this.displayLabelText.length > 1) {
      return this.displayLabelText.length;
    }

    if (!this.shouldDisplayHydrogen) {
      hydrogenAmount = 0;
    }

    if (hydrogenAmount === 0) {
      return 1;
    }

    return hydrogenAmount === 1 ? 2 : 3;
  }

  private get labelColor() {
    if (this.atom.properties.alias) {
      return 'black';
    }

    const atomColoring = this.settings?.atomColoring ?? true;

    return atomColoring
      ? ElementColor[this.atom.label]
      : MONOCHROME_LABEL_COLOR;
  }

  public get labelBBoxes() {
    // TODO calculate label bboxes after creation of text element
    //  and store them in atom renderer to optimize performance
    if (!this.textElement) {
      return [];
    }

    const labelBboxes: DOMRect[] = [];
    const radicalElementBbox = this.radicalElement?.node()?.getBBox();

    this.textElement
      .selectAll<SVGTSpanElement, this>('tspan')
      .each(function (_atomRenderer, tspanIndex, tspans) {
        labelBboxes.push(tspans[tspanIndex].getBBox());
      });

    if (radicalElementBbox) {
      labelBboxes.push(radicalElementBbox);
    }

    return labelBboxes;
  }

  public get labelBoundingBox() {
    return this.textElement?.node()?.getBBox();
  }

  public get shouldDisplayHydrogen() {
    const showHydrogenLabels =
      this.settings?.showHydrogenLabels ?? 'Terminal and Hetero';
    const isHetero =
      this.atom.label !== AtomLabel.C && this.atom.label !== AtomLabel.H;

    switch (showHydrogenLabels) {
      case 'On': {
        return true;
      }
      case 'off': {
        return false;
      }
      case 'Terminal': {
        return this.isAtomTerminal;
      }
      case 'Hetero': {
        return isHetero;
      }
      case 'Terminal and Hetero':
      default: {
        return isHetero || this.isAtomTerminal;
      }
    }
  }

  private appendLabel() {
    if (!this.isLabelVisible) {
      return;
    }

    let { hydrogenAmount } = this.atom.calculateValence();
    const shouldHydrogenBeOnLeft = this.shouldHydrogenBeOnLeft;

    if (!this.shouldDisplayHydrogen) {
      hydrogenAmount = 0;
    }

    const isHydrogenLabel = this.isHydrogenLabel;
    if (isHydrogenLabel && hydrogenAmount > 0) {
      // The label itself already shows one hydrogen, so fold the implicit amount into it.
      hydrogenAmount += 1;
    }

    const settings = this.settings;
    const fontFamily = utility.getFontFamily(settings?.font);
    const fontSize = settings?.fontsz ?? DEFAULT_SETTINGS.fontsz;
    const subFontSize = settings?.fontszsub ?? DEFAULT_SETTINGS.fontszsub;

    const textElement = this.rootElement
      ?.append('text')
      .attr('y', 5)
      .attr('fill', this.labelColor)
      .attr(
        'style',
        `user-select: none; font-family: ${fontFamily}; letter-spacing: 1.2px;${
          this.isItalicLabel ? ' font-style: italic;' : ''
        }`,
      )
      .attr('font-size', `${fontSize}px`)
      .attr('pointer-events', 'none');

    if (!shouldHydrogenBeOnLeft) {
      this.elementLabelElement = textElement
        ?.append('tspan')
        .attr('dy', this.atom.hasExplicitIsotope ? 4 : 0)
        .text(this.displayLabelText);
    }

    if (!isHydrogenLabel && hydrogenAmount > 0 && !this.atom.hasAlias) {
      textElement
        ?.append('tspan')
        .attr(
          'dy',
          shouldHydrogenBeOnLeft && this.atom.hasExplicitIsotope ? 4 : 0,
        )
        .text('H');

      if (hydrogenAmount > 1) {
        textElement
          ?.append('tspan')
          .text(hydrogenAmount)
          .attr('dy', 3)
          .attr('font-size', `${subFontSize}px`);
      }
    } else if (isHydrogenLabel && hydrogenAmount > 0) {
      textElement
        ?.append('tspan')
        .text(hydrogenAmount)
        .attr('dy', 3)
        .attr('font-size', `${subFontSize}px`);
    }

    if (shouldHydrogenBeOnLeft) {
      this.elementLabelElement = textElement
        ?.append('tspan')
        .text(this.displayLabelText)
        .attr('dy', hydrogenAmount > 1 ? -3 : 0);
    }

    let hydrogenLabelAnchor = 'middle';

    if (shouldHydrogenBeOnLeft) {
      hydrogenLabelAnchor = 'end';
    } else if (hydrogenAmount > 0) {
      hydrogenLabelAnchor = 'start';
    }

    let hydrogenLabelXOffset = 0;
    if (shouldHydrogenBeOnLeft) {
      hydrogenLabelXOffset = 5;
    } else if (hydrogenAmount > 0) {
      hydrogenLabelXOffset = -5;
    }

    textElement
      ?.attr('text-anchor', hydrogenLabelAnchor)
      .attr('x', hydrogenLabelXOffset);

    return textElement;
  }

  private removeLabel() {
    if (!this.textElement) return;

    this.textElement.remove();
    this.textElement = undefined;
    this.elementLabelElement = undefined;
  }

  public redrawLabel() {
    this.removeLabel();
    this.textElement = this.appendLabel();
    this.radicalElement?.remove();
    this.radicalElement = undefined;
    this.hoverElement?.remove();
    this.hoverElement = undefined;
    this.cipLabelElement?.remove();
    this.cipLabelElement = undefined;
    this.stereoLabelElement?.remove();
    this.stereoLabelElement = undefined;
    this.stereoLabelElementBBox = undefined;
    this.stereoTextElementBBox = undefined;
    this.queryLabelElement?.remove();
    this.queryLabelElement = undefined;
    this.queryLabelElementBBox = undefined;
    this.badValenceElement?.remove();
    this.badValenceElement = undefined;
    this.updateSelectionContour();
    // Hover contour is the only hit-testable element; recreate it after removal.
    this.hoverElement = this.appendHover();
    this.appendAtomProperties();
    this.appendBadValenceWarning();
    // Must come before appendCIPLabel: CIP positioning depends on the stereo bbox.
    this.appendStereoLabel();
    this.appendCIPLabel();
    this.appendQueryLabel();
  }

  public appendSelection() {
    if (!this.selectionElement) {
      this.selectionElement = this.appendSelectionContour()
        ?.attr('fill', SELECTION_COLOR)
        .attr('class', 'dynamic-element');
    }

    this.cipLabelElement?.select('rect')?.attr('fill', SELECTION_COLOR);
  }

  public removeSelection() {
    this.selectionElement?.remove();
    this.selectionElement = undefined;
    this.cipLabelElement?.select('rect')?.attr('fill', CANVAS_BACKGROUND_COLOR);
  }

  public drawSelection() {
    if (!this.rootElement) {
      return;
    }
    if (this.atom.selected) {
      this.appendSelection();
    } else {
      this.removeSelection();
    }
  }

  public moveSelection() {
    if (!this.rootElement) {
      return;
    }

    this.drawSelection();
    this.move();
  }

  private appendCharge() {
    if (!this.atom.hasCharge || !(this.settings?.showCharge ?? true)) {
      return;
    }

    const charge = this.atom.properties.charge as number;

    this.textElement
      ?.append('tspan')
      .text(
        (Math.abs(charge) > 1 ? Math.abs(charge) : '') +
          (charge > 0 ? '+' : '–'),
      )
      .attr('fill', this.labelColor)
      .attr('dy', -4)
      .attr(
        'font-size',
        `${this.settings?.fontszsub ?? DEFAULT_SETTINGS.fontszsub}px`,
      );
  }

  private appendRadical() {
    if (!this.atom.hasRadical) {
      return;
    }

    const radical = this.atom.properties.radical;

    this.radicalElement = this.rootElement?.append('g');

    switch (radical) {
      case AtomRadical.Single: {
        this.radicalElement
          ?.append('circle')
          .attr('cx', 3)
          .attr('cy', -10)
          .attr('r', 2)
          .attr('fill', this.labelColor);
        this.radicalElement
          ?.append('circle')
          .attr('cx', -3)
          .attr('cy', -10)
          .attr('r', 2)
          .attr('fill', this.labelColor);
        break;
      }
      case AtomRadical.Doublet: {
        this.radicalElement
          ?.append('circle')
          .attr('cx', 0)
          .attr('cy', -10)
          .attr('r', 2)
          .attr('fill', this.labelColor);
        break;
      }
      case AtomRadical.Triplet: {
        this.radicalElement
          ?.append('path')
          .attr('d', `M 0 -5 L 2 -10 L 4 -5 M -6 -5 L -4 -10 L -2 -5`)
          .attr('fill', 'none')
          .attr('stroke', this.labelColor)
          .attr('stroke-width', 1.4);
        break;
      }
    }
  }

  private appendExplicitValence() {
    if (
      !this.atom.hasExplicitValence ||
      !(this.settings?.showValence ?? true)
    ) {
      return;
    }

    const explicitValence = this.atom.properties.explicitValence as number;

    this.textElement
      ?.append('tspan')
      .text(`(${VALENCE_MAP[explicitValence]})`)
      .attr('fill', this.labelColor)
      .attr('letter-spacing', 0.2)
      .attr('dy', -4)
      .attr(
        'font-size',
        `${this.settings?.fontszsub ?? DEFAULT_SETTINGS.fontszsub}px`,
      );
  }

  private appendExplicitIsotope() {
    if (!this.atom.hasExplicitIsotope) {
      return;
    }

    const explicitIsotope = this.atom.properties.isotope as number;
    const elementLabelCenterBeforeIsotope = this.getElementLabelCenterX();

    this.textElement
      /*
       * TODO: Currently it's always appended in front of the atom (1H3C or 1CH3), however, in micro mode isotope is placed before the exact atom, not the hydrogen (H31C or 1CH3)
       * While the latter is displayed correctly, the former has to be fixed. Can go through all the tspans and use label tspan instead of :first-child here
       * However, now it leads to the atom properties being positioned incorrectly due to 'dy' attribute being relative to the previous tspan
       * Probably we could consider another approach for positioning the atom properties?
       */
      ?.insert('tspan', ':first-child')
      .text(explicitIsotope)
      .attr('fill', this.labelColor)
      .attr('letter-spacing', 0.2)
      .attr('dy', -4)
      .attr(
        'font-size',
        `${this.settings?.fontszsub ?? DEFAULT_SETTINGS.fontszsub}px`,
      );

    // As in Molecules mode, the element letter stays on the atom point and
    // the isotope goes to its left, so the label is moved back by as much as
    // the isotope pushed the letter.
    const elementLabelCenterAfterIsotope = this.getElementLabelCenterX();
    if (
      elementLabelCenterBeforeIsotope !== undefined &&
      elementLabelCenterAfterIsotope !== undefined
    ) {
      const labelX = Number(this.textElement?.attr('x')) || 0;

      this.textElement?.attr(
        'x',
        labelX -
          (elementLabelCenterAfterIsotope - elementLabelCenterBeforeIsotope),
      );
    }
  }

  private getElementLabelCenterX() {
    const elementLabelBBox = this.elementLabelElement?.node()?.getBBox();

    return elementLabelBBox
      ? elementLabelBBox.x + elementLabelBBox.width / 2
      : undefined;
  }

  private appendAtomProperties() {
    this.appendExplicitIsotope();
    this.appendCharge();
    this.appendRadical();
    this.appendExplicitValence();
  }

  private appendBadValenceWarning() {
    if (
      !this.atom.hasBadValence ||
      !this.isLabelVisible ||
      !(this.settings?.showValenceWarnings ?? true)
    ) {
      return;
    }

    const labelBbox = this.textElement?.node()?.getBBox();
    if (!labelBbox) {
      return;
    }

    const lineY = labelBbox.height / 2 + BAD_VALENCE_LINE_OFFSET;
    const lineStartX = labelBbox.x;
    const lineEndX = labelBbox.x + labelBbox.width;

    this.badValenceElement = this.rootElement
      ?.append('line')
      .attr('x1', lineStartX)
      .attr('y1', lineY)
      .attr('x2', lineEndX)
      .attr('y2', lineY)
      .attr('stroke', BAD_VALENCE_WARNING_COLOR)
      .attr('stroke-width', 1)
      .attr('pointer-events', 'none');
  }

  show() {
    this.rootElement = this.appendRootElement();
    this.bodyElement = this.appendBody();
    this.textElement = this.appendLabel();
    this.appendAtomProperties();
    this.appendBadValenceWarning();
    // Must come before appendCIPLabel: CIP positioning depends on the stereo bbox.
    this.appendStereoLabel();
    this.appendCIPLabel();
    this.appendQueryLabel();
    this.hoverElement = this.appendHover();
    this.drawSelection();
  }

  // Matches micro mode's CIP label sizing (reatom.ts): a fraction of the
  // atom-label font size (`fontsz`), not `fontszsub` - the CIP annotation is
  // its own smaller text, unrelated to the hydrogen-count/charge/valence/
  // isotope subscripts that `fontszsub` actually governs.
  private getCIPLabelFontSize(): number {
    const fontSize = this.settings?.fontsz ?? DEFAULT_SETTINGS.fontsz;

    return Math.floor(fontSize * 0.8);
  }

  private appendCIPLabel() {
    const cipValue = this.atom.properties.cip;

    if (!cipValue) {
      return;
    }

    this.cipLabelElement = this.canvas
      ?.append('g')
      ?.attr('id', `cip-atom-${this.atom.id}`);

    const cipTextElement = this.cipLabelElement
      ?.append('text')
      .text(`(${cipValue})`)
      .attr('font-family', utility.getFontFamily(this.settings?.font))
      .attr('font-size', `${this.getCIPLabelFontSize()}px`)
      .attr('pointer-events', 'none');

    this.cipTextElementBBox = cipTextElement?.node()?.getBBox();
    assert(this.cipTextElementBBox);

    const { x, y, width, height } = this.cipTextElementBBox;

    this.cipLabelElement
      ?.insert('rect', 'text')
      .attr('x', x - 1)
      .attr('y', y - 1)
      .attr('width', width + 2)
      .attr('height', height + 2)
      .attr('rx', 3)
      .attr('ry', 3)
      .attr('fill', CANVAS_BACKGROUND_COLOR);

    this.cipLabelElementBBox = this.cipLabelElement?.node()?.getBBox();

    this.positionCIPLabel();
  }

  private positionCIPLabel() {
    if (!this.cipTextElementBBox || !this.cipLabelElementBBox) {
      return;
    }

    const direction = this.bisectLargestSector();
    let projectedDistance = this.getProjectedLabelDistance(
      this.cipTextElementBBox.width,
      this.cipTextElementBBox.height,
      direction,
    );

    if (this.stereoTextElementBBox) {
      const stereoProjectedDistance = this.getProjectedLabelDistance(
        this.stereoTextElementBBox.width,
        this.stereoTextElementBBox.height,
        direction,
      );
      const stereoProjectionRadius = this.getLabelProjectionRadius(
        this.stereoTextElementBBox.width,
        this.stereoTextElementBBox.height,
        direction,
      );
      const cipProjectionRadius = this.getLabelProjectionRadius(
        this.cipTextElementBBox.width,
        this.cipTextElementBBox.height,
        direction,
      );

      projectedDistance = Math.max(
        projectedDistance,
        stereoProjectedDistance +
          stereoProjectionRadius +
          cipProjectionRadius +
          STEREO_CIP_GAP,
      );
    }

    this.cipLabelDistance = projectedDistance;

    const shiftVector = direction.scaled(projectedDistance);

    const cipPosition = this.scaledPosition.add(
      new Vec2(
        shiftVector.x -
          (this.cipLabelElementBBox.x + this.cipLabelElementBBox.width / 2),
        shiftVector.y -
          (this.cipLabelElementBBox.y + this.cipLabelElementBBox.height / 2),
      ),
    );

    this.cipLabelElement?.attr(
      'transform',
      `translate(${cipPosition.x}, ${cipPosition.y})`,
    );
  }

  private bisectLargestSector(): Vec2 {
    const { neighborAngle, largestAngle } =
      provideEditorInstance().viewModel.getLargestSectorFromAtomNeighbours(
        this.atom,
      );

    const bisectAngle = neighborAngle + largestAngle / 2;
    return new Vec2(Math.cos(bisectAngle), Math.sin(bisectAngle));
  }

  private getStereoLabelColor(): string {
    const stereoLabel = this.atom.properties.stereoLabel;
    if (!stereoLabel) {
      return MONOCHROME_LABEL_COLOR;
    }

    const settings = this.settings;
    if (
      settings?.colorStereogenicCenters === 'Off' ||
      settings?.colorStereogenicCenters === 'BondsOnly'
    ) {
      return MONOCHROME_LABEL_COLOR;
    }

    const stereoLabelType = stereoLabel.match(/\D+/g)?.[0];

    return (
      getStereoCenterColor(stereoLabelType, settings) ?? MONOCHROME_LABEL_COLOR
    );
  }

  private getStereoLabelOpacity(): number {
    return getStereoLabelOpacity(this.atom.properties.stereoLabel, {
      autoFadeOfStereoLabels: this.settings?.autoFadeOfStereoLabels,
      colorStereogenicCenters: this.settings?.colorStereogenicCenters,
    });
  }

  private shouldDisplayStereoLabel(): boolean {
    const stereoLabel = this.atom.properties.stereoLabel;
    if (!stereoLabel) {
      return false;
    }

    const settings = this.settings;
    const labelStyle = getStereoLabelStyleType(settings?.stereoLabelStyle);
    const shouldIgnoreChiralFlag = settings?.ignoreChiralFlag ?? false;
    const enhancedStereoFlag = this.getEnhancedStereoFlag();

    return shouldDisplayStereoLabel(
      stereoLabel,
      labelStyle,
      shouldIgnoreChiralFlag,
      enhancedStereoFlag,
    );
  }

  private getEnhancedStereoFlag(): StereoFlag | undefined {
    const struct = this.atom.monomer.monomerItem.struct;
    const structAtom = struct.atoms.get(this.atom.atomIdInMicroMode);

    return struct.frags.get(Number(structAtom?.fragment))?.enhancedStereoFlag;
  }

  private appendStereoLabel() {
    const stereoLabel = this.atom.properties.stereoLabel;

    if (!stereoLabel || !this.shouldDisplayStereoLabel()) {
      return;
    }

    this.stereoLabelElement = this.canvas
      ?.append('g')
      ?.attr('id', `stereo-atom-${this.atom.id}`);

    const stereoTextElement = this.stereoLabelElement
      ?.append('text')
      .text(stereoLabel)
      .attr('font-family', utility.getFontFamily(this.settings?.font))
      .attr(
        'font-size',
        `${this.settings?.fontszsub ?? DEFAULT_SETTINGS.fontszsub}px`,
      )
      .attr('fill', this.getStereoLabelColor())
      .attr('fill-opacity', this.getStereoLabelOpacity())
      .attr('pointer-events', 'none');

    this.stereoTextElementBBox = stereoTextElement?.node()?.getBBox();
    if (!this.stereoTextElementBBox) {
      return;
    }

    this.stereoLabelElementBBox = this.stereoLabelElement?.node()?.getBBox();

    this.positionStereoLabel();
  }

  private positionStereoLabel() {
    if (!this.stereoTextElementBBox || !this.stereoLabelElementBBox) {
      return;
    }

    const direction = this.bisectLargestSector();

    const projectedDistance = this.getProjectedLabelDistance(
      this.stereoTextElementBBox.width,
      this.stereoTextElementBBox.height,
      direction,
    );

    const shiftVector = direction.scaled(projectedDistance);

    const stereoPosition = this.scaledPosition.add(
      new Vec2(
        shiftVector.x -
          (this.stereoLabelElementBBox.x +
            this.stereoLabelElementBBox.width / 2),
        shiftVector.y -
          (this.stereoLabelElementBBox.y +
            this.stereoLabelElementBBox.height / 2),
      ),
    );

    this.stereoLabelElement?.attr(
      'transform',
      `translate(${stereoPosition.x}, ${stereoPosition.y})`,
    );
  }

  private appendQueryLabel() {
    const queryText = this.queryLabelText;

    if (!queryText) {
      return;
    }

    this.queryLabelElement = this.canvas
      ?.append('g')
      ?.attr('id', `query-atom-${this.atom.id}`);

    this.queryLabelElement
      ?.append('text')
      .text(
        queryText.length > MAX_LABEL_LENGTH
          ? `${queryText.substring(0, MAX_LABEL_LENGTH)}...`
          : queryText,
      )
      .attr('data-testid', 'atom-query-label')
      .attr('font-family', 'Arial')
      .attr('font-size', '13px')
      .attr('fill', ElementColor[this.atom.label] ?? '#000')
      .attr('pointer-events', 'none');

    this.queryLabelElementBBox = this.queryLabelElement?.node()?.getBBox();

    this.positionQueryLabel();
  }

  private positionQueryLabel() {
    if (!this.queryLabelElementBBox) {
      return;
    }

    const { x, y, width, height } = this.queryLabelElementBBox;
    const direction = this.bisectLargestSector();
    let projectedDistance = this.getProjectedLabelDistance(
      width,
      height,
      direction,
    );
    // stereo and CIP labels are placed in the same direction, the query label goes after them
    let previousLabelBBox = this.stereoTextElementBBox;
    let previousLabelDistance = 0;

    if (this.cipLabelElement && this.cipTextElementBBox) {
      previousLabelBBox = this.cipTextElementBBox;
      previousLabelDistance = this.cipLabelDistance;
    } else if (previousLabelBBox) {
      previousLabelDistance = this.getProjectedLabelDistance(
        previousLabelBBox.width,
        previousLabelBBox.height,
        direction,
      );
    }

    if (previousLabelBBox) {
      projectedDistance = Math.max(
        projectedDistance,
        previousLabelDistance +
          this.getLabelProjectionRadius(
            previousLabelBBox.width,
            previousLabelBBox.height,
            direction,
          ) +
          this.getLabelProjectionRadius(width, height, direction) +
          STEREO_CIP_GAP,
      );
    }

    const shiftVector = direction.scaled(projectedDistance);
    const queryPosition = this.scaledPosition.add(
      new Vec2(
        shiftVector.x - (x + width / 2),
        shiftVector.y - (y + height / 2),
      ),
    );

    this.queryLabelElement?.attr(
      'transform',
      `translate(${queryPosition.x}, ${queryPosition.y})`,
    );
  }

  private getProjectedLabelDistance(
    width: number,
    height: number,
    direction: Vec2,
  ): number {
    const baseDistance = 3;

    // Forward shift: clearance past the atom label in the placement direction.
    // Mirrors visel.exts iteration in molecules mode (reatom.ts lines 1085-1087).
    let forwardShift = 0;
    this.labelBBoxes.forEach((labelSymbolBBox) => {
      const absoluteBox = new Box2Abs(
        labelSymbolBBox.x,
        labelSymbolBBox.y,
        labelSymbolBBox.x + labelSymbolBBox.width,
        labelSymbolBBox.y + labelSymbolBBox.height,
      ).translate(this.scaledPosition);
      forwardShift = Math.max(
        forwardShift,
        utility.shiftRayBox(this.scaledPosition, direction, absoluteBox),
      );
    });

    const stereoLabelBox = {
      x: this.scaledPosition.x - width / 2,
      y: this.scaledPosition.y - height / 2,
      width,
      height,
    };

    const backwardShift = utility.shiftRayBox(
      this.scaledPosition,
      direction.negated(),
      Box2Abs.fromRelBox(stereoLabelBox),
    );

    return LABEL_CLEARANCE_OFFSET + baseDistance + forwardShift + backwardShift;
  }

  private getLabelProjectionRadius(
    width: number,
    height: number,
    direction: Vec2,
  ): number {
    return (
      Math.abs(direction.x) * (width / 2) + Math.abs(direction.y) * (height / 2)
    );
  }

  public move() {
    this.rootElement?.attr(
      'transform',
      `translate(${this.scaledPosition.x}, ${this.scaledPosition.y})`,
    );

    this.positionCIPLabel();
    this.positionStereoLabel();
    this.positionQueryLabel();
  }

  public remove() {
    this.removeSelection();
    this.cipLabelElement?.remove();
    this.stereoLabelElement?.remove();
    this.queryLabelElement?.remove();
    // Clear stale ref so show() recreates the hover contour in the new root (#10856).
    this.hoverElement = undefined;
    super.remove();
  }

  public setVisibility(isVisible: boolean): void {
    super.setVisibility(isVisible);

    const display = isVisible ? '' : 'none';
    this.rootElement?.style('display', display);
    this.selectionElement?.style('display', display);
    this.cipLabelElement?.style('display', display);
    this.stereoLabelElement?.style('display', display);
    this.queryLabelElement?.style('display', display);
  }

  protected appendHoverAreaElement(): void {
    // intentional no-op: this renderer type does not require a hover area element
  }

  protected removeHover(): void {
    this.hoverElement?.remove();
    this.hoverElement = undefined;
  }
}
function getStereoLabelStyleType(
  stereoLabelStyle: Settings['stereoLabelStyle'] | undefined,
): StereoLabelStyleType | undefined {
  switch (stereoLabelStyle) {
    case 'IUPAC': {
      return StereoLabelStyleType.IUPAC;
    }
    case 'classic': {
      return StereoLabelStyleType.Classic;
    }
    case 'On-Atoms': {
      return StereoLabelStyleType.On;
    }
    case 'off': {
      return StereoLabelStyleType.Off;
    }
    default: {
      return undefined;
    }
  }
}

function shouldDisplayStereoLabel(
  stereoLabel: string,
  labelStyle: StereoLabelStyleType | undefined,
  shouldIgnoreChiralFlag: boolean,
  flag: StereoFlag | undefined,
): boolean {
  const stereoLabelType = stereoLabel.match(/\D+/g)?.[0];

  if (shouldIgnoreChiralFlag && stereoLabelType === StereoLabel.Abs) {
    return false;
  }
  if (shouldIgnoreChiralFlag && stereoLabelType !== StereoLabel.Abs) {
    return true;
  }

  switch (labelStyle) {
    case StereoLabelStyleType.Off: {
      return false;
    }
    case StereoLabelStyleType.On: {
      return true;
    }
    case StereoLabelStyleType.Classic: {
      return flag === StereoFlag.Mixed || stereoLabelType === StereoLabel.Or;
    }
    case StereoLabelStyleType.IUPAC: {
      return flag === StereoFlag.Mixed && stereoLabelType !== StereoLabel.Abs;
    }
    default: {
      return true;
    }
  }
}
