import { provideEditorInstance } from 'application/editor/editorSingleton';
import { monomerFactory } from './monomerFactory';
import { notifyRenderComplete } from 'application/render/internal';
import type { BaseMonomerRenderer } from 'application/render/renderers/BaseMonomerRenderer';
import type { FlexModePolymerBondRenderer } from 'application/render/renderers/PolymerBondRenderer/FlexModePolymerBondRenderer';
import { PolymerBondRendererFactory } from 'application/render/renderers/PolymerBondRenderer/PolymerBondRendererFactory';
import type { SnakeModePolymerBondRenderer } from 'application/render/renderers/PolymerBondRenderer/SnakeModePolymerBondRenderer';
import { assert, SettingsManager } from 'utilities';
import type { HydrogenBond } from 'domain/entities/HydrogenBond';
import { LinkerSequenceNode } from 'domain/entities/LinkerSequenceNode';
import { MonomerSequenceNode } from 'domain/entities/MonomerSequenceNode';
import { Nucleoside } from 'domain/entities/Nucleoside';
import { Nucleotide } from 'domain/entities/Nucleotide';
import { UnsplitNucleotide } from 'domain/entities/UnsplitNucleotide';
import { Vec2 } from 'domain/entities/vec2';
import type { BaseMonomer } from 'domain/entities/BaseMonomer';
import type { Command } from 'domain/entities/Command';
import type { DrawingEntity } from 'domain/entities/DrawingEntity';
import { ChainsCollection } from 'domain/entities/monomer-chains/ChainsCollection';
import type { PolymerBond } from 'domain/entities/PolymerBond';
import type { AttachmentPointName } from 'domain/types';
import type { EditorTheme } from 'domain/types/theme';
import { AmbiguousMonomer } from 'domain/entities/AmbiguousMonomer';
import { AmbiguousMonomerRenderer } from 'application/render/renderers/AmbiguousMonomerRenderer';
import { Atom } from 'domain/entities/CoreAtom';
import { AtomRenderer } from 'application/render/renderers/AtomRenderer';
import { BondRenderer } from 'application/render/renderers/BondRenderer';
import { BondWidth } from 'application/render/renderers/BondPathRenderer/constants';
import { Bond } from 'domain/entities/CoreBond';
import { MonomerToAtomBondRenderer } from 'application/render/renderers/MonomerToAtomBondRenderer';
import { MonomerToAtomBond } from 'domain/entities/MonomerToAtomBond';
import { MonomerToAtomBondSequenceRenderer } from 'application/render/renderers/sequence/MonomerToAtomBondSequenceRenderer';
import { SequenceRenderer } from 'application/render/renderers/sequence/SequenceRenderer';
import type { BaseSubChain } from 'domain/entities/monomer-chains/BaseSubChain';
import { PeptideSubChain } from 'domain/entities/monomer-chains/PeptideSubChain';
import { RnaSubChain } from 'domain/entities/monomer-chains/RnaSubChain';
import { PhosphateSubChain } from 'domain/entities/monomer-chains/PhosphateSubChain';
import type { RxnArrow } from 'domain/entities/CoreRxnArrow';
import { RxnArrowRenderer } from 'application/render/renderers/RxnArrowRenderer';
import type { MultitailArrow } from 'domain/entities/CoreMultitailArrow';
import { MultitailArrowRenderer } from 'application/render/renderers/MultitailArrowRenderer';
import type { RxnPlus } from 'domain/entities/CoreRxnPlus';
import { RxnPlusRenderer } from 'application/render/renderers/RxnPlusRenderer';
import type { SimpleObject } from 'domain/entities/CoreSimpleObject';
import { SimpleObjectRenderer } from 'application/render/renderers/SimpleObjectRenderer';
import type { Image } from 'domain/entities/CoreImage';
import { ImageRenderer } from 'application/render/renderers/ImageRenderer';
import type { Text } from 'domain/entities/CoreText';
import { TextRenderer } from 'application/render/renderers/TextRenderer';
import type { CoreStereoFlag } from 'domain/entities/CoreStereoFlag';
import { StereoFlagRenderer } from 'application/render/renderers/StereoFlagRenderer';
import { Scale } from 'domain/helpers';
import { isValidRnaEnumerationStartMonomer } from 'domain/helpers/monomers';
import { provideEditorSettings } from 'application/editor/editorSettings';
import ZoomTool from 'application/editor/tools/Zoom';
import type { Loop } from '../view-model/Loop';
import type { DeepPartial } from 'types';
import type { SGroupDrawingEntity } from 'domain/entities/SGroupDrawingEntity';
import { SGroupRenderer } from 'application/render/renderers/SGroupRenderer';
import type { RGroupDrawingEntity } from 'domain/entities/RGroupDrawingEntity';
import { RGroupRenderer } from 'application/render/renderers/RGroupRenderer';
import type { RGroupAttachmentPointDrawingEntity } from 'domain/entities/RGroupAttachmentPointDrawingEntity';
import { RGroupAttachmentPointRenderer } from 'application/render/renderers/RGroupAttachmentPointRenderer';

