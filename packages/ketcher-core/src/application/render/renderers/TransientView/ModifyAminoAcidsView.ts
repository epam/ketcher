import type { D3SvgElementSelection } from 'application/render/types';
import type { BaseMonomer } from 'domain/entities';
import { drawMonomersHighlight } from './monomersHighlight';

export type ModifyAminoAcidsViewParams = {
  monomersToModify: BaseMonomer[];
};

export class ModifyAminoAcidsView {
  public static readonly viewName = 'ModifyAminoAcidsView';

  public static show(
    transientLayer: D3SvgElementSelection<SVGGElement, void>,
    params: ModifyAminoAcidsViewParams,
  ) {
    drawMonomersHighlight(transientLayer, params.monomersToModify);
  }
}
