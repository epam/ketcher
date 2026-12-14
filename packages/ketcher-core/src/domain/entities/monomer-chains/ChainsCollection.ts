import { Chain } from 'domain/entities/monomer-chains/Chain';
import { AmbiguousMonomer } from 'domain/entities/AmbiguousMonomer';
import type { BaseMonomer } from 'domain/entities/BaseMonomer';
import { Chem } from 'domain/entities/Chem';
import {
  type SequenceNode,
  type SubChainNode,
  IsChainCycled,
} from 'domain/entities/monomer-chains/types';
import { Peptide } from 'domain/entities/Peptide';
import { Phosphate } from 'domain/entities/Phosphate';
import { RNABase } from 'domain/entities/RNABase';
import { Sugar } from 'domain/entities/Sugar';
import { UnresolvedMonomer } from 'domain/entities/UnresolvedMonomer';
import { UnsplitNucleotide } from 'domain/entities/UnsplitNucleotide';
import {
  getNextMonomerInChain,
  getPreviousMonomerInChain,
  getRnaBaseFromSugar,
  isLinearChem,
  isMonomerConnectedToR2RnaBase,
  isRnaBaseApplicableForAntisense,
  isRnaBaseOrAmbiguousRnaBase,
} from 'domain/helpers/monomers';
import type { BaseSubChain } from 'domain/entities/monomer-chains/BaseSubChain';
import { MonomerToAtomBond } from 'domain/entities/MonomerToAtomBond';
import { isMonomerSgroupWithAttachmentPoints } from '../../../utilities/monomers';

export interface ComplimentaryChainsWithData {
  complimentaryChain: Chain;
  chain: Chain;
  firstConnectedNode: SubChainNode;
  firstConnectedComplimentaryNode: SubChainNode;
  chainIdxConnection: number;
}

export type GrouppedChain = {
  group: number;
  chain: Chain;
};

export interface ITwoStrandedChainItem {
  senseNode?: SequenceNode;
  senseNodeIndex: number;
  chain: Chain;
  antisenseNode?: SequenceNode;
  antisenseNodeIndex?: number;
  antisenseChain?: Chain;
}

export class ChainsCollection {
  public chains: Chain[] = [];

  public get monomerToChain() {
    const monomerToChain = new Map<BaseMonomer, Chain>();

    this.chains.forEach((chain) => {
      chain.forEachNode(({ node }) => {
        node.monomers.forEach((monomer) => {
          monomerToChain.set(monomer, chain);
        });
      });
    });

    return monomerToChain;
  }

  public get monomerToNode() {
    const monomerToNode = new Map<BaseMonomer, SubChainNode>();

    this.forEachNode(({ node }) => {
      node.monomers.forEach((monomer) => {
        monomerToNode.set(monomer, node);
      });
    });

    return monomerToNode;
  }

  public rearrange() {
    this.chains.sort((chain1, chain2) => {
      // The factor is used to reduce the influence of the X coordinate on the sorting
      // to make the sorting more oriented to Y coordinate
      const X_COORDINATE_REDUCTION_FACTOR = 0.01;
      const chain1Weight =
        (chain1.firstNode?.monomer.position.x ?? 0) *
          X_COORDINATE_REDUCTION_FACTOR +
        (chain1.firstNode?.monomer.position.y ?? 0);
      const chain2Weight =
        (chain2.firstNode?.monomer.position.x ?? 0) *
          X_COORDINATE_REDUCTION_FACTOR +
        (chain2.firstNode?.monomer.position.y ?? 0);

      return chain1Weight === chain2Weight
        ? (chain1.firstNode?.monomer.id ?? 0) -
            (chain2.firstNode?.monomer.id ?? 0)
        : chain1Weight - chain2Weight;
    });

    const reorderedChains = new Set<Chain>();
    const monomerToChain = this.monomerToChain;
    this.chains.forEach((chain) => {
      reorderedChains.add(chain);

      chain.forEachNode(({ node }) => {
        node.monomers.forEach((monomer) => {
          const sideConnections = monomer.sideConnections;
          if (sideConnections.length > 0) {
            sideConnections.forEach((sideConnection) => {
              const anotherMonomer = sideConnection.getAnotherMonomer(monomer);
              const anotherChain =
                anotherMonomer && monomerToChain.get(anotherMonomer);
              if (anotherChain && !reorderedChains.has(anotherChain)) {
                reorderedChains.add(anotherChain);
              }
            });
          }
        });
      });
    });

    this.chains = [...reorderedChains.values()];

    this.reorderChainsPutSenseChainOrderInAccordanceAntisenseConnection();
  }