type FlexModeOrSnakeModePolymerBondRenderer =
  | FlexModePolymerBondRenderer
  | SnakeModePolymerBondRenderer;

type ThemeType = DeepPartial<{ ketcher: EditorTheme }>;

export class RenderersManager {
  private readonly theme: ThemeType;
  private needRecalculateMonomersEnumeration = false;

  public monomers: Map<number, BaseMonomerRenderer | AmbiguousMonomerRenderer> =
    new Map();

  public polymerBonds = new Map<
    number,
    FlexModeOrSnakeModePolymerBondRenderer
  >();

  public atoms = new Map<number, AtomRenderer>();

  public bonds = new Map<number, BondRenderer>();

  public sgroups = new Map<number, SGroupRenderer>();

  public rgroups = new Map<number, RGroupRenderer>();

  public rgroupAttachmentPoints = new Map<
    number,
    RGroupAttachmentPointRenderer
  >();

  constructor({ theme }: { theme: ThemeType }) {
    this.theme = theme;
  }

  public hoverDrawingEntity(drawingEntity: DrawingEntity) {
    assert(drawingEntity.baseRenderer);
    drawingEntity.baseRenderer.redrawHover();
  }

  public selectDrawingEntity(drawingEntity: DrawingEntity) {
    assert(drawingEntity.baseRenderer);
    drawingEntity.baseRenderer.drawSelection();
  }

  public moveDrawingEntity(drawingEntity: DrawingEntity) {
    assert(drawingEntity.baseRenderer);
    drawingEntity.baseRenderer.moveSelection();

    if (drawingEntity instanceof Atom) {
      drawingEntity.bonds.forEach((bond) => {
        if (!(bond instanceof Bond)) {
          return;
        }

        bond.renderer?.move();

        const connectedAtom =
          bond.firstAtom === drawingEntity ? bond.secondAtom : bond.firstAtom;
        connectedAtom.renderer?.move();
      });
    }

    drawingEntity.baseRenderer.drawSelection();
  }

  public markForReEnumeration() {
    this.needRecalculateMonomersEnumeration = true;
  }

  public addMonomer(
    monomer: BaseMonomer | AmbiguousMonomer,
    callback?: () => void,
  ) {
    let monomerRenderer: BaseMonomerRenderer | AmbiguousMonomerRenderer;

    if (monomer instanceof AmbiguousMonomer) {
      monomerRenderer = new AmbiguousMonomerRenderer(monomer);
    } else {
      const MonomerRenderer = monomerFactory(monomer.monomerItem)[1];
      monomerRenderer = new MonomerRenderer(monomer);
    }

    this.monomers.set(monomer.id, monomerRenderer);
    monomerRenderer.show(this.theme);
    this.markForReEnumeration();
    if (callback) {
      callback();
    }
  }

  public moveMonomer(monomer: BaseMonomer) {
    monomer.renderer?.move();
    monomer.renderer?.drawSelection();
  }

  public redrawDrawingEntity(
    drawingEntity: DrawingEntity,
    shouldForce = false,
    shouldRecalculateEnumeration = false,
  ) {
    drawingEntity.baseRenderer?.remove();
    drawingEntity.baseRenderer?.show(this.theme, shouldForce);
    if (shouldRecalculateEnumeration) {
      this.markForReEnumeration();
    }
  }

