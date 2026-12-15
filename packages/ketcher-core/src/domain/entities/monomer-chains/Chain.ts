import type { BaseSubChain } from 'domain/entities/monomer-chains/BaseSubChain';
import type { BaseMonomer } from 'domain/entities/BaseMonomer';
import { Peptide } from 'domain/entities/Peptide';
import { Phosphate } from 'domain/entities/Phosphate';
import type { SubChainNode } from 'domain/entities/monomer-chains/types';
import { Sugar } from 'domain/entities/Sugar';
import { UnresolvedMonomer } from 'domain/entities/UnresolvedMonomer';
import { UnsplitNucleotide } from 'domain/entities/UnsplitNucleotide';
import { Nucleoside } from 'domain/entities/Nucleoside';
import { Nucleotide } from 'domain/entities/Nucleotide';
import { MonomerSequenceNode } from 'domain/entities/MonomerSequenceNode';
import { EmptySequenceNode } from 'domain/entities/EmptySequenceNode';
import { LinkerSequenceNode } from 'domain/entities/LinkerSequenceNode';
import { AmbiguousMonomer } from 'domain/entities/AmbiguousMonomer';
import type { PolymerBond } from 'domain/entities/PolymerBond';
import {
  getNextMonomerInChain,
  getPhosphateFromSugar,
  isValidNucleoside,
  isValidNucleotide,
} from 'domain/helpers/monomers';
import {
  isPhosphateMonomer,
  isTerminalPhosphateRunFromChainStart,
  isTerminalPhosphateRunToChainEnd,
} from 'domain/helpers/chains';
import { EmptySubChain } from 'domain/entities/monomer-chains/EmptySubChain';
import { AmbiguousMonomerSequenceNode } from 'domain/entities/AmbiguousMonomerSequenceNode';
import { KetMonomerClass } from 'domain/constants/monomers';

let id = 0;
export class Chain {
  public static createChainWithEmptyNode() {
    const emptyChain = new Chain();
    const emptySequenceNode = new EmptySequenceNode();
    const emptySubChain = new EmptySubChain();

    emptySubChain.add(emptySequenceNode);
    emptyChain.subChains.push(emptySubChain);

    return { emptyChain, emptySubChain, emptySequenceNode };
  }

  private nodesChanged = true;
  private nodesCache: SubChainNode[] = [];
  private monomersCache: BaseMonomer[] = [];
  private bondsCache: PolymerBond[] = [];

  public subChains: BaseSubChain[] = [];

  public firstMonomer?: BaseMonomer;

  public isCyclic = false;

  public id: number;

  constructor(firstMonomer?: BaseMonomer, isCyclic?: boolean) {
    this.id = id++;

    if (isCyclic) {
      this.isCyclic = isCyclic;
    }

    if (firstMonomer) {
      this.firstMonomer = firstMonomer;

      this.fillSubChains(firstMonomer);
    }
  }

  private recalculateNodes() {
    // TODO if node.monomers change somewhere else, we will have incorrect cache
    if (
      !this.nodesChanged &&
      !this.subChains.some((subChain) => subChain.modified)
    ) {
      return;
    }

    this.nodesCache = this.subChains.flatMap((subChain) => subChain.nodes);
    this.monomersCache = this.nodesCache.flatMap((node) => node.monomers);
    this.bondsCache = this.subChains.flatMap((subChain) => subChain.bonds);

    this.nodesChanged = false;
    this.subChains.forEach((subChain) => {
      subChain.modified = false;
    });
  }

  private createSubChainIfNeed(monomer) {
    const needCreateNewSubchain =
      !this.lastNode?.monomer ||
      monomer.isMonomerTypeDifferentForChaining(this.lastNode.monomer);

    if (needCreateNewSubchain) {
      this.subChains.push(new monomer.SubChainConstructor());
    }
  }

  private tryAddAsNucleosideOrNucleotide(
    sugar: Sugar | AmbiguousMonomer,
  ): boolean {
    if (isValidNucleoside(sugar, this.firstMonomer)) {
      this.getLastSubChain().add(Nucleoside.fromSugar(sugar, false));
      return true;
    }
    if (isValidNucleotide(sugar, this.firstMonomer)) {
      // A phosphate that starts a terminal phosphate run stays out of the nucleotide
      // so that it is displayed as a separate `p` symbol in sequence mode
      if (this.isTerminalPhosphate(getPhosphateFromSugar(sugar))) {
        this.getLastSubChain().add(Nucleoside.fromSugar(sugar, false));
      } else {
        this.getLastSubChain().add(Nucleotide.fromSugar(sugar, false));
      }
      return true;
    }
    return false;
  }

  private isTerminalPhosphate(monomer?: BaseMonomer): boolean {
    if (this.isCyclic || !isPhosphateMonomer(monomer)) {
      return false;
    }

    return (
      isTerminalPhosphateRunToChainEnd(monomer, this.firstMonomer) ||
      isTerminalPhosphateRunFromChainStart(monomer)
    );
  }

  private addAmbiguousMonomer(monomer: AmbiguousMonomer) {
    if (monomer.monomerClass === KetMonomerClass.Sugar) {
      if (this.tryAddAsNucleosideOrNucleotide(monomer)) {
        return;
      }
    }
    if (this.isTerminalPhosphate(monomer)) {
      this.getLastSubChain().add(new MonomerSequenceNode(monomer));
      return;
    }
    // If this ambiguous monomer can be part of a linker group (CHEM, Sugar, Phosphate, or Base class
    // connected to other linker-valid monomers), add it as a LinkerSequenceNode
    if (LinkerSequenceNode.isPartOfLinker(monomer)) {
      this.getLastSubChain().add(
        new LinkerSequenceNode(monomer, this.firstMonomer, this.isCyclic),
      );
    } else {
      this.getLastSubChain().add(new AmbiguousMonomerSequenceNode(monomer));
    }
  }