  public add(chain: Chain) {
    this.chains.push(chain);

    return this;
  }

  public static fromMonomers(monomers: BaseMonomer[]) {
    const chainsCollection = new ChainsCollection();
    const filteredMonomers = monomers.filter(
      (monomer) =>
        !monomer.monomerItem.props.isMicromoleculeFragment ||
        isMonomerSgroupWithAttachmentPoints(monomer),
    );

    if (filteredMonomers.length === 0) {
      return chainsCollection;
    }

    const [firstMonomersInRegularChains, firstMonomersInCycledChains] =
      this.getFirstMonomersInChains(filteredMonomers);

    firstMonomersInRegularChains.forEach((monomer) => {
      chainsCollection.add(new Chain(monomer));
    });

    firstMonomersInCycledChains.forEach((monomer) => {
      chainsCollection.add(new Chain(monomer, !!IsChainCycled.CYCLED));
    });

    const firstMonomersInMiddleOfChains =
      this.getFirstMonomersInMiddleOfChains(filteredMonomers);

    if (firstMonomersInMiddleOfChains.length > 0) {
      firstMonomersInMiddleOfChains.forEach(
        (firstMonomerInMiddleOfChain: BaseMonomer) => {
          chainsCollection.add(new Chain(firstMonomerInMiddleOfChain));
        },
      );
    }

    return chainsCollection;
  }

  public static getFirstMonomersInChains(
    monomers: BaseMonomer[],
    MonomerTypes: Array<
      | typeof Peptide
      | typeof Chem
      | typeof Phosphate
      | typeof Sugar
      | typeof RNABase
      | typeof UnresolvedMonomer
      | typeof UnsplitNucleotide
      | typeof AmbiguousMonomer
    > = [
      Peptide,
      Chem,
      Phosphate,
      Sugar,
      RNABase,
      UnresolvedMonomer,
      UnsplitNucleotide,
      AmbiguousMonomer,
    ],
  ) {
    const monomersList = monomers.filter((monomer) =>
      MonomerTypes.some((MonomerType) => monomer instanceof MonomerType),
    );

    const firstMonomersInChains: BaseMonomer[][] = [];

    const firstMonomersInRegularChains =
      this.getFirstMonomersInRegularChains(monomersList);

    const firstMonomersInCycledChains =
      this.getFirstMonomersInCycledChains(monomersList);

    firstMonomersInChains.push(
      firstMonomersInRegularChains,
      firstMonomersInCycledChains,
    );

    return firstMonomersInChains;
  }

  private static getFirstMonomersInMiddleOfChains(monomers: BaseMonomer[]) {
    const initialMonomersSet = new Set(monomers);
    const handledMonomers = new Set<BaseMonomer>();
    const firstMonomersInMiddleOfChains: BaseMonomer[] = [];

    monomers.forEach((monomer) => {
      if (handledMonomers.has(monomer)) {
        return;
      }

      handledMonomers.add(monomer);

      let previousMonomerInChain = getPreviousMonomerInChain(monomer);

      while (
        previousMonomerInChain &&
        !handledMonomers.has(previousMonomerInChain) &&
        !initialMonomersSet.has(previousMonomerInChain)
      ) {
        const previousMonomer = getPreviousMonomerInChain(
          previousMonomerInChain,
        );

        handledMonomers.add(previousMonomerInChain);

        if (previousMonomer) {
          previousMonomerInChain = previousMonomer;
        } else {
          firstMonomersInMiddleOfChains.push(previousMonomerInChain);
        }
      }
    });

    return firstMonomersInMiddleOfChains;
  }

  public get firstNode() {
    return this.chains[0]?.subChains[0]?.nodes[0];
  }