  public deleteAllDrawingEntities() {
    this.monomers.forEach((monomerRenderer) => {
      monomerRenderer.remove();
    });
    this.polymerBonds.forEach((polymerBondRenderer) => {
      polymerBondRenderer.remove();
    });
    this.sgroups.forEach((sgroupRenderer) => {
      sgroupRenderer.remove();
    });
  }

  public deleteMonomer(monomer: BaseMonomer) {
    monomer.renderer?.remove();
    this.monomers.delete(monomer.id);
    this.markForReEnumeration();
  }

  public addPolymerBond(
    polymerBond: PolymerBond | HydrogenBond,
    shouldRedrawAttachmentPoints = true,
  ): void {
    const polymerBondRenderer =
      PolymerBondRendererFactory.createInstance(polymerBond);
    this.polymerBonds.set(polymerBond.id, polymerBondRenderer);
    polymerBondRenderer.show();
    if (shouldRedrawAttachmentPoints) {
      polymerBondRenderer.polymerBond.firstMonomer.renderer?.redrawAttachmentPoints();
    }
    this.markForReEnumeration();
  }

  public movePolymerBond(polymerBond: PolymerBond) {
    polymerBond.renderer?.moveStart();
    polymerBond.renderer?.moveEnd();
    polymerBond.renderer?.drawSelection();
    // If we started bond from the specific AP, it needs to be redrawn to face the bond direction
    if (polymerBond.firstMonomer.chosenFirstAttachmentPointForBond) {
      polymerBond.firstMonomer.renderer?.redrawAttachmentPointsCoordinates();
    }
  }

  public showPolymerBondInformation(polymerBond: PolymerBond) {
    polymerBond.renderer?.redrawHover();
    polymerBond.firstMonomer.renderer?.redrawAttachmentPoints();
    polymerBond.firstMonomer.renderer?.redrawHover();
    polymerBond.secondMonomer?.renderer?.redrawAttachmentPoints();
    polymerBond.secondMonomer?.renderer?.redrawHover();
  }

  public deletePolymerBond(
    polymerBond: PolymerBond | HydrogenBond,
    shouldRecalculateEnumeration = true,
    shouldRedrawAttachmentPoints = true,
  ) {
    polymerBond.renderer?.remove();
    if (shouldRedrawAttachmentPoints) {
      polymerBond?.firstMonomer?.renderer?.redrawAttachmentPoints?.();
      polymerBond?.secondMonomer?.renderer?.redrawAttachmentPoints?.();
    }
    this.polymerBonds.delete(polymerBond.id);
    if (shouldRecalculateEnumeration) {
      this.markForReEnumeration();
    }
  }

  private recalculatePeptideChainEnumeration(subChain: PeptideSubChain) {
    let currentEnumeration = 1;

    subChain.nodes.forEach((node) => {
      const monomerRenderer = node.monomer.renderer;
      const shouldDrawTerminalIndicator = node.monomer.monomerItem.isAntisense
        ? currentEnumeration === subChain.length
        : currentEnumeration === 1;

      if (!monomerRenderer) {
        return;
      }

      monomerRenderer.setEnumeration(currentEnumeration);
      monomerRenderer.redrawEnumeration(shouldDrawTerminalIndicator);
      currentEnumeration++;
    });
  }

  private isRnaEnumerationNode(node: RnaSubChain['nodes'][number]) {
    return (
      node instanceof Nucleotide ||
      node instanceof Nucleoside ||
      node.monomer instanceof UnsplitNucleotide
    );
  }

  private getRnaEnumerationSegmentLength(
    subChain: RnaSubChain,
    startNodeIndex: number,
  ) {
    let segmentLength = 0;

    for (
      let index = startNodeIndex;
      index < subChain.nodes.length &&
      this.isRnaEnumerationNode(subChain.nodes[index]);
      index++
    ) {
      segmentLength++;
    }

    return segmentLength;
  }

