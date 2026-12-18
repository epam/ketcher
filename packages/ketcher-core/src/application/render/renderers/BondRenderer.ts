import { provideEditorInstance } from 'application/editor/editorSingleton';
import { BaseRenderer } from 'application/render/renderers/BaseRenderer';
import type { Atom } from 'domain/entities/CoreAtom';
import { Coordinates } from 'application/editor/shared/coordinates';
import { type Bond, BondStereo, BondType } from 'domain/entities/CoreBond';
import { Bond as StructBond } from 'domain/entities/bond';
import { StereoLabel } from 'domain/entities/atom';
import { SGroup } from 'domain/entities/sgroup';
import { Scale } from 'domain/helpers';
import { Box2Abs } from 'domain/entities/box2Abs';
import { Vec2 } from 'domain/entities/vec2';
import type { HalfEdge } from 'application/render/view-model/HalfEdge';
import type { ViewModel } from 'application/render/view-model/ViewModel';
import { KetcherLogger } from 'utilities';
import type { D3SvgElementSelection } from 'application/render/types';
import {
  BondSpace,
  StereoBondWidth,
  type SVGPathAttributes,
  type BondVectors,
  type BondGeometry,
} from 'application/render/renderers/BondPathRenderer/constants';
import { getLiveSettings } from 'application/liveSettings';
import {
  CSS_LENGTH_UNIT_TO_MEASUREMENT_UNIT,
  getOptionsWithConvertedUnits,
} from 'application/render/options';
import {
  DoubleBondPathRenderer,
  DoubleCisTransBondPathRenderer,
  SingleBondPathRenderer,
  SingleDoubleBondPathRenderer,
  SingleDownBondPathRenderer,
  SingleUpBondPathRenderer,
  SingleUpDownBondPathRenderer,
  TripleBondPathRenderer,
} from 'application/render/renderers/BondPathRenderer';
import utility from 'application/render/util';
import { editorEvents } from 'application/editor/editorEvents';
import {
  CANVAS_BACKGROUND_COLOR,
  SELECTION_COLOR,
  SELECTION_HOVERED_COLOR,
} from 'application/render/renderers/constants';

const DEFAULT_BOND_COLOR = '#000';
const BOND_WIDTH = 2;
// Use same scale factor as Molecules mode (microModeScale = 40)
const SCALE_FACTOR = 40;
// lineWidth = scaleFactorMicro / 20 = 40 / 20 = 2
const LINE_WIDTH = SCALE_FACTOR / 20;
// bondSpace = scaleFactorMicro / 7 ≈ 5.7
const BOND_SPACE = SCALE_FACTOR / 7;
// labelFontSize = Math.ceil(1.9 * (scaleFactorMicro / 6)) ≈ 13 (matches visible label size in Molecules mode)
const FONT_SIZE_LABEL = Math.ceil(1.9 * (SCALE_FACTOR / 6));
// Topology mark offset multipliers (controls position above bond)
const TOPOLOGY_OFFSET_X_MULTIPLIER = 2;
const TOPOLOGY_OFFSET_Y_MULTIPLIER = 1;

export class BondRenderer extends BaseRenderer {
  private selectionElement:
    | D3SvgElementSelection<SVGPathElement, void>
    | undefined;

  constructor(public bond: Bond) {
    super(bond);
    bond.setRenderer(this);
  }

  private get settings() {
    return getLiveSettings();
  }

  /**
  Resolves bond geometry settings once per render, threaded into the
  path-renderer helpers instead of each reading `SettingsService` itself.
  `bondSpacing` is stored as a percentage of `bondLength` (and the other
  fields carry their own CSS length unit), so this runs the settings
  through the same unit-conversion molecules mode uses (`options.ts`)
  instead of treating the raw values as pixels.
  */
  private get bondGeometry(): BondGeometry {
    const settings = this.settings;

    if (!settings) {
      return {};
    }

    const converted = getOptionsWithConvertedUnits({
      bondSpacing: settings.bondSpacing,
      bondLength: settings.bondLength,
      bondLengthUnit:
        CSS_LENGTH_UNIT_TO_MEASUREMENT_UNIT[settings.bondLengthUnit],
      bondThickness: settings.bondThickness,
      bondThicknessUnit:
        CSS_LENGTH_UNIT_TO_MEASUREMENT_UNIT[settings.bondThicknessUnit],
      stereoBondWidth: settings.stereoBondWidth,
      stereoBondWidthUnit:
        CSS_LENGTH_UNIT_TO_MEASUREMENT_UNIT[settings.stereoBondWidthUnit],
      hashSpacing: settings.hashSpacing,
      hashSpacingUnit:
        CSS_LENGTH_UNIT_TO_MEASUREMENT_UNIT[settings.hashSpacingUnit],
    });

    return {
      bondWidth: converted.bondThicknessInPx,
      stereoBondWidth: converted.stereoBondWidthInPx,
      bondSpace: converted.bondSpacingInPx,
      hashSpacing: converted.hashSpacingInPx,
    };
  }