  private static getFirstMonomersInRegularChains(
    monomersList: BaseMonomer[],
  ): BaseMonomer[] {
    const firstMonomersInRegularChains = monomersList.filter((monomer) => {
      const R1PolymerBond = monomer.attachmentPointsToBonds.R1;

      if (R1PolymerBond instanceof MonomerToAtomBond) {
        return true;
      }

      const isFirstMonomerWithR2R1connection =
        !R1PolymerBond || R1PolymerBond.isSideChainConnection;
      const R1ConnectedMonomer = R1PolymerBond?.getAnotherMonomer(monomer);
      const isRnaBaseConnectedToSugar =
        isRnaBaseOrAmbiguousRnaBase(monomer) &&
        R1ConnectedMonomer instanceof Sugar &&
        getRnaBaseFromSugar(R1ConnectedMonomer) === monomer;

      const isStart =
        (isFirstMonomerWithR2R1connection ||
          isMonomerConnectedToR2RnaBase(monomer)) &&
        !isRnaBaseConnectedToSugar;
      if (isStart && !isMonomerConnectedToR2RnaBase(monomer)) {
        const previousMonomer = getPreviousMonomerInChain(monomer);

        if (
          previousMonomer &&
          (isLinearChem(monomer) || isLinearChem(previousMonomer))
        ) {
          return false;
        }
      }

      return isStart;
    });

    return firstMonomersInRegularChains;
  }

  private static getFirstMonomersInCycledChains(
    monomersList: BaseMonomer[],
  ): BaseMonomer[] {
    const handledMonomers = new Set<BaseMonomer>();
    const cyclicChains: BaseMonomer[][] = [];

    monomersList.forEach((monomer) => {
      if (handledMonomers.has(monomer)) {
        return;
      }

      const monomersInSameChain = new Set<BaseMonomer>();
      monomersInSameChain.add(monomer);
      handledMonomers.add(monomer);
      let nextMonomerInChain = getNextMonomerInChain(monomer);

      while (nextMonomerInChain && !handledMonomers.has(nextMonomerInChain)) {
        monomersInSameChain.add(nextMonomerInChain);
        handledMonomers.add(nextMonomerInChain);
        nextMonomerInChain = getNextMonomerInChain(nextMonomerInChain);
      }

      if (monomer === nextMonomerInChain) {
        cyclicChains.push([...monomersInSameChain]);
      }
    });

    const firstMonomersOfCycledChainsSet = cyclicChains.map((cyclicChain) =>
      this.getMonomerWithLowerCoordsFromMonomerList(cyclicChain),
    );

    return firstMonomersOfCycledChainsSet;
  }

  private static getMonomerWithLowerCoordsFromMonomerList(
    monomerList: BaseMonomer[],
  ): BaseMonomer {
    const monomerListShallowCopy = [...monomerList];

    monomerListShallowCopy.sort((monomer1, monomer2) => {
      return monomer2.position.x + monomer2.position.y >
        monomer1.position.x + monomer1.position.y
        ? -1
        : 1;
    });

    const monomerWithLowerCoords = monomerListShallowCopy[0];

    return monomerWithLowerCoords;
  }

  public get lastNode() {
    const lastNode = this.chains[0]?.lastSubChain?.lastNode;

    if (!lastNode) {
      throw new Error('Cannot get the last node of an empty chains collection');
    }

    return lastNode;
  }

  public get length() {
    return this.chains.reduce((length, chain) => length + chain.length, 0);
  }

  public forEachNode(
    forEachCallback: (params: {
      chainIndex: number;
      subChainIndex: number;
      nodeIndex: number;
      nodeIndexOverall: number;
      node: SubChainNode;
      subChain: BaseSubChain;
      chain: Chain;
    }) => void,
  ) {
    let nodeIndexOverall = 0;

    this.chains.forEach((chain, chainIndex) => {
      chain.subChains.forEach((subChain, subChainIndex) => {
        subChain.nodes.forEach((node, nodeIndex) => {
          forEachCallback({
            chainIndex,
            subChainIndex,
            nodeIndex,
            nodeIndexOverall,
            node,
            subChain,
            chain,
          });
          nodeIndexOverall++;
        });
      });
    });
  }

  private getFirstComplimentaryMonomer(monomer: BaseMonomer) {
    const hydrogenBond = monomer.hydrogenBonds[0];

    if (!hydrogenBond || monomer.hydrogenBonds.length > 1) {
      return undefined;
    }

    const complimentaryMonomer = hydrogenBond.getAnotherMonomer(monomer);

    // A sense-antisense pair is one-to-one: either side with several
    // hydrogen bonds is a side-chain interaction, not a pair
    if (
      !complimentaryMonomer ||
      complimentaryMonomer.hydrogenBonds.length > 1
    ) {
      return undefined;
    }

    return { monomer, complimentaryMonomer };
  }