  private recalculateRnaChainEnumeration(
    subChain: RnaSubChain,
    isChainCyclic: boolean,
  ) {
    const startMonomer = subChain.nodes[0]?.firstMonomerInNode;

    if (isChainCyclic && !isValidRnaEnumerationStartMonomer(startMonomer)) {
      subChain.nodes.forEach((node) => {
        node.monomers.forEach((monomer) => {
          monomer.renderer?.setEnumeration(null);
          monomer.renderer?.redrawEnumeration(false);
        });
      });
      return;
    }

    let currentEnumeration = 1;
    let currentSegmentLength = 0;

    subChain.nodes.forEach((node, nodeIndex) => {
      if (currentSegmentLength === 0 && this.isRnaEnumerationNode(node)) {
        currentSegmentLength = this.getRnaEnumerationSegmentLength(
          subChain,
          nodeIndex,
        );
      }

      const shouldDrawTerminalIndicator = node.monomer.monomerItem.isAntisense
        ? currentEnumeration === currentSegmentLength
        : currentEnumeration === 1;

      if (node instanceof Nucleotide || node instanceof Nucleoside) {
        node.rnaBase.renderer?.setEnumeration(currentEnumeration);
        node.rnaBase.renderer?.redrawEnumeration(shouldDrawTerminalIndicator);
        node.sugar.renderer?.setEnumeration(currentEnumeration);
        node.sugar.renderer?.redrawEnumeration(shouldDrawTerminalIndicator);
        currentEnumeration++;
      } else if (node.monomer instanceof UnsplitNucleotide) {
        node.monomer.renderer?.setEnumeration(currentEnumeration);
        node.monomer.renderer?.redrawEnumeration(shouldDrawTerminalIndicator);
        currentEnumeration++;
      } else if (
        node instanceof MonomerSequenceNode ||
        node instanceof LinkerSequenceNode
      ) {
        node.monomers.forEach((monomer) => {
          monomer.renderer?.setEnumeration(null);
          monomer.renderer?.redrawEnumeration(false);
        });
        currentEnumeration = 1;
        currentSegmentLength = 0;
      }
    });
  }

  private resetSubChainEnumeration(subChain: BaseSubChain) {
    subChain.nodes.forEach((node) => {
      node.monomers.forEach((monomer) => {
        monomer.renderer?.setEnumeration(null);
        monomer.renderer?.redrawEnumeration(false);
      });
    });
  }

  private recalculateMonomersEnumeration() {
    const editor = provideEditorInstance();
    const chainsCollection = ChainsCollection.fromMonomers([
      ...editor.drawingEntitiesManager.monomers.values(),
    ]);

    chainsCollection.chains.forEach((chain) => {
      chain.subChains.forEach((subChain) => {
        if (subChain instanceof PeptideSubChain) {
          this.recalculatePeptideChainEnumeration(subChain);
        } else if (
          subChain instanceof RnaSubChain ||
          subChain instanceof PhosphateSubChain
        ) {
          this.recalculateRnaChainEnumeration(subChain, chain.isCyclic);
        } else {
          this.resetSubChainEnumeration(subChain);
        }
      });
    });

    this.needRecalculateMonomersEnumeration = false;
  }

  public finishPolymerBondCreation(polymerBond: PolymerBond) {
    assert(polymerBond.secondMonomer);

    const polymerBondRenderer =
      PolymerBondRendererFactory.createInstance(polymerBond);
    this.polymerBonds.set(polymerBond.id, polymerBondRenderer);
    this.markForReEnumeration();
    polymerBond.firstMonomer.renderer?.redrawAttachmentPoints();
    polymerBond.firstMonomer.renderer?.drawSelection();
    polymerBond.firstMonomer.renderer?.redrawHover();
    polymerBond.secondMonomer.renderer?.redrawAttachmentPoints();
    polymerBond.secondMonomer.renderer?.drawSelection();
    polymerBond.secondMonomer.renderer?.redrawHover();

    polymerBond.renderer?.show();
  }

  public cancelPolymerBondCreation(
    polymerBond: PolymerBond,
    secondMonomer?: BaseMonomer,
  ) {
    this.deletePolymerBond(polymerBond);
    polymerBond.firstMonomer.renderer?.redrawAttachmentPoints();
    polymerBond.firstMonomer.renderer?.drawSelection();
    polymerBond.firstMonomer.renderer?.redrawHover();
    secondMonomer?.renderer?.redrawAttachmentPoints();
    secondMonomer?.renderer?.drawSelection();
    secondMonomer?.renderer?.redrawHover();
  }

  public hoverMonomer(
    monomer: BaseMonomer,
    shouldRedrawAttachmentPoints: boolean,
  ) {
    this.hoverDrawingEntity(monomer as DrawingEntity);
    if (shouldRedrawAttachmentPoints) {
      monomer.renderer?.redrawAttachmentPoints();
    }
  }

