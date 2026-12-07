import type { D3SvgElementSelection } from 'application/render/types';
import type { BaseMonomer } from 'domain/entities';
import { drawMonomersHighlight } from './monomersHighlight';

export type EditAllMonomersViewParams = {
  monomersToEdit: BaseMonomer[];
};

// Marks the monomers "Edit all" will change, with the Modify amino acids
// styles (#12191)
export class EditAllMonomersView {
  public static readonly viewName = 'EditAllMonomersView';

  public static show(
    transientLayer: D3SvgElementSelection<SVGGElement, void>,
    params: EditAllMonomersViewParams,
  ) {
    drawMonomersHighlight(transientLayer, params.monomersToEdit);
  }
}