  public get labelTooltipText(): string | null {
    const struct = this.bond.firstAtom.monomer.monomerItem.struct;
    if (!struct) {
      return null;
    }

    let tooltipText: string | null = null;
    struct.sgroups.forEach((sgroup) => {
      if (
        tooltipText ||
        sgroup.type !== SGroup.TYPES.DAT ||
        !SGroup.getBonds(struct, sgroup).includes(this.bond.bondIdInMicroMode)
      ) {
        return;
      }

      tooltipText = `${sgroup.data.fieldName}=${sgroup.data.fieldValue}`;
    });

    return tooltipText;
  }

  private get scaledPosition() {
    const startPositionInPixels = Scale.modelToCanvas(
      this.bond.startPosition,
      this.editorSettings,
    );

    const endPositionInPixels = Scale.modelToCanvas(
      this.bond.endPosition,
      this.editorSettings,
    );

    return {
      startPosition: startPositionInPixels,
      endPosition: endPositionInPixels,
    };
  }

  private get scaledCenter() {
    return Scale.modelToCanvas(this.bond.center, this.editorSettings);
  }

  private getDoubleBondShiftForChain(
    firstHalfEdge?: HalfEdge,
    secondHalfEdge?: HalfEdge,
  ): number {
    if (!firstHalfEdge || !secondHalfEdge) return 0;
    const nLeft =
      (firstHalfEdge.sinToLeftNeighborHalfEdge > 0.3 ? 1 : 0) +
      (secondHalfEdge.sinToRightNeighborHalfEdge > 0.3 ? 1 : 0);
    const nRight =
      (secondHalfEdge.sinToLeftNeighborHalfEdge > 0.3 ? 1 : 0) +
      (firstHalfEdge.sinToRightNeighborHalfEdge > 0.3 ? 1 : 0);
    if (nLeft > nRight) return -1;
    if (nLeft < nRight) return 1;
    if (
      (firstHalfEdge.sinToLeftNeighborHalfEdge > 0.3 ? 1 : 0) +
        (firstHalfEdge.sinToRightNeighborHalfEdge > 0.3 ? 1 : 0) ===
      1
    )
      return 1;
    return 0;
  }

  private getDoubleBondShiftForLoop(
    loop1HalfEdgesAmount: number,
    loop2HalfEdgesAmount: number,
    loop1DoubleBondsAmount: number,
    loop2DoubleBondsAmount: number,
  ): number {
    const BENZENE_RING_BONDS_AMOUNT = 6;

    if (
      loop1HalfEdgesAmount === BENZENE_RING_BONDS_AMOUNT &&
      loop2HalfEdgesAmount !== BENZENE_RING_BONDS_AMOUNT &&
      (loop2DoubleBondsAmount === 1 || loop1DoubleBondsAmount > 1)
    )
      return -1;
    if (
      loop2HalfEdgesAmount === BENZENE_RING_BONDS_AMOUNT &&
      loop1HalfEdgesAmount !== BENZENE_RING_BONDS_AMOUNT &&
      (loop1DoubleBondsAmount === 1 || loop2DoubleBondsAmount > 1)
    )
      return 1;
    if (
      loop2HalfEdgesAmount * loop1DoubleBondsAmount >
      loop1HalfEdgesAmount * loop2DoubleBondsAmount
    )
      return -1;
    if (
      loop2HalfEdgesAmount * loop1DoubleBondsAmount <
      loop1HalfEdgesAmount * loop2DoubleBondsAmount
    )
      return 1;
    if (loop2HalfEdgesAmount > loop1HalfEdgesAmount) return -1;
    return 1;
  }

  private getDoubleBondShift(
    viewModel: ViewModel,
    firstHalfEdge?: HalfEdge,
    secondHalfEdge?: HalfEdge,
  ) {
    if (!firstHalfEdge || !secondHalfEdge) {
      return this.getDoubleBondShiftForChain(firstHalfEdge, secondHalfEdge);
    }

    const loop1Id = firstHalfEdge.loopId || -1;
    const loop2Id = secondHalfEdge.loopId || -1;
    const loop1 = viewModel.loops.get(loop1Id);
    const loop2 = viewModel.loops.get(loop2Id);

    if (loop1 && loop2) {
      return this.getDoubleBondShiftForLoop(
        loop1.halfEdges.length,
        loop2.halfEdges.length,
        loop1.doubleBondsAmount,
        loop2.doubleBondsAmount,
      );
    } else if (loop1) {
      return -1;
    } else if (loop2) {
      return 1;
    } else {
      return this.getDoubleBondShiftForChain(firstHalfEdge, secondHalfEdge);
    }
  }