  public hoverAttachmentPoint(
    monomer: BaseMonomer,
    attachmentPointName: AttachmentPointName,
  ) {
    this.hoverDrawingEntity(monomer as DrawingEntity);
    monomer.renderer?.hoverAttachmentPoint(attachmentPointName);
    monomer.renderer?.updateAttachmentPoints();
  }

  public reinitializeViewModel() {
    const editor = provideEditorInstance();
    const viewModel = editor.viewModel;
    viewModel.initialize([...editor.drawingEntitiesManager.bonds.values()]);
  }

  public update(modelChanges?: Command) {
    this.reinitializeViewModel();
    modelChanges?.execute(this);
    this.runPostRenderMethods();
    notifyRenderComplete();
  }

  public addAtom(atom: Atom) {
    if (atom.renderer) {
      atom.renderer.remove();
    }

    const atomRenderer = new AtomRenderer(atom);

    this.atoms.set(atom.id, atomRenderer);
    atomRenderer.show();
  }

  public deleteAtom(atom: Atom) {
    this.atoms.delete(atom.id);
    atom.renderer?.remove();
  }

  public addBond(bond: Bond) {
    if (bond.renderer) {
      bond.renderer.remove();
    }

    const bondRenderer = new BondRenderer(bond);

    this.bonds.set(bond.id, bondRenderer);

    // redraw connected atoms labels as their connections numbers can be updated after bond is added
    [bond.firstAtom, bond.secondAtom].forEach((bondAtom) => {
      if (bondAtom.bonds.includes(bond)) return;

      bondAtom.addBond(bond);
      this.atoms.forEach((atom) => {
        if (bondAtom.renderer?.atom.id !== atom.atom.id) return;

        atom.redrawLabel();
      });
    });

    bondRenderer.show();

    // covers the case when atom label is redrawn and start/end positions
    // of PolymerBond and MonomerToAtomBond must be redrawn
    this.bonds.forEach((redrawBondRenderer) => {
      const { firstAtom, secondAtom } = redrawBondRenderer.bond;

      const monomerToAtomBonds = [
        ...firstAtom.bonds.filter((bond) => bond instanceof MonomerToAtomBond),
        ...secondAtom.bonds.filter((bond) => bond instanceof MonomerToAtomBond),
      ];
      monomerToAtomBonds.forEach((monomerToAtomBond) =>
        monomerToAtomBond.renderer?.move(),
      );

      if (
        firstAtom === bond.secondAtom ||
        secondAtom === bond.firstAtom ||
        firstAtom === bond.firstAtom ||
        secondAtom === bond.secondAtom
      ) {
        redrawBondRenderer.move();
      }
    });
  }

  public deleteBond(bond: Bond) {
    this.bonds.delete(bond.id);
    bond.renderer?.remove();
  }

  public addSGroup(sgroupDrawingEntity: SGroupDrawingEntity) {
    if (sgroupDrawingEntity.renderer) {
      sgroupDrawingEntity.renderer.remove();
    }

    const sgroupRenderer = new SGroupRenderer(sgroupDrawingEntity);

    this.sgroups.set(sgroupDrawingEntity.id, sgroupRenderer);
    sgroupRenderer.show();
    sgroupRenderer.applyExpandedStateToStructure(this.atoms, this.bonds);
    sgroupRenderer.moveLabelsToFront();
  }

  public deleteSGroup(sgroupDrawingEntity: SGroupDrawingEntity) {
    this.sgroups.delete(sgroupDrawingEntity.id);
    sgroupDrawingEntity.renderer?.remove();
  }

  public rerenderSGroups() {
    this.atoms.forEach((atomRenderer) => {
      atomRenderer.setVisibility(true);
    });
    this.bonds.forEach((bondRenderer) => {
      bondRenderer.setVisibility(true);
    });

    this.sgroups.forEach((sgroupRenderer) => {
      sgroupRenderer.remove();
      sgroupRenderer.show();
      sgroupRenderer.applyExpandedStateToStructure(this.atoms, this.bonds);
      sgroupRenderer.moveLabelsToFront();
    });
  }