  private fillSubChains(monomer?: BaseMonomer) {
    if (!monomer) return;

    this.add(monomer);

    this.fillSubChains(
      getNextMonomerInChain(
        this.lastNode?.lastMonomerInNode,
        this.firstMonomer,
      ),
    );
  }

  private getLastSubChain() {
    const lastSubChain = this.lastSubChain;
    if (!lastSubChain) {
      throw new Error('Cannot get the last subchain of an empty chain');
    }

    return lastSubChain;
  }

  public add(monomer: BaseMonomer) {
    this.nodesChanged = true;
    this.createSubChainIfNeed(monomer);

    if (
      monomer instanceof Peptide ||
      monomer instanceof UnsplitNucleotide ||
      monomer instanceof UnresolvedMonomer
    ) {
      this.getLastSubChain().add(new MonomerSequenceNode(monomer));
      return;
    }

    if (monomer instanceof AmbiguousMonomer) {
      this.addAmbiguousMonomer(monomer);
      return;
    }

    if (monomer instanceof Sugar) {
      if (this.tryAddAsNucleosideOrNucleotide(monomer)) {
        return;
      }
    }

    const nextMonomer = getNextMonomerInChain(monomer);
    const isNextMonomerNucleotideLikeOrPeptide = () => {
      const isNucleosideOrNucleotide =
        nextMonomer instanceof Sugar &&
        (isValidNucleotide(nextMonomer) || isValidNucleoside(nextMonomer));
      return (
        isNucleosideOrNucleotide ||
        nextMonomer instanceof UnsplitNucleotide ||
        nextMonomer instanceof Peptide
      );
    };
    if (
      monomer instanceof Phosphate &&
      (!this.lastNode ||
        this.lastNode instanceof Nucleoside ||
        this.lastNode.lastMonomerInNode instanceof UnsplitNucleotide) &&
      (!nextMonomer || isNextMonomerNucleotideLikeOrPeptide())
    ) {
      this.getLastSubChain().add(new MonomerSequenceNode(monomer));
      return;
    }
    // Terminal phosphate runs are displayed as separate `p` symbols instead of
    // being squashed into a linker `@` symbol
    if (this.isTerminalPhosphate(monomer)) {
      this.getLastSubChain().add(new MonomerSequenceNode(monomer));
      return;
    }
    this.getLastSubChain().add(
      new LinkerSequenceNode(monomer, this.firstMonomer, this.isCyclic),
    );
  }

  public addNode(node: SubChainNode) {
    this.createSubChainIfNeed(node.monomer);

    this.getLastSubChain().add(node);
    this.nodesChanged = true;
    return this;
  }

  public get lastSubChain() {
    return this.subChains.at(-1);
  }

  public get nodes() {
    this.recalculateNodes();
    return this.nodesCache;
  }

  public get lastNode():
    | EmptySequenceNode
    | MonomerSequenceNode
    | Nucleoside
    | Nucleotide
    | LinkerSequenceNode
    | undefined {
    return this.lastSubChain?.lastNode;
  }

  public get lastNonEmptyNode() {
    if (this.lastNode instanceof EmptySequenceNode) {
      const nodes = this.nodes;

      return nodes.at(-2);
    } else {
      return this.lastNode;
    }
  }

  public get firstSubChain() {
    return this.subChains[0];
  }

  public get firstNode() {
    return this.firstSubChain?.firstNode;
  }

  public get length() {
    let length = 0;
    this.subChains.forEach((subChain) => {
      length += subChain.length;
    });

    return length;
  }

  public get isEmpty() {
    return (
      this.subChains.length === 1 &&
      this.subChains[0].nodes.length === 1 &&
      this.subChains[0].nodes[0] instanceof EmptySequenceNode
    );
  }

  public get isAntisense() {
    return this.nodes.some((node) => node.monomer.monomerItem.isAntisense);
  }

  public forEachNode(
    callback: ({
      node,
      subChain,
    }: {
      node: SubChainNode;
      subChain: BaseSubChain;
      nodeIndex: number;
    }) => void,
  ) {
    let nodeIndex = 0;

    this.subChains.forEach((subChain) => {
      subChain.nodes.forEach((node) => {
        callback({ node, subChain, nodeIndex });
        nodeIndex++;
      });
    });
  }

  public forEachNodeReversed(
    callback: ({
      node,
      subChain,
    }: {
      node: SubChainNode;
      subChain: BaseSubChain;
      nodeIndex: number;
    }) => void,
  ) {
    let nodeIndex = this.length - 1;

    for (let i = this.subChains.length - 1; i >= 0; i--) {
      for (let j = this.subChains[i].nodes.length - 1; j >= 0; j--) {
        callback({
          node: this.subChains[i].nodes[j],
          subChain: this.subChains[i],
          nodeIndex,
        });
        nodeIndex--;
      }
    }
  }

  public get isNewSequenceChain() {
    return this.length === 1 && this.firstNode instanceof EmptySequenceNode;
  }

  public get monomers() {
    this.recalculateNodes();
    return this.monomersCache;
  }

  // TODO: Currently the only place where bonds are pushed is in SequenceModeRenderer thus it doesn't provide correct data. Collect all bonds in `fromMonomers` method
  public get bonds() {
    this.recalculateNodes();
    return this.bondsCache;
  }
}