  private shiftPositionIfAtomLabelVisible(
    position: Vec2,
    atom: Atom,
    halfEdge: HalfEdge,
  ) {
    if (!atom.renderer?.isLabelVisible) {
      return position;
    }

    const atomLabelBBoxes = atom.renderer?.labelBBoxes;
    const atomPositionInPixels = atom.renderer.scaledPosition;
    let shiftValue = 0;

    atomLabelBBoxes?.forEach((labelSymbolBBox) => {
      const relativeLabelSymbolBox2Abs = new Box2Abs(
        labelSymbolBBox.x,
        labelSymbolBBox.y,
        labelSymbolBBox.x + labelSymbolBBox.width,
        labelSymbolBBox.y + labelSymbolBBox.height,
      );
      const absoluteLabelSymbolBox2Abs =
        relativeLabelSymbolBox2Abs.translate(atomPositionInPixels);

      shiftValue = Math.max(
        shiftValue,
        utility.shiftRayBox(
          atomPositionInPixels,
          halfEdge.direction,
          absoluteLabelSymbolBox2Abs,
        ),
      );
    });

    return position.addScaled(halfEdge.direction, BOND_WIDTH + shiftValue);
  }

  private get cipElementId() {
    return `cip-bond-${this.bond.id}`;
  }

  private getBondFromMoleculeStruct() {
    return this.bond.firstAtom.monomer.monomerItem.struct?.bonds.get(
      this.bond.bondIdInMicroMode,
    );
  }

  public appendSelection() {
    const pathShape = this.getSelectionContour();

    if (!pathShape) {
      return;
    }

    if (this.selectionElement) {
      this.selectionElement.attr('d', pathShape);
    } else {
      this.selectionElement = this.canvas
        ?.insert('path', ':first-child')
        .attr('d', pathShape)
        .attr('fill', SELECTION_COLOR)
        .attr('class', 'dynamic-element');
    }

    this.rootElement
      ?.select(`#${this.cipElementId} rect`)
      ?.attr('fill', SELECTION_COLOR);
  }

  public removeSelection() {
    this.selectionElement?.remove();
    this.selectionElement = undefined;

    this.rootElement
      ?.select(`#${this.cipElementId} rect`)
      ?.attr('fill', CANVAS_BACKGROUND_COLOR);
  }

  public appendHover() {
    if (this.hoverElement) {
      return this.hoverElement;
    }

    const pathShape = this.getSelectionContour();

    if (!pathShape) {
      return;
    }

    this.hoverElement = this.canvas
      ?.insert('path', ':first-child')
      .attr('d', pathShape)
      .attr('fill', 'none')
      .attr('stroke', '#0097A8')
      .attr('stroke-width', 1.2)
      .attr('class', 'dynamic-element');

    return this.hoverElement;
  }

  public removeHover() {
    this.hoverElement?.remove();
    this.hoverElement = undefined;
  }

  public redrawHover() {
    if (this.drawingEntity.hovered) {
      const hoverElement = this.appendHover();
      if (hoverElement) {
        this.hoverElement = hoverElement;
      }
      if (this.bond.selected) {
        this.selectionElement?.attr('fill', SELECTION_HOVERED_COLOR);
      }
    } else {
      this.removeHover();
      this.hoverElement = undefined;
      if (this.bond.selected) {
        this.selectionElement?.attr('fill', SELECTION_COLOR);
      }
    }
  }

  public drawSelection() {
    if (!this.rootElement) {
      return;
    }
    if (this.bond.selected) {
      this.appendSelection();
    } else {
      this.removeSelection();
    }
  }

  private appendRootElement() {
    const rootElement = this.canvas
      .append('g')
      .data([this])
      .attr('class', 'atomic-bond')
      .attr('data-testid', 'bond')
      .attr('data-bondtype', this.bond.type)
      .attr('data-bondstereo', this.bond.stereo)
      .attr('data-bondid', this.bond.id)
      .attr('data-fromatomid', this.bond.firstAtom.id)
      .attr('data-toatomid', this.bond.secondAtom.id);

    // Add topology and reacting center attributes from molecule struct if available
    const bondFromStruct = this.getBondFromMoleculeStruct();
    if (bondFromStruct) {
      rootElement.attr('data-topology', bondFromStruct.topology);
      rootElement.attr(
        'data-reacting-center',
        bondFromStruct.reactingCenterStatus,
      );
    }

    rootElement.attr(
      'transform',
      `translate(${this.scaledPosition.startPosition.x}, ${this.scaledPosition.startPosition.y})`,
    );

    return rootElement as never as D3SvgElementSelection<SVGGElement, void>;
  }