  public addRGroup(rgroupDrawingEntity: RGroupDrawingEntity) {
    if (rgroupDrawingEntity.renderer) {
      rgroupDrawingEntity.renderer.remove();
    }

    const rgroupRenderer = new RGroupRenderer(rgroupDrawingEntity);

    this.rgroups.set(rgroupDrawingEntity.id, rgroupRenderer);
    rgroupRenderer.show();
  }

  public deleteRGroup(rgroupDrawingEntity: RGroupDrawingEntity) {
    this.rgroups.delete(rgroupDrawingEntity.id);
    rgroupDrawingEntity.renderer?.remove();
  }

  /**
   * R-group-definition and R-group-attachment-point overlays are
   * hover-only: their position is recomputed from their member/attached
   * atoms' current positions, so they must be fully redrawn (not moved)
   * whenever those atoms change - mirroring `rerenderSGroups`.
   */
  public rerenderRGroups() {
    this.rgroups.forEach((rgroupRenderer) => {
      rgroupRenderer.remove();
      rgroupRenderer.show();
    });
    this.rerenderRGroupAttachmentPoints();
  }

  public addRGroupAttachmentPoint(
    rgroupAttachmentPointDrawingEntity: RGroupAttachmentPointDrawingEntity,
  ) {
    if (rgroupAttachmentPointDrawingEntity.renderer) {
      rgroupAttachmentPointDrawingEntity.renderer.remove();
    }

    const rgroupAttachmentPointRenderer = new RGroupAttachmentPointRenderer(
      rgroupAttachmentPointDrawingEntity,
    );

    this.rgroupAttachmentPoints.set(
      rgroupAttachmentPointDrawingEntity.id,
      rgroupAttachmentPointRenderer,
    );
    rgroupAttachmentPointRenderer.show(
      this.isRGroupAttachmentPointNumberingRequired(),
    );
  }

  public deleteRGroupAttachmentPoint(
    rgroupAttachmentPointDrawingEntity: RGroupAttachmentPointDrawingEntity,
  ) {
    this.rgroupAttachmentPoints.delete(rgroupAttachmentPointDrawingEntity.id);
    rgroupAttachmentPointDrawingEntity.renderer?.remove();
  }

  /**
   * R-group attachment point overlays are hover-only: their position is
   * entirely derived from their attached atom's current position/geometry,
   * so they must be fully redrawn (not moved) whenever atoms change -
   * mirroring `rerenderRGroups`.
   */
  public rerenderRGroupAttachmentPoints() {
    const isNumberingRequired = this.isRGroupAttachmentPointNumberingRequired();

    this.rgroupAttachmentPoints.forEach((rgroupAttachmentPointRenderer) => {
      rgroupAttachmentPointRenderer.remove();
      rgroupAttachmentPointRenderer.show(isNumberingRequired);
    });
  }

  // The canvas-wide R-group attachment point numbering rule lives on
  // `DrawingEntitiesManager` (which owns `rgroupAttachmentPoints`); computed
  // once per render pass here rather than by each attachment point's own
  // renderer, which would otherwise need editor/model access just to answer
  // a question about every other attachment point.
  private isRGroupAttachmentPointNumberingRequired(): boolean {
    return provideEditorInstance().drawingEntitiesManager.isRGroupAttachmentPointNumberingRequired();
  }

  public addMonomerToAtomBond(bond: MonomerToAtomBond) {
    bond.renderer?.remove();
    this.redrawDrawingEntity(bond.atom);

    const sequenceNode = this.getSequenceNodeForMonomerToAtomBond(bond);

    if (sequenceNode) {
      const renderer = new MonomerToAtomBondSequenceRenderer(
        bond,
        sequenceNode,
      );

      SequenceRenderer.showBondRenderer(renderer);
      this.redrawMonomerToAtomBondRelatedState(bond);

      return;
    }

    const renderer = new MonomerToAtomBondRenderer(bond);
    renderer.show();

    this.redrawMonomerToAtomBondRelatedState(bond);
  }

  private getSequenceNodeForMonomerToAtomBond(bond: MonomerToAtomBond) {
    const editor = provideEditorInstance();

    if (editor.mode.modeName !== 'sequence-layout-mode') {
      return;
    }

    return SequenceRenderer.chainsCollection?.monomerToNode.get(bond.monomer);
  }

  private redrawMonomerToAtomBondRelatedState(bond: MonomerToAtomBond) {
    bond.monomer.renderer?.redrawAttachmentPoints();
    bond.monomer.renderer?.redrawHover();
  }

