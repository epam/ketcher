import type { BaseMonomer } from 'domain/entities/BaseMonomer';
import {
  getNextMonomerInChain,
  getPreviousMonomerInChain,
  isValidNucleoside,
  isValidNucleotide,
} from 'domain/helpers/monomers';
import { Chem } from 'domain/entities/Chem';
import { Phosphate } from 'domain/entities/Phosphate';
import { RNABase } from 'domain/entities/RNABase';
import { Sugar } from 'domain/entities/Sugar';
import { AmbiguousMonomer } from 'domain/entities/AmbiguousMonomer';
import { KetMonomerClass } from 'domain/constants/monomers';
import { isTerminalPhosphateRunToChainEnd } from 'domain/helpers/chains';

export class LinkerSequenceNode {
  public static isValidPartForLinker(
    monomer?: BaseMonomer,
  ): monomer is BaseMonomer {
    return (
      monomer instanceof Chem ||
      monomer instanceof Phosphate ||
      monomer instanceof RNABase ||
      (monomer instanceof Sugar &&
        !isValidNucleotide(monomer) &&
        !isValidNucleoside(monomer)) ||
      (monomer instanceof AmbiguousMonomer &&
        (monomer.monomerClass === KetMonomerClass.CHEM ||
          monomer.monomerClass === KetMonomerClass.Sugar ||
          monomer.monomerClass === KetMonomerClass.Phosphate ||
          monomer.monomerClass === KetMonomerClass.Base))
    );
  }

  public static isPartOfLinker(monomer?: BaseMonomer) {
    if (!monomer) {
      return false;
    }

    const previousMonomerInChain = getPreviousMonomerInChain(monomer);
    const nextMonomerInChain = getNextMonomerInChain(monomer);

    return (
      LinkerSequenceNode.isValidPartForLinker(monomer) &&
      (LinkerSequenceNode.isValidPartForLinker(previousMonomerInChain) ||
        LinkerSequenceNode.isValidPartForLinker(nextMonomerInChain))
    );
  }

  constructor(
    public monomer: BaseMonomer,
    private readonly firstMonomerInChain?: BaseMonomer,
    private readonly isCyclicChain?: boolean,
  ) {}

  public get SubChainConstructor() {
    return this.monomer.SubChainConstructor;
  }

  public get firstMonomerInNode() {
    return this.monomer;
  }

  public get lastMonomerInNode() {
    const lastMonomer = this.monomers.at(-1);

    if (!lastMonomer) {
      throw new Error('Cannot get the last monomer of an empty linker node');
    }

    return lastMonomer;
  }

  public get monomers() {
    const monomers = [this.firstMonomerInNode];
    const firstMonomer = this.firstMonomerInNode;
    let nextMonomer = getNextMonomerInChain(this.firstMonomerInNode);
    while (
      nextMonomer !== this.firstMonomerInChain &&
      LinkerSequenceNode.isValidPartForLinker(nextMonomer) &&
      // Terminal phosphate runs are displayed as separate `p` symbols,
      // so the linker does not absorb them
      !(
        !this.isCyclicChain &&
        isTerminalPhosphateRunToChainEnd(nextMonomer, this.firstMonomerInChain)
      )
    ) {
      monomers.push(nextMonomer);
      nextMonomer = getNextMonomerInChain(nextMonomer, firstMonomer);
    }

    return monomers;
  }

  public get renderer() {
    return this.monomer.renderer;
  }

  public get modified() {
    return false;
  }
}