  getSelectionPoints() {
    // please refer to: ketcher-core/docs/data/hover_selection_1.png
    const editor = provideEditorInstance();
    const viewModel = editor.viewModel;
    const halfEdges = viewModel.bondsToHalfEdges.get(this.bond);
    const firstHalfEdge = halfEdges?.[0];
    const secondHalfEdge = halfEdges?.[1];
    const bond: Bond = this.bond;
    const geometry = this.bondGeometry;
    const bondSpacingInPx = geometry.bondSpace ?? BondSpace;
    const stereoBondWidth = geometry.stereoBondWidth ?? StereoBondWidth;
    const regularSelectionThikness = bondSpacingInPx + BOND_WIDTH;

    if (!firstHalfEdge || !secondHalfEdge) {
      KetcherLogger.warn(
        'Failed to draw selection for bond. There is no no half edges.',
      );

      return [];
    }

    // get half-bond positions, this is where the actual bond
    // image on the screen is drawn, it may be different e.g. if the
    // bond is connected to an atom with a label as opposed
    // to when it is connected to a Carbon atom w/o a label
    // please refer to: ketcher-core/docs/data/hover_selection_2.png
    let halfEdgeStart = Coordinates.modelToCanvas(firstHalfEdge.position);
    let halfEdgeEnd = Coordinates.modelToCanvas(secondHalfEdge.position);

    halfEdgeStart = this.shiftPositionIfAtomLabelVisible(
      halfEdgeStart,
      this.bond.firstAtom,
      firstHalfEdge,
    );

    halfEdgeEnd = this.shiftPositionIfAtomLabelVisible(
      halfEdgeEnd,
      this.bond.secondAtom,
      secondHalfEdge,
    );

    const isStereoBond = bond.stereo !== 0 && bond.stereo !== 3;

    const addPadding = isStereoBond ? 0 : -2;

    // find the points on the line where we will be drawing the curves
    const contourStart = Vec2.getLinePoint(
      halfEdgeEnd,
      halfEdgeStart,
      addPadding,
    );
    const contourEnd = Vec2.getLinePoint(
      halfEdgeStart,
      halfEdgeEnd,
      addPadding,
    );

    const stereoBondStartHeightCoef = 0.5;
    const bondPadding = 0.5;
    const addStart = isStereoBond
      ? stereoBondWidth * stereoBondStartHeightCoef
      : regularSelectionThikness + bondPadding;
    const stereoBondEndHeightCoef = 1;
    const addEnd = isStereoBond
      ? stereoBondWidth +
        (regularSelectionThikness * stereoBondEndHeightCoef) / stereoBondWidth
      : regularSelectionThikness + bondPadding;

    const contourPaddedStart = Vec2.getLinePoint(
      contourStart,
      contourEnd,
      addEnd,
    );
    const contourPaddedEnd = Vec2.getLinePoint(
      contourEnd,
      contourStart,
      addStart,
    );

    // we need four points for each bezier curve
    // and two for each line that together form the selection contour
    // the padded values are for the curve points and the rest of
    // the values are for drawing the lines
    // please refer to: ketcher-core/docs/data/hover_selection_3.png
    const startPoint = contourStart.add(new Vec2(addEnd, 0));
    const endPoint = contourEnd.add(new Vec2(addStart, 0));
    const padStartPoint = contourPaddedStart.add(new Vec2(addEnd, 0));
    const padEndPoint = contourPaddedEnd.add(new Vec2(addStart, 0));

    const angle =
      (Math.atan2(firstHalfEdge.direction.y, firstHalfEdge.direction.x) * 180) /
      Math.PI;

    // rotate the points +/-90 degrees to find the
    // perpendicular points that will be used for actual drawing
    // of selection contour on canvas
    const startTop = startPoint.rotateAroundOrigin(
      angle + 90,
      new Vec2(contourStart.x, contourStart.y),
    );
    const startBottom = startPoint.rotateAroundOrigin(
      angle - 90,
      new Vec2(contourStart.x, contourStart.y),
    );
    const startPadTop = padStartPoint.rotateAroundOrigin(
      angle + 90,
      contourPaddedStart,
    );
    const startPadBottom = padStartPoint.rotateAroundOrigin(
      angle - 90,
      contourPaddedStart,
    );
    const endTop = endPoint.rotateAroundOrigin(angle + 90, contourEnd);
    const endBottom = endPoint.rotateAroundOrigin(angle - 90, contourEnd);
    const endPadTop = padEndPoint.rotateAroundOrigin(
      angle + 90,
      contourPaddedEnd,
    );
    const endPadBottom = padEndPoint.rotateAroundOrigin(
      angle - 90,
      contourPaddedEnd,
    );

    return [
      startPadTop,
      startTop,
      endTop,
      endPadTop,
      endPadBottom,
      endBottom,
      startPadBottom,
      startBottom,
    ];
  }

  public getHoverContourPath(): string | undefined {
    return this.getSelectionContour();
  }