  public deleteMonomerToAtomBond(bond: MonomerToAtomBond) {
    bond.renderer?.remove();
    this.redrawDrawingEntity(bond.atom);
  }

  public addRxnArrow(arrow: RxnArrow) {
    const arrowRenderer = new RxnArrowRenderer(arrow);

    arrowRenderer.show();
  }

  public deleteRxnArrow(arrow: RxnArrow) {
    arrow.renderer?.remove();
  }

  public addMultitailArrow(arrow: MultitailArrow) {
    const arrowRenderer = new MultitailArrowRenderer(arrow);

    arrowRenderer.show();
  }

  public deleteMultitailArrow(arrow: MultitailArrow) {
    arrow.renderer?.remove();
  }

  public addRxnPlus(rxnPlus: RxnPlus) {
    const rxnPlusRenderer = new RxnPlusRenderer(rxnPlus);

    rxnPlusRenderer.show();
  }

  public deleteRxnPlus(rxnPlus: RxnPlus) {
    rxnPlus.renderer?.remove();
  }

  public addSimpleObject(simpleObject: SimpleObject) {
    const simpleObjectRenderer = new SimpleObjectRenderer(simpleObject);

    simpleObjectRenderer.show();
  }

  public deleteSimpleObject(simpleObject: SimpleObject) {
    simpleObject.renderer?.remove();
  }

  public addImage(image: Image) {
    const imageRenderer = new ImageRenderer(image);

    imageRenderer.show();
  }

  public deleteImage(image: Image) {
    image.renderer?.remove();
  }

  public addText(text: Text) {
    const textRenderer = new TextRenderer(text);

    textRenderer.show();
  }

  public deleteText(text: Text) {
    text.renderer?.remove();
  }

  public addStereoFlag(stereoFlag: CoreStereoFlag) {
    const stereoFlagRenderer = new StereoFlagRenderer(stereoFlag);

    stereoFlagRenderer.show();
  }

  public deleteStereoFlag(stereoFlag: CoreStereoFlag) {
    stereoFlag.renderer?.remove();
  }

  private renderAromaticCircles() {
    const editor = provideEditorInstance();
    const viewModel = editor.viewModel;
    const canvas = ZoomTool.instance?.canvas;

    if (!canvas?.selectAll) {
      return;
    }

    const aromaticCircle =
      SettingsManager.getLiveSettings()?.aromaticCircle ?? true;

    // Remove existing aromatic circles
    canvas.selectAll('.aromatic-circle').remove();

    // Draw aromatic circles or dashed polygons for each aromatic loop
    viewModel.loops.forEach((loop) => {
      if (!loop.aromatic) {
        return;
      }

      if (loop.isConvex && aromaticCircle) {
        // For convex loops, draw a circle
        const { center, radius } = this.calculateLoopCenterAndRadius(loop);

        if (radius <= 0) {
          return;
        }

        canvas
          .append('circle')
          .attr('class', 'aromatic-circle')
          .attr('cx', center.x)
          .attr('cy', center.y)
          .attr('r', radius)
          .attr('stroke', '#000')
          .attr('stroke-width', BondWidth)
          .attr('fill', 'none');
      } else {
        // For non-convex loops, draw a dashed polygon
        const pathString = this.calculateDashedPolygonPath(loop);

        if (!pathString) {
          return;
        }

        canvas
          .append('path')
          .attr('class', 'aromatic-circle')
          .attr('d', pathString)
          .attr('stroke', '#000')
          .attr('stroke-width', 1)
          .attr('stroke-dasharray', '2,2')
          .attr('fill', 'none');
      }
    });
  }

