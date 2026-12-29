/****************************************************************************
 * Copyright 2021 EPAM Systems
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *    https://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 ***************************************************************************/

import { Box2Abs } from 'domain/entities/box2Abs';
import { Struct } from 'domain/entities/struct';
import { Vec2 } from 'domain/entities/vec2';
import type { RaphaelPaper } from 'raphael';

import Raphael from './raphael-extension';
import ReStruct from './restruct/restruct';
import type Visel from './restruct/visel';
import { Scale } from 'domain/helpers';
import defaultOptions from './options';
import draw from './draw';
import type { RenderOptions, ViewBox } from './render.types';
import { KetcherLogger } from 'utilities';
import { CoordinateTransformation } from './coordinateTransformation';
import { ScrollbarContainer } from './scrollbar';
import { notifyRenderComplete } from './notifyRenderComplete';
import type { AttachmentPointName, MonomerItemType } from 'domain/types';
import type { KetMonomerClass } from 'application/formatters/types/ket';
import type { RnaPresetComponentKey } from 'application/editor/shared/customEvents';

export type EditAllInstancesPresetRequirements = {
  type: KetMonomerClass;
  attachmentPoints: AttachmentPointName[];
};

export type MonomerCreationInitialValues = {
  type: KetMonomerClass;
  symbol: string;
  name: string;
  naturalAnalogue: string;
  aliasHELM: string;
  aliasBILN: string;
  position?: Vec2;
  editMode?: 'instance' | 'all';
  libraryOnly?: boolean;
  originalMonomerItem?: MonomerItemType;
  modificationTypes?: string[];
  originalType?: KetMonomerClass;
  originalSymbol?: string;
  presetRequirements?: EditAllInstancesPresetRequirements;
  /**
  When editMode is 'all' and the user had multiple monomers of the same
  type/symbol selected, this contains the SGroup IDs of those specific
  monomers. If provided, only these monomers will be replaced instead of
  all canvas instances.
  */
  selectedSGroupIds?: number[];
};

export type RnaComponentAtoms = Map<
  RnaPresetComponentKey,
  { atoms: number[]; bonds: number[] }
>;

export type AssignedAttachmentPoint = {
  name: AttachmentPointName;
  attachmentAtomId: number;
  leavingAtomId: number;
};

/**
 * Attachment points of the monomer creation wizard, keyed by their stable id.
 * The id is the identity of an attachment point; its name is just a property
 * that may repeat while the user is editing.
 */
export type AssignedAttachmentPoints = Map<number, AssignedAttachmentPoint>;

/**
 * Shared holder (not a plain number) because the state object is spread-copied
 * while operations keep references to older copies.
 */
export type AttachmentPointIdGenerator = { next: number };

export type MonomerCreationState = {
  assignedAttachmentPoints: AssignedAttachmentPoints;
  attachmentPointIdGenerator: AttachmentPointIdGenerator;
  // Optional restriction: when set to a subset of assignedAttachmentPoints,
  // only those are drawn on canvas. When undefined, all assigned attachment
  // points are displayed.
  visibleAssignedAttachmentPoints?: AssignedAttachmentPoints;
  // Attachment atom id to a set of connected leaving atom ids
  potentialAttachmentPoints: Map<number, Set<number>>;
  problematicAttachmentPoints: Set<number>;
  problematicAtoms?: Set<number>;
  clickedAttachmentPoint?: number | null;
  selectedMonomerClass?: KetMonomerClass | 'rnaPreset';
  hasDefaultAttachmentPoints?: boolean;
  // RNA preset component atoms and bonds
  rnaComponentAtoms?: RnaComponentAtoms;
  isRnaPresetMode?: boolean;
  // Connection APs: inter-component links (readonly). Maps AP name to [component atom id, other-component atom id]
  connectionAttachmentPoints?: Map<AttachmentPointName, [number, number]>;
  editInstanceInitialValues?: MonomerCreationInitialValues;
  attachmentAtomIdsWithExternalBonds?: Map<number, [number, number]>;
} | null;

/** Returns the next unused attachment point id and advances the generator. */
export const allocateAttachmentPointId = (
  generator: AttachmentPointIdGenerator,
): number => generator.next++;

/**
 * Attachment points are identified by id; the name may repeat while the user is
 * editing, so every by-name question goes through these helpers.
 */
export const findAttachmentPointByName = (
  attachmentPoints: AssignedAttachmentPoints | undefined,
  name: AttachmentPointName,
): AssignedAttachmentPoint | undefined =>
  attachmentPoints &&
  [...attachmentPoints.values()].find(
    (attachmentPoint) => attachmentPoint.name === name,
  );

export const hasAttachmentPointWithName = (
  attachmentPoints: AssignedAttachmentPoints | undefined,
  name: AttachmentPointName,
): boolean => findAttachmentPointByName(attachmentPoints, name) !== undefined;