  private getSelectionContour(): string | undefined {
    const selectionPoints = this.getSelectionPoints();

    if (selectionPoints.length !== 8) {
      return undefined;
    }

    const [
      startPadTop,
      startTop,
      endTop,
      endPadTop,
      endPadBottom,
      endBottom,
      startPadBottom,
      startBottom,
    ] = selectionPoints;

    return `
      M ${startTop.x} ${startTop.y}
      L ${endTop.x} ${endTop.y}
      C ${endPadTop.x} ${endPadTop.y}, ${endPadBottom.x} ${endPadBottom.y}, ${endBottom.x} ${endBottom.y}
      L ${startBottom.x} ${startBottom.y}
      C ${startPadBottom.x} ${startPadBottom.y}, ${startPadTop.x} ${startPadTop.y}, ${startTop.x} ${startTop.y}
    `;
  }

  public moveSelection() {
    if (!this.rootElement) {
      return;
    }

    this.drawSelection();
    this.move();
  }

  /**
  Mirrors micro mode's `getStereoBondColor` (rebond.ts): a stereo (wedge/hash)
  bond takes the color of whichever end atom carries a stereo label, per
  `colorStereogenicCenters`. Label coloring excludes `BondsOnly`; bond
  coloring excludes `LabelsOnly` (the opposite exclusion), matching
  `AtomRenderer.getStereoLabelColor`.
  */
  private getStereoBondColor(): string {
    if (this.bond.stereo === BondStereo.None) {
      return DEFAULT_BOND_COLOR;
    }

    const settings = this.settings;
    if (
      settings?.colorStereogenicCenters === 'Off' ||
      settings?.colorStereogenicCenters === 'LabelsOnly'
    ) {
      return DEFAULT_BOND_COLOR;
    }

    const beginStereoLabel = this.bond.firstAtom.properties.stereoLabel;
    const endStereoLabel = this.bond.secondAtom.properties.stereoLabel;

    let stereoLabel: string | null | undefined;
    if (beginStereoLabel && !endStereoLabel) {
      stereoLabel = beginStereoLabel;
    } else if (!beginStereoLabel && endStereoLabel) {
      stereoLabel = endStereoLabel;
    }

    if (!stereoLabel) {
      return DEFAULT_BOND_COLOR;
    }

    const stereoLabelType = stereoLabel.match(/\D+/g)?.[0];

    switch (stereoLabelType) {
      case StereoLabel.And: {
        return settings?.colorOfAndCenters ?? '#0000cd';
      }
      case StereoLabel.Or: {
        return settings?.colorOfOrCenters ?? '#228b22';
      }
      case StereoLabel.Abs: {
        return settings?.colorOfAbsoluteCenters ?? '#ff0000';
      }
      default: {
        return DEFAULT_BOND_COLOR;
      }
    }
  }

  private createBondHoverablePath(paths: SVGPathAttributes[]): void {
    if (!this.rootElement) {
      return;
    }

    const stereoBondColor = this.getStereoBondColor();

    paths.forEach(({ d, attrs }) => {
      const path = this.rootElement
        ?.append('path')
        .attr('d', d)
        .attr('stroke', stereoBondColor)
        .attr('fill', stereoBondColor)
        .attr('stroke-linecap', 'round')
        .attr('stroke-linejoin', 'round');

      Object.entries(attrs).forEach(([key, value]) => {
        path?.attr(key, value);
      });
    });

    const combinedPath = paths.reduce((acc, { d }) => {
      return acc + d;
    }, '');

    const combinedPathWidth = paths.reduce((acc, { attrs }) => {
      const strokeWidth = Number(attrs['stroke-width'] ?? BOND_WIDTH);
      return acc + strokeWidth;
    }, 0);

    const hoverPath = this.rootElement
      .append('path')
      .attr('d', combinedPath)
      .attr('fill', 'none')
      .attr('stroke', 'transparent')
      // BOND_WIDTH_HOVER was replaced with 4 because otherwise - hover area for bond is too big
      // and it is bad if triple bond is close to another bond (double in my case - see
      // ketcher/ketcher-autotests/KET/Micro-Macro-Switcher/Deleting a bonds in macromolecules mode test.ket)
      .attr('stroke-width', `${combinedPathWidth * 4}`);

    hoverPath
      .on('mouseenter', (event) => {
        editorEvents.mouseOverDrawingEntity.dispatch(event);
        this.appendHover();
      })
      .on('mouseleave', (event) => {
        editorEvents.mouseLeaveDrawingEntity.dispatch(event);
        this.removeHover();
      });
  }

  private get halfEdges() {
    const editor = provideEditorInstance();
    const viewModel = editor.viewModel;
    return viewModel.bondsToHalfEdges.get(this.bond);
  }

  private get bondVectors(): BondVectors | undefined {
    const halfEdges = this.halfEdges;
    const firstHalfEdge = halfEdges?.[0];
    const secondHalfEdge = halfEdges?.[1];

    if (!firstHalfEdge || !secondHalfEdge) {
      return undefined;
    }

    let startPosition = new Vec2(0, 0);
    let endPosition = Coordinates.modelToCanvas(secondHalfEdge.position).sub(
      this.scaledPosition.startPosition,
    );

    startPosition = this.shiftPositionIfAtomLabelVisible(
      startPosition,
      this.bond.firstAtom,
      firstHalfEdge,
    );

    endPosition = this.shiftPositionIfAtomLabelVisible(
      endPosition,
      this.bond.secondAtom,
      secondHalfEdge,
    );

    return {
      startPosition,
      endPosition,
      firstHalfEdge,
      secondHalfEdge,
    };
  }