  private findCycledComplimentaryChains(
    chain: Chain,
    startChain: Chain,
    previousChain?: Chain,
    visitedChains: Set<Chain> = new Set(),
  ): Chain[] {
    if (visitedChains.has(chain)) {
      return [];
    }

    visitedChains.add(chain);

    const complimentaryChainsWithData =
      this.getComplimentaryChainsWithData(chain);

    if (complimentaryChainsWithData.length === 0) {
      return [];
    }

    const complimentaryChainGoesToStartChain = complimentaryChainsWithData.find(
      ({ complimentaryChain }) =>
        complimentaryChain !== previousChain &&
        complimentaryChain === startChain,
    );

    if (complimentaryChainGoesToStartChain) {
      return [chain];
    } else {
      return complimentaryChainsWithData.reduce(
        (acc, { complimentaryChain }) => {
          if (
            complimentaryChain === startChain ||
            complimentaryChain === previousChain
          ) {
            return acc;
          }

          return [
            ...acc,
            ...this.findCycledComplimentaryChains(
              complimentaryChain,
              startChain,
              chain,
              visitedChains,
            ),
          ];
        },
        [] as Chain[],
      );
    }
  }

  public getComplimentaryChainIfNucleotide(
    node: SubChainNode,
    monomerToChain: Map<BaseMonomer, Chain>,
    monomerToNode: Map<BaseMonomer, SubChainNode>,
  ) {
    for (const monomerToCheck of node.monomers) {
      const { monomer, complimentaryMonomer } =
        this.getFirstComplimentaryMonomer(monomerToCheck) || {};
      const complimentaryNodeOrUndefined =
        complimentaryMonomer && monomerToNode.get(complimentaryMonomer);
      const complimentaryChainOrUndefined =
        complimentaryMonomer && monomerToChain.get(complimentaryMonomer);

      if (!complimentaryNodeOrUndefined || !complimentaryChainOrUndefined) {
        continue;
      }

      const isRnaMonomer = isRnaBaseApplicableForAntisense(monomer);
      const isRnaComplimentaryMonomer =
        isRnaBaseApplicableForAntisense(complimentaryMonomer);

      if (!isRnaMonomer || !isRnaComplimentaryMonomer) {
        continue;
      }

      // return first found complimentary chain and node
      return {
        complimentaryChain: complimentaryChainOrUndefined,
        complimentaryNode: complimentaryNodeOrUndefined,
      };
    }

    return { complimentaryChain: undefined, complimentaryNode: undefined };
  }

  private reorderChainsPutSenseChainOrderInAccordanceAntisenseConnection() {
    const handledChain = new Set<Chain>();
    const monomerToChain = this.monomerToChain;
    const monomerToNode = this.monomerToNode;
    const reorderedSenseForSequentialAntisenseChains: Chain[] = new Array(
      this.chains.length,
    );
    this.chains.forEach((chain) => {
      if (!handledChain.has(chain)) {
        reorderedSenseForSequentialAntisenseChains[handledChain.size] = chain;
        handledChain.add(chain);
      }

      if (chain.isAntisense) {
        return;
      }

      chain.forEachNode(({ node: sNode }) => {
        const {
          complimentaryChain: antisenseChain,
          complimentaryNode: antisenseNode,
        } =
          this.getComplimentaryChainIfNucleotide(
            sNode,
            monomerToChain,
            monomerToNode,
          ) ?? {};
        if (!antisenseChain) {
          return;
        }

        let isFindCurrent = false;
        antisenseChain.forEachNode(({ node: aNode }) => {
          if (aNode === antisenseNode) {
            isFindCurrent = true;
          }
          if (isFindCurrent) {
            return;
          }

          const { complimentaryChain: anotherSenseChain } =
            this.getComplimentaryChainIfNucleotide(
              aNode,
              monomerToChain,
              monomerToNode,
            ) ?? {};
          if (!anotherSenseChain || handledChain.has(anotherSenseChain)) {
            return;
          }

          const currentChainIndex =
            reorderedSenseForSequentialAntisenseChains.indexOf(chain);
          let last = anotherSenseChain;
          for (
            let i = currentChainIndex;
            i < reorderedSenseForSequentialAntisenseChains.length;
            i++
          ) {
            const temporary = reorderedSenseForSequentialAntisenseChains[i];
            reorderedSenseForSequentialAntisenseChains[i] = last;
            last = temporary;
          }
          handledChain.add(anotherSenseChain);
        });
      });
    });
    this.chains = [...reorderedSenseForSequentialAntisenseChains];
  }