export const getAttachmentPointNames = (
  attachmentPoints: AssignedAttachmentPoints,
): AttachmentPointName[] =>
  [...attachmentPoints.values()].map(({ name }) => name);

export class Render {
  private userOpts: Partial<RenderOptions>;
  private oldCb: Box2Abs | undefined;
  private scrollbar: ScrollbarContainer;
  private resizeObserver: ResizeObserver | undefined;
  private _monomerCreationState: MonomerCreationState = null;

  public skipRaphaelInitialization = false;
  public readonly clientArea: HTMLElement;
  public readonly paper: RaphaelPaper;
  // TODO https://github.com/epam/ketcher/issues/2631
  public sz: Vec2;
  // TODO https://github.com/epam/ketcher/issues/2630
  public ctab: ReStruct;
  public options: RenderOptions;
  public combinedHover: Visel | null = null;
  public viewBox!: ViewBox;

  observeCanvasResize = () => {
    this.resizeObserver = new ResizeObserver(() => {
      this.sz = this.getCanvasSizeVector();
      this.resizeViewBox();
    });
    this.resizeObserver.observe(this.paper.canvas);
  };

  constructor(
    clientArea: HTMLElement,
    options: Partial<RenderOptions>,
    currentRender?: Render,
    shouldReuseRestructIfExist?: boolean,
  ) {
    this.userOpts = options;
    this.clientArea = clientArea;
    this.paper = new Raphael(
      clientArea,
      options.width ?? '100%',
      options.height ?? '100%',
    );
    this.sz = this.getCanvasSizeVector();
    this.options = defaultOptions(this.userOpts);
    if (shouldReuseRestructIfExist && currentRender?.ctab) {
      this.ctab = currentRender.ctab;
      this.ctab.render = this;
      this.ctab.initLayers();
      this.ctab.update(true);
    } else {
      this.ctab = new ReStruct(new Struct(), this);
    }
    this.scrollbar = new ScrollbarContainer(this);
    this.setViewBox({
      minX: 0,
      minY: 0,
      width: this.sz.x,
      height: this.sz.y,
    });
  }

  private getCanvasSizeVector() {
    return this.userOpts.width
      ? new Vec2(this.userOpts.width, this.userOpts.height)
      : new Vec2(this.clientArea.clientWidth, this.clientArea.clientHeight);
  }

  private zoomOnCanvasCenter(zoomedWidth: number, zoomedHeight: number) {
    const fixedPoint = new Vec2(
      this.viewBox.minX + this.viewBox.width / 2,
      this.viewBox.minY + this.viewBox.height / 2,
    );
    const viewBoxX = fixedPoint.x - zoomedWidth / 2;
    const viewBoxY = fixedPoint.y - zoomedHeight / 2;
    return [viewBoxX, viewBoxY];
  }

  unobserveCanvasResize = () => {
    this.resizeObserver?.disconnect();
    this.resizeObserver = undefined;
  };

  private zoomOnMouse(
    event: WheelEvent,
    zoomedWidth: number,
    zoomedHeight: number,
  ) {
    const fixedPoint = CoordinateTransformation.pageToCanvas(event, this);
    const widthRatio = (fixedPoint.x - this.viewBox.minX) / this.viewBox.width;
    const heightRatio =
      (fixedPoint.y - this.viewBox.minY) / this.viewBox.height;
    const viewBoxX = fixedPoint.x - zoomedWidth * widthRatio;
    const viewBoxY = fixedPoint.y - zoomedHeight * heightRatio;
    return [viewBoxX, viewBoxY];
  }

  updateOptions(options: string) {
    try {
      const passedOptions = JSON.parse(options);
      if (passedOptions && typeof passedOptions === 'object') {
        this.userOpts = { ...this.userOpts, ...passedOptions };
        this.options = { ...this.options, ...passedOptions };
        return this.options;
      }
    } catch (error) {
      KetcherLogger.error('raphaelRenderer.ts::updateOptions', error);
      console.log('Not a valid settings object');
    }
    return false;
  }

  selectionPolygon(polygon: Vec2[]) {
    return draw.selectionPolygon(this.paper, polygon, this.options);
  }

  selectionLine(point0: Vec2, point1: Vec2) {
    return draw.selectionLine(this.paper, point0, point1, this.options);
  }

  selectionRectangle(point0: Vec2, point1: Vec2) {
    return draw.selectionRectangle(this.paper, point0, point1, this.options);
  }

  /**
  @deprecated recommend using `CoordinateTransformation.pageToModel` instead
  */
  page2obj(event: MouseEvent | { clientX: number; clientY: number }) {
    return CoordinateTransformation.pageToModel(event, this);
  }