  show() {
    const editor = provideEditorInstance();
    const viewModel = editor.viewModel;
    const geometry = this.bondGeometry;
    const aromaticCircle = this.settings?.aromaticCircle ?? true;

    this.rootElement = this.rootElement || this.appendRootElement();

    const bondVectors = this.bondVectors;
    if (!bondVectors) {
      KetcherLogger.warn('Failed to draw a bond. No half edges found.');
      return;
    }

    let bondSVGPaths: SVGPathAttributes[] = [];
    switch (this.bond.type) {
      case BondType.Single: {
        if (this.bond.stereo === BondStereo.Up) {
          bondSVGPaths = SingleUpBondPathRenderer.preparePaths(
            bondVectors,
            viewModel,
            geometry,
          );
        } else if (this.bond.stereo === BondStereo.Down) {
          bondSVGPaths = SingleDownBondPathRenderer.preparePaths(
            bondVectors,
            geometry,
          );
        } else if (this.bond.stereo === BondStereo.Either) {
          bondSVGPaths = SingleUpDownBondPathRenderer.preparePaths(
            bondVectors,
            geometry,
          );
        } else {
          bondSVGPaths = SingleBondPathRenderer.preparePaths(
            bondVectors,
            undefined,
            geometry,
          );
        }
        break;
      }

      case BondType.Double: {
        bondSVGPaths =
          this.bond.stereo === BondStereo.CisTrans
            ? DoubleCisTransBondPathRenderer.preparePaths(bondVectors, geometry)
            : DoubleBondPathRenderer.preparePaths(
                bondVectors,
                this.getDoubleBondShift(
                  viewModel,
                  bondVectors.firstHalfEdge,
                  bondVectors.secondHalfEdge,
                ),
                undefined,
                geometry,
              );
        break;
      }

      case BondType.Triple: {
        bondSVGPaths = TripleBondPathRenderer.preparePaths(
          bondVectors,
          geometry,
        );
        break;
      }

      case BondType.Aromatic:
      case BondType.SingleAromatic:
      case BondType.DoubleAromatic: {
        // Check if the bond is in a convex aromatic loop
        const firstHalfEdge = bondVectors.firstHalfEdge;
        const secondHalfEdge = bondVectors.secondHalfEdge;
        const firstLoop =
          firstHalfEdge && firstHalfEdge.loopId >= 0
            ? viewModel.loops.get(firstHalfEdge.loopId)
            : undefined;
        const secondLoop =
          secondHalfEdge && secondHalfEdge.loopId >= 0
            ? viewModel.loops.get(secondHalfEdge.loopId)
            : undefined;
        const isInConvexAromaticLoop =
          aromaticCircle &&
          ((firstLoop?.aromatic && firstLoop?.isConvex) ||
            (secondLoop?.aromatic && secondLoop?.isConvex));

        // If in a convex aromatic loop, render as a single bond (the aromatic circle will be drawn separately)
        // Otherwise, render as a dashed double bond
        bondSVGPaths = isInConvexAromaticLoop
          ? SingleBondPathRenderer.preparePaths(
              bondVectors,
              undefined,
              geometry,
            )
          : DoubleBondPathRenderer.preparePaths(
              bondVectors,
              this.getDoubleBondShift(
                viewModel,
                bondVectors.firstHalfEdge,
                bondVectors.secondHalfEdge,
              ),
              this.bond.type,
              geometry,
            );
        break;
      }

      case BondType.SingleDouble: {
        bondSVGPaths = SingleDoubleBondPathRenderer.preparePaths(
          bondVectors,
          geometry,
        );
        break;
      }

      case BondType.Any:
      case BondType.Dative:
      case BondType.Hydrogen: {
        bondSVGPaths = SingleBondPathRenderer.preparePaths(
          bondVectors,
          this.bond.type,
          geometry,
        );
        break;
      }

      default: {
        break;
      }
    }

    this.createBondHoverablePath(bondSVGPaths);

    this.appendBondProperties();
    this.appendStereochemistry();
  }

  private get topologyElementId() {
    return `topology-bond-${this.bond.id}`;
  }

  private get reactingCenterElementId() {
    return `reacting-center-bond-${this.bond.id}`;
  }

  private appendBondProperties() {
    const bondFromStruct = this.getBondFromMoleculeStruct();
    if (!bondFromStruct) {
      return;
    }

    this.appendTopologyMark(bondFromStruct);
    this.appendReactingCenterMark(bondFromStruct);
  }

