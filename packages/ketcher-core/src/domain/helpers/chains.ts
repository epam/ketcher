import type { ITwoStrandedChainItem } from 'domain/entities/monomer-chains/ChainsCollection';
import { STRAND_TYPE } from 'domain/constants';
import type { BaseMonomer } from 'domain/entities/BaseMonomer';
import { AmbiguousMonomer } from 'domain/entities/AmbiguousMonomer';
import { KetMonomerClass } from 'domain/constants/monomers';
import { PolymerBond } from 'domain/entities/PolymerBond';
import type { SubChainNode } from 'domain/entities/monomer-chains/types';
import {
  getNextMonomerInChain,
  getPreviousMonomerInChain,
} from 'domain/helpers/monomers';

export const isPhosphateMonomer = (monomer?: BaseMonomer): boolean =>
  Boolean(
    monomer?.isPhosphate ||
    (monomer instanceof AmbiguousMonomer &&
      monomer.monomerClass === KetMonomerClass.Phosphate),
  );

// Returns true when the monomer and every following monomer up to the chain end are phosphates
export const isTerminalPhosphateRunToChainEnd = (
  monomer?: BaseMonomer,
  firstMonomerInChain?: BaseMonomer,
): boolean => {
  let currentMonomer = monomer;

  while (currentMonomer) {
    if (!isPhosphateMonomer(currentMonomer)) {
      return false;
    }

    currentMonomer = getNextMonomerInChain(currentMonomer, firstMonomerInChain);

    // A cyclic chain has no terminus
    if (currentMonomer === monomer) {
      return false;
    }
  }

  return Boolean(monomer);
};

// Returns true when the monomer and every preceding monomer down to the chain start are phosphates
export const isTerminalPhosphateRunFromChainStart = (
  monomer?: BaseMonomer,
): boolean => {
  let currentMonomer = monomer;

  while (currentMonomer) {
    if (!isPhosphateMonomer(currentMonomer)) {
      return false;
    }

    currentMonomer = getPreviousMonomerInChain(currentMonomer);

    // A cyclic chain has no terminus
    if (currentMonomer === monomer) {
      return false;
    }
  }

  return Boolean(monomer);
};

export const getNodeFromTwoStrandedNode = (
  twoStrandedNode: ITwoStrandedChainItem,
  strandType: STRAND_TYPE,
) => {
  return strandType === STRAND_TYPE.SENSE
    ? twoStrandedNode.senseNode
    : twoStrandedNode.antisenseNode;
};

export const getNextConnectedNode = (
  node: SubChainNode,
  monomerToNode: Map<BaseMonomer, SubChainNode>,
) => {
  const r2PolymerBondBetweenNodes =
    node.lastMonomerInNode.attachmentPointsToBonds.R2;
  const anotherMonomerConnectedToAntisenseNode =
    r2PolymerBondBetweenNodes instanceof PolymerBond &&
    r2PolymerBondBetweenNodes?.getAnotherMonomer(node.lastMonomerInNode);
  const nextConnectedNode =
    (anotherMonomerConnectedToAntisenseNode &&
      monomerToNode.get(anotherMonomerConnectedToAntisenseNode)) ||
    undefined;

  return nextConnectedNode;
};

export const getPreviousConnectedNode = (
  node: SubChainNode,
  monomerToNode: Map<BaseMonomer, SubChainNode>,
) => {
  const r1PolymerBondBetweenNodes =
    node.firstMonomerInNode.attachmentPointsToBonds.R1;
  const anotherMonomerConnectedToAntisenseNode =
    r1PolymerBondBetweenNodes instanceof PolymerBond &&
    r1PolymerBondBetweenNodes?.getAnotherMonomer(node.firstMonomerInNode);
  const previousConnectedNode =
    (anotherMonomerConnectedToAntisenseNode &&
      monomerToNode.get(anotherMonomerConnectedToAntisenseNode)) ||
    undefined;

  return previousConnectedNode;
};