  setZoom(zoom: number, event?: WheelEvent) {
    const zoomedWidth = this.sz.x / zoom;
    const zoomedHeight = this.sz.y / zoom;
    const [viewBoxX, viewBoxY] = event
      ? this.zoomOnMouse(event, zoomedWidth, zoomedHeight)
      : this.zoomOnCanvasCenter(zoomedWidth, zoomedHeight);
    this.setViewBox({
      minX: viewBoxX,
      minY: viewBoxY,
      width: zoomedWidth,
      height: zoomedHeight,
    });

    this.options.zoom = zoom;
  }

  /**
  The options this render was asked for, without the values defaultOptions
  derives from them. This is the right base for building a render with
  changed options: the derived values get recomputed instead of carried over.
  */
  get userOptions(): Partial<RenderOptions> {
    return this.userOpts;
  }

  resizeViewBox() {
    this.sz = this.getCanvasSizeVector();
    const newWidth = this.sz.x / this.options.zoom;
    const newHeight = this.sz.y / this.options.zoom;
    this.setViewBox((previous) => ({
      ...previous,
      width: newWidth,
      height: newHeight,
    }));
  }

  /**
  @see https://developer.mozilla.org/zh-CN/docs/Web/SVG/Attribute/viewBox
  */
  setViewBox(function_: (viewBox: ViewBox) => ViewBox): void;
  setViewBox(viewBox: ViewBox): void;
  setViewBox(argument: ViewBox | ((viewBox: ViewBox) => ViewBox)): void {
    const newViewBox =
      typeof argument === 'function' ? argument(this.viewBox) : argument;
    this.viewBox = newViewBox;
    this.paper.canvas.setAttribute(
      'viewBox',
      `${newViewBox.minX} ${newViewBox.minY} ${newViewBox.width} ${newViewBox.height}`,
    );
    this.scrollbar.update();
  }

  setMolecule(struct: Struct, shouldForceUpdateWithTimeout = false) {
    this.paper.clear(); // removes scrollbar rects also
    this.ctab = new ReStruct(struct, this);
    this.options.offset = new Vec2();
    this.scrollbar.destroy();
    this.scrollbar = new ScrollbarContainer(this);

    // need to use force update with timeout to have ability select bonds in case of usage:
    // addFragment, setMolecule or "Paste from clipboard" with "Open as New Project" button
    if (shouldForceUpdateWithTimeout) {
      setTimeout(() => {
        this.update(true);
      }, 0);
    } else {
      this.update(false);
    }
  }

  update(shouldForce = false, viewSz: Vec2 | null = null) {
    viewSz =
      viewSz ??
      new Vec2(
        this.userOpts.width ?? this.clientArea.clientWidth ?? 100,
        this.userOpts.height ?? this.clientArea.clientHeight ?? 100,
      );

    const hasChanges = this.ctab.update(shouldForce);
    this.ctab.setSelection(); // [MK] redraw the selection bits where necessary
    if (!hasChanges) {
      return;
    }

    const bb = this.ctab
      .getVBoxObj()
      .transform(Scale.modelToCanvas, this.options)
      .translate(this.options.offset ?? new Vec2());

    if (this.options.downScale) {
      this.ctab.molecule.rescale();
    }

    const isAutoScale = this.options.autoScale || this.options.downScale;
    if (isAutoScale) {
      const sz1 = bb.sz();
      const marg = this.options.autoScaleMargin;
      const mv = new Vec2(marg, marg);
      const csz = viewSz;
      if (marg && (csz.x < 2 * marg + 1 || csz.y < 2 * marg + 1)) {
        throw new Error('View box too small for the given margin');
      }
      let rescale =
        this.options.rescaleAmount ??
        Math.max(sz1.x / (csz.x - 2 * marg), sz1.y / (csz.y - 2 * marg));

      const isForceDownscale = this.options.downScale && rescale < 1;
      const isBondsLengthFit = this.options.maxBondLength / rescale > 1;
      if (isBondsLengthFit || isForceDownscale) {
        rescale = 1;
      }
      const sz2 = sz1.add(mv.scaled(2 * rescale));
      this.paper.setViewBox(
        bb.pos().x - marg * rescale - (csz.x * rescale - sz2.x) / 2,
        bb.pos().y - marg * rescale - (csz.y * rescale - sz2.y) / 2,
        csz.x * rescale,
        csz.y * rescale,
      );
    } else {
      if (!this.oldCb) this.oldCb = new Box2Abs();
      this.scrollbar.update();
      this.options.offset = this.options.offset ?? new Vec2();
    }

    notifyRenderComplete();
  }

  get monomerCreationState() {
    return this._monomerCreationState;
  }

  set monomerCreationState(state: MonomerCreationState) {
    this._monomerCreationState = state;
  }
}