  private appendTopologyMark(bondFromStruct: StructBond) {
    if (!this.rootElement) {
      return;
    }

    let mark: string | undefined;

    if (bondFromStruct.customQuery) {
      mark = bondFromStruct.customQuery;
      if (bondFromStruct.customQuery.length > 8) {
        mark = `${bondFromStruct.customQuery.substring(0, 8)}...`;
      }
    } else if (bondFromStruct.topology === StructBond.PATTERN.TOPOLOGY.RING) {
      mark = 'rng';
    } else if (bondFromStruct.topology === StructBond.PATTERN.TOPOLOGY.CHAIN) {
      mark = 'chn';
    }

    if (!mark) {
      return;
    }

    const halfEdges = this.halfEdges;
    const firstHalfEdge = halfEdges?.[0];
    const secondHalfEdge = halfEdges?.[1];

    if (!firstHalfEdge || !secondHalfEdge) {
      return;
    }

    const bondVectors = this.bondVectors;
    if (!bondVectors) {
      return;
    }

    // Calculate center position in local coordinates
    const center = bondVectors.endPosition
      .add(bondVectors.startPosition)
      .scaled(0.5);
    const direction = bondVectors.endPosition
      .sub(bondVectors.startPosition)
      .normalized();
    let normal = new Vec2(-direction.y, direction.x);

    // Adjust position based on double bond shift
    const doubleBondShift = this.getDoubleBondShift(
      provideEditorInstance().viewModel,
      firstHalfEdge,
      secondHalfEdge,
    );

    let fixed = LINE_WIDTH;
    if (doubleBondShift > 0) {
      normal = normal.scaled(-doubleBondShift);
    } else if (doubleBondShift === 0) {
      fixed += BOND_SPACE / 2;
    }

    const offset = new Vec2(
      TOPOLOGY_OFFSET_X_MULTIPLIER,
      TOPOLOGY_OFFSET_Y_MULTIPLIER,
    ).scaled(BOND_SPACE);
    if (bondFromStruct.type === StructBond.PATTERN.TYPE.TRIPLE) {
      fixed += BOND_SPACE;
    }

    const position = center.add(
      new Vec2(normal.x * (offset.x + fixed), normal.y * (offset.y + fixed)),
    );

    const topologyGroup = this.rootElement
      .append('g')
      .attr('id', this.topologyElementId);

    const topologyText = topologyGroup
      .append('text')
      .text(mark)
      .attr('font-family', 'Arial')
      .attr('font-size', `${FONT_SIZE_LABEL}px`)
      .attr('fill', '#000')
      .attr('pointer-events', 'none');

    const textNode = topologyText.node();
    if (!textNode) {
      return;
    }

    const box = textNode.getBBox();
    topologyText
      .attr('x', position.x - box.width / 2)
      .attr('y', position.y + box.height / 4);
  }