  private calculateDashedPolygonPath(loop: Loop) {
    const editorSettings = provideEditorSettings();
    let pathString = '';

    // Calculate the polygon path similar to reloop.js
    loop.halfEdges.forEach((halfEdge, k) => {
      const nextHalfEdge = loop.halfEdges[(k + 1) % loop.halfEdges.length];

      // Calculate the angle between consecutive half edges
      const angle = Math.atan2(
        Vec2.cross(halfEdge.direction, nextHalfEdge.direction),
        Vec2.dot(halfEdge.direction, nextHalfEdge.direction),
      );
      const halfAngle = (Math.PI - angle) / 2;
      const direction = nextHalfEdge.direction.rotate(halfAngle);

      const pi = Scale.modelToCanvas(
        nextHalfEdge.firstAtom.position,
        editorSettings,
      );

      let sin = Math.sin(halfAngle);
      const minSin = 0.1;
      if (Math.abs(sin) < minSin) {
        sin = (sin * minSin) / Math.abs(sin);
      }

      const bondSpace = 6; // Default bond space
      const offset = bondSpace / sin;
      const qi = pi.addScaled(direction, -offset);

      pathString += k === 0 ? `M ${qi.x} ${qi.y}` : ` L ${qi.x} ${qi.y}`;
    });

    pathString += ' Z';
    return pathString;
  }

  private calculateLoopCenterAndRadius(loop: Loop) {
    const editorSettings = provideEditorSettings();

    let center = new Vec2(0, 0);

    // Calculate the center as the average of all atom positions
    loop.halfEdges.forEach((halfEdge) => {
      const atomPos = Scale.modelToCanvas(
        halfEdge.firstAtom.position,
        editorSettings,
      );
      center = center.add(atomPos);
    });
    center = center.scaled(1 / loop.halfEdges.length);

    // Calculate the radius as the minimum distance from center to any bond
    let radius = -1;
    loop.halfEdges.forEach((halfEdge) => {
      const apos = Scale.modelToCanvas(
        halfEdge.firstAtom.position,
        editorSettings,
      );
      const bpos = Scale.modelToCanvas(
        halfEdge.secondAtom.position,
        editorSettings,
      );
      const n = Vec2.diff(bpos, apos).rotateSC(1, 0).normalized();
      const distribution = Vec2.dot(Vec2.diff(apos, center), n);
      radius = radius < 0 ? distribution : Math.min(radius, distribution);
    });
    radius *= 0.7; // Scale down the radius

    return { center, radius };
  }

  public runPostRenderMethods() {
    if (this.needRecalculateMonomersEnumeration) {
      this.recalculateMonomersEnumeration();
    }
    this.renderAromaticCircles();
  }

  /**
  Redraws every rendered atom's label (text, color, font) in place, without
  touching the model. Called after a settings change, since atom labels read
  settings live at render time (see `AtomRenderer`) and otherwise only
  refresh on the next Command-driven redraw.
  */
  public redrawAtomLabels() {
    this.atoms.forEach((atomRenderer) => atomRenderer.redrawLabel());
  }

  /**
  Redraws every rendered bond (geometry, stereo wedges/hashes, aromatic
  circles) in place, without touching the model. Called after a settings
  change, since bond geometry (`bondSpacing`/`bondThickness`/
  `stereoBondWidth`/`hashSpacing`/`aromaticCircle`) is read live at render
  time (see `BondRenderer`) and otherwise only refreshes on the next
  Command-driven redraw.
  */
  public redrawBonds() {
    this.bonds.forEach((bondRenderer) => bondRenderer.move());
    this.renderAromaticCircles();
  }

  /**
  Redraws every rendered stereo flag (ABS/AND/OR/Mixed box) in place, without
  touching the model. Called after a settings change, since stereo flag
  visibility and label text (`showStereoFlags`/`ignoreChiralFlag`/
  `absFlagLabel`/`andFlagLabel`/`orFlagLabel`/`mixedFlagLabel`) are read live
  at render time (see `StereoFlagRenderer`) and otherwise only refresh on the
  next Command-driven redraw. There is no stable `Map` of stereo flags on
  this class (unlike atoms/bonds), so read them from the editor's
  `drawingEntitiesManager` instead.
  */
  public redrawStereoFlags() {
    const editor = provideEditorInstance();

    editor.drawingEntitiesManager.stereoFlags.forEach((stereoFlag) => {
      stereoFlag.renderer?.move();
    });
  }

  public rerenderSideConnectionPolymerBonds() {
    this.polymerBonds.forEach((polymerBondRenderer) => {
      if (
        !polymerBondRenderer.polymerBond.isSideChainConnection &&
        !polymerBondRenderer.polymerBond.isOverlappedByMonomer
      ) {
        return;
      }

      polymerBondRenderer.remove();
      polymerBondRenderer.show(undefined, true);
    });
  }
}