  // for example
  // 1 x x x
  //   |
  // 2 x x
  //     |
  // 3 x x x
  // 4 x x
  //     |
  // 5 x x
  // in the picture we have 5 chains, if we pass number 1 it return 1, 2 and 3, if pass 5, return 4, 5
  public getAllChainsWithConnectionInBlock(c: Chain) {
    const chains: GrouppedChain[] = [{ group: 0, chain: c }];
    const cycledComplimentaryChains = new Set<Chain>(
      this.findCycledComplimentaryChains(c, c),
    );

    const result: GrouppedChain[] = [{ group: 0, chain: c }];
    const handledChains = new Set<Chain>([c]);
    const monomerToChain = this.monomerToChain;
    const monomerToNode = this.monomerToNode;

    while (chains.length > 0) {
      const { group, chain } = chains.pop() as GrouppedChain;
      const chainNodes = chain.nodes;

      chain.forEachNode(({ node, nodeIndex }) => {
        const { complimentaryChain, complimentaryNode } =
          this.getComplimentaryChainIfNucleotide(
            node,
            monomerToChain,
            monomerToNode,
          ) ?? {};

        if (
          !complimentaryChain ||
          !complimentaryNode ||
          handledChains.has(complimentaryChain) ||
          cycledComplimentaryChains.has(complimentaryChain)
        ) {
          return;
        }

        // find h-bonds intersections for complimentary chain
        const complimentaryChainNodes = complimentaryChain.nodes;
        const firstComplimentaryNodeIndex =
          complimentaryChainNodes.indexOf(complimentaryNode);
        let hasIntersection = false;

        for (
          let i = firstComplimentaryNodeIndex;
          i < complimentaryChainNodes.length;
          i++
        ) {
          const potentialNextComplimentaryNode = complimentaryChainNodes[i];
          const {
            complimentaryNode: nextComplimentaryNode,
            complimentaryChain: nextComplimentaryNodeChain,
          } =
            this.getComplimentaryChainIfNucleotide(
              potentialNextComplimentaryNode,
              monomerToChain,
              monomerToNode,
            ) ?? {};

          if (
            nextComplimentaryNode &&
            nextComplimentaryNodeChain === chain &&
            chainNodes.indexOf(nextComplimentaryNode) > nodeIndex
          ) {
            hasIntersection = true;

            break;
          }
        }

        handledChains.add(complimentaryChain);

        if (hasIntersection) {
          return;
        }

        const element = { chain: complimentaryChain, group: Number(!group) };
        chains.push(element);
        result.push(element);
      });
    }

    return result;
  }

  public getComplimentaryChainsWithData(
    chain: Chain,
  ): ComplimentaryChainsWithData[] {
    const complimentaryChainsWithData: ComplimentaryChainsWithData[] = [];
    const handledChains = new Set<Chain>();
    const monomerToNode = this.monomerToNode;
    const monomerToChain = this.monomerToChain;

    chain.forEachNode(({ node, nodeIndex }) => {
      node.monomers.forEach((monomer) => {
        const { complimentaryMonomer } =
          this.getFirstComplimentaryMonomer(monomer) || {};
        const complimentaryNode =
          complimentaryMonomer && monomerToNode.get(complimentaryMonomer);
        const complimentaryChain =
          complimentaryMonomer && monomerToChain.get(complimentaryMonomer);

        if (
          !complimentaryNode ||
          !complimentaryChain ||
          handledChains.has(complimentaryChain)
        ) {
          return;
        }

        handledChains.add(complimentaryChain);
        complimentaryChainsWithData.push({
          complimentaryChain,
          chain,
          firstConnectedNode: node,
          firstConnectedComplimentaryNode: complimentaryNode,
          chainIdxConnection: nodeIndex,
        });
      });
    });

    return complimentaryChainsWithData;
  }
}