  private appendReactingCenterMark(bondFromStruct: StructBond) {
    if (!this.rootElement) {
      return;
    }

    const reactingCenterStatus = bondFromStruct.reactingCenterStatus;

    if (
      reactingCenterStatus === null ||
      reactingCenterStatus === undefined ||
      reactingCenterStatus === StructBond.PATTERN.REACTING_CENTER.UNMARKED
    ) {
      return;
    }

    const bondVectors = this.bondVectors;
    if (!bondVectors) {
      return;
    }

    // Calculate center and direction in local coordinates
    const center = bondVectors.endPosition
      .add(bondVectors.startPosition)
      .scaled(0.5);
    const direction = bondVectors.endPosition
      .sub(bondVectors.startPosition)
      .normalized();
    const normal = new Vec2(-direction.y, direction.x);

    const lw = LINE_WIDTH;
    const bs = BOND_SPACE / 2;
    const alongIntRc = lw;
    const alongIntMadeBroken = 2 * lw;
    const alongSz = 1.5 * bs;
    const acrossInt = 1.5 * bs;
    const acrossSz = 3 * bs;
    const tiltTan = 0.2;

    const points: Vec2[] = [];

    switch (reactingCenterStatus) {
      case StructBond.PATTERN.REACTING_CENTER.NOT_CENTER: {
        // X
        points.push(
          center
            .addScaled(normal, acrossSz)
            .addScaled(direction, tiltTan * acrossSz),
          center
            .addScaled(normal, -acrossSz)
            .addScaled(direction, -tiltTan * acrossSz),
          center
            .addScaled(normal, acrossSz)
            .addScaled(direction, -tiltTan * acrossSz),
          center
            .addScaled(normal, -acrossSz)
            .addScaled(direction, tiltTan * acrossSz),
        );
        break;
      }
      case StructBond.PATTERN.REACTING_CENTER.CENTER: {
        // #
        points.push(
          center
            .addScaled(normal, acrossSz)
            .addScaled(direction, tiltTan * acrossSz)
            .addScaled(direction, alongIntRc),
          center
            .addScaled(normal, -acrossSz)
            .addScaled(direction, -tiltTan * acrossSz)
            .addScaled(direction, alongIntRc),
          center
            .addScaled(normal, acrossSz)
            .addScaled(direction, tiltTan * acrossSz)
            .addScaled(direction, -alongIntRc),
          center
            .addScaled(normal, -acrossSz)
            .addScaled(direction, -tiltTan * acrossSz)
            .addScaled(direction, -alongIntRc),
          center.addScaled(direction, alongSz).addScaled(normal, acrossInt),
          center.addScaled(direction, -alongSz).addScaled(normal, acrossInt),
          center.addScaled(direction, alongSz).addScaled(normal, -acrossInt),
          center.addScaled(direction, -alongSz).addScaled(normal, -acrossInt),
        );
        break;
      }
      case StructBond.PATTERN.REACTING_CENTER.MADE_OR_BROKEN: {
        // ||
        points.push(
          center
            .addScaled(normal, acrossSz)
            .addScaled(direction, alongIntMadeBroken),
          center
            .addScaled(normal, -acrossSz)
            .addScaled(direction, alongIntMadeBroken),
          center
            .addScaled(normal, acrossSz)
            .addScaled(direction, -alongIntMadeBroken),
          center
            .addScaled(normal, -acrossSz)
            .addScaled(direction, -alongIntMadeBroken),
        );
        break;
      }
      case StructBond.PATTERN.REACTING_CENTER.ORDER_CHANGED: {
        // |
        points.push(
          center.addScaled(normal, acrossSz),
          center.addScaled(normal, -acrossSz),
        );
        break;
      }
      case StructBond.PATTERN.REACTING_CENTER.MADE_OR_BROKEN_AND_CHANGED: {
        // ||| combined
        points.push(
          center
            .addScaled(normal, acrossSz)
            .addScaled(direction, alongIntMadeBroken),
          center
            .addScaled(normal, -acrossSz)
            .addScaled(direction, alongIntMadeBroken),
          center
            .addScaled(normal, acrossSz)
            .addScaled(direction, -alongIntMadeBroken),
          center
            .addScaled(normal, -acrossSz)
            .addScaled(direction, -alongIntMadeBroken),
          center.addScaled(normal, acrossSz),
          center.addScaled(normal, -acrossSz),
        );
        break;
      }
      default: {
        return;
      }
    }

    if (points.length === 0) {
      return;
    }

    // Build path from point pairs
    let pathD = '';
    for (let i = 0; i < points.length; i += 2) {
      const p1 = points[i];
      const p2 = points[i + 1];
      if (p1 && p2) {
        pathD += `M${p1.x},${p1.y}L${p2.x},${p2.y}`;
      }
    }

    this.rootElement
      .append('path')
      .attr('id', this.reactingCenterElementId)
      .attr('d', pathD)
      .attr('stroke', 'black')
      .attr('stroke-width', LINE_WIDTH)
      .attr('fill', 'none')
      .attr('pointer-events', 'none');
  }

  private appendStereochemistry() {
    const cipValue = this.bond.cip;

    if (!cipValue) {
      return;
    }

    const cipGroup = this.rootElement
      ?.append('g')
      ?.attr('id', this.cipElementId);

    const cipText = cipGroup
      ?.append('text')
      .text(`(${cipValue})`)
      .attr('font-family', 'Arial')
      .attr('font-size', '13px')
      .attr('pointer-events', 'none');

    const textNode = cipText?.node();
    if (!textNode) {
      return;
    }

    const box = textNode.getBBox();
    cipText?.attr('x', 0)?.attr('y', -box.y);

    const rectWidth = box.width + 2;
    const rectHeight = box.height + 2;
    cipGroup
      ?.insert('rect', 'text')
      .attr('x', 0)
      .attr('y', 0)
      .attr('width', rectWidth)
      .attr('height', rectHeight)
      .attr('rx', 3)
      .attr('ry', 3)
      .attr('fill', CANVAS_BACKGROUND_COLOR);

    cipGroup?.attr(
      'transform',
      `
        translate(${-this.scaledPosition.startPosition.x}, ${-this
          .scaledPosition.startPosition.y})
        translate(${this.scaledCenter.x - rectWidth / 2}, ${
          this.scaledCenter.y - rectHeight / 2
        })
        `,
    );
  }

  public remove() {
    super.remove();
    this.removeHover();
    this.removeSelection();
  }

  public setVisibility(isVisible: boolean): void {
    super.setVisibility(isVisible);

    const display = isVisible ? '' : 'none';
    this.rootElement?.style('display', display);
    this.selectionElement?.style('display', display);
  }

  public move() {
    if (!this.rootElement) {
      return;
    }

    this.remove();
    this.show();
  }

  protected appendHoverAreaElement(): void {
    // intentional no-op: this renderer type does not require a hover area element
  }
}
