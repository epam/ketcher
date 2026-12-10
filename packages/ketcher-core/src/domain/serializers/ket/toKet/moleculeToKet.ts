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

import type { Atom } from 'domain/entities/atom';
import type { BaseMonomer } from 'domain/entities/BaseMonomer';
import type { Bond } from 'domain/entities/bond';
import { SGroup } from 'domain/entities/sgroup';
import type { Struct } from 'domain/entities/struct';
import type { SGroupAttachmentPoint } from 'domain/entities/sGroupAttachmentPoint';
import { Vec2 } from 'domain/entities/vec2';
import { switchIntoChemistryCoordSystem } from 'domain/serializers/ket/helpers';
import { CUSTOM_QUERY_MAX_LENGTH } from 'domain/constants';
import { dataSGroupLabelPositionToKet } from 'domain/serializers/ket/dataSGroupLabelPosition';
import { getAttachmentPointLabelWithBinaryShift } from 'domain/helpers/attachmentPointCalculations';
import { isNumber } from 'lodash';
import type {
  KetAtomNode,
  KetBondNode,
  KetMoleculeNode,
  KetRgLabelNode,
  KetSGroupAttachmentPointNode,
  KetSGroupNode,
} from './types';

import { ifDef } from 'utilities';

function assertCustomQueryLength(customQuery: string, context: string): void {
  if (customQuery.length > CUSTOM_QUERY_MAX_LENGTH) {
    throw new Error(
      `${context} custom query exceeds the maximum allowed length of ${CUSTOM_QUERY_MAX_LENGTH} characters (got ${customQuery.length})`,
    );
  }
}

function fromRlabel(rg: number): number[] {
  const result: number[] = [];
  let rgi;
  for (rgi = 0; rgi < 32; rgi++) {
    if (rg & (1 << rgi)) {
      const value = rgi + 1;
      result.push(value); // push the string
    }
  }
  return result;
}

export interface MoleculesSelection {
  atoms: Set<number>;
  bonds: Set<number>;
}

export interface MoleculeToKetOptions {
  // Write where the label of a data S-group is. Indigo needs it to write the
  // label position to a molfile. A saved KET file does not have it.
  dataSGroupLabelPositions?: boolean;
  // false writes all members of an R-group as one structure. Indigo puts
  // separate members next to each other without a gap when it makes a layout,
  // so the calls that return the structure to the canvas use false.
  rgroupMembersAsFragments?: boolean;
  // Write the attachment points that have no leaving atom first. Indigo gives
  // such a point the leaving atom of the point before it.
  attachmentPointsWithoutLeavingAtomFirst?: boolean;
}

export function moleculeToKet(
  struct: Struct,
  monomer?: BaseMonomer,
  options?: MoleculeToKetOptions,
): KetMoleculeNode {
  const body: Omit<KetMoleculeNode, 'type'> = {
    atoms: [...struct.atoms.values()].map((atom) => {
      // For the monomers we need to serialize leaving groups as usual atom label like H, O, etc
      return !monomer && atom.label === 'R#'
        ? rglabelToKet(atom)
        : atomToKet(atom, monomer);
    }),
  };

  if (struct.bonds.size > 0) {
    body.bonds = Array.from(struct.bonds.values()).map(bondToKet);
  }

  if (struct.sgroups.size > 0) {
    body.sgroups = Array.from(struct.sgroups.values()).map((sGroup) =>
      sgroupToKet(struct, sGroup, options),
    );
  }

  const fragment = struct.frags.get(0);
  if (fragment) {
    ifDef(body, 'stereoFlagPosition', fragment.stereoFlagPosition);
    if (fragment.properties) {
      body.properties = fragment.properties;
    }
  }
  return {
    type: 'molecule',
    ...body,
  };
}

function atomToKet(source: Atom, monomer?: BaseMonomer): KetAtomNode {
  const result: KetAtomNode = {};

  if (source.label !== 'L#') {
    ifDef(
      result,
      'label',
      monomer && source.label === 'R#'
        ? monomer.monomerItem.props.MonomerCaps?.[
            getAttachmentPointLabelWithBinaryShift(source.rglabel ?? 0)
          ]
        : source.label,
    );
    // reaction
    ifDef(result, 'mapping', source.aam, 0);
  } else if (source.atomList) {
    result.type = 'atom-list';
    ifDef(result, 'elements', source.atomList.labelList());
    ifDef(result, 'notList', source.atomList.notList, false);
  }

  ifDef(result, 'alias', source.alias);
  const position: Vec2 = switchIntoChemistryCoordSystem(
    new Vec2(source.pp.x, source.pp.y, source.pp.z),
  );
  ifDef(result, 'location', [position.x, position.y, position.z]);
  ifDef(result, 'charge', source.charge);
  ifDef(result, 'explicitValence', source.explicitValence, -1);
  ifDef(result, 'isotope', source.isotope);
  ifDef(result, 'radical', source.radical, 0);
  ifDef(result, 'attachmentPoints', source.attachmentPoints, 0);
  ifDef(result, 'cip', source.cip, '');
  ifDef(result, 'selected', source.getInitiallySelected());
  // stereo
  ifDef(result, 'stereoLabel', source.stereoLabel);
  ifDef(result, 'stereoParity', source.stereoParity, 0);
  // query
  ifDef(result, 'ringBondCount', source.ringBondCount, 0);
  ifDef(result, 'substitutionCount', source.substitutionCount, 0);
  ifDef(result, 'unsaturatedAtom', !!source.unsaturatedAtom, false);
  ifDef(result, 'hCount', source.hCount, 0);
  // query properties
  if (
    Object.values(source.queryProperties).some((property) => property !== null)
  ) {
    if (typeof source.queryProperties.customQuery === 'string') {
      assertCustomQueryLength(source.queryProperties.customQuery, 'Atom');
    }
    result.queryProperties = {};
    const queryProperties = result.queryProperties;
    Object.keys(source.queryProperties).forEach((name) => {
      ifDef(queryProperties, name, source.queryProperties[name]);
    });
  }
  ifDef(result, 'invRet', source.invRet, 0);
  ifDef(result, 'exactChangeFlag', !!source.exactChangeFlag, false);
  ifDef(result, 'implicitHCount', source.implicitHCount);
  return result;
}

function rglabelToKet(source: Atom): KetRgLabelNode {
  const result: KetRgLabelNode = {
    type: 'rg-label',
  };
  const position: Vec2 = switchIntoChemistryCoordSystem(
    new Vec2(source.pp.x, source.pp.y, source.pp.z),
  );
  ifDef(result, 'location', [position.x, position.y, position.z]);
  ifDef(result, 'attachmentPoints', source.attachmentPoints, 0);

  const referencesToRGroups = fromRlabel(source.rglabel ?? 0).map(
    (rgnumber) => `rg-${rgnumber}`,
  );
  ifDef(result, '$refs', referencesToRGroups);
  ifDef(result, 'selected', source.getInitiallySelected());

  return result;
}

function bondToKet(source: Bond): KetBondNode {
  const result: KetBondNode = {};
  if (source.customQuery) {
    assertCustomQueryLength(source.customQuery, 'Bond');
    ifDef(result, 'atoms', [source.begin, source.end]);
    ifDef(result, 'customQuery', source.customQuery);
  } else {
    ifDef(result, 'type', source.type);
    ifDef(result, 'atoms', [source.begin, source.end]);
    ifDef(result, 'stereo', source.stereo, 0);
    ifDef(result, 'topology', source.topology, 0);
    ifDef(result, 'center', source.reactingCenterStatus, 0);
    ifDef(result, 'cip', source.cip, '');
  }
  ifDef(result, 'selected', source.getInitiallySelected());
  return result;
}

function sgroupToKet(
  struct: Struct,
  source: SGroup,
  options?: MoleculeToKetOptions,
): KetSGroupNode {
  const result: KetSGroupNode = {};

  ifDef(result, 'type', source.type);
  ifDef(result, 'atoms', source.atoms);

  switch (source.type) {
    case 'MUL': {
      ifDef(result, 'mul', source.data.mul || 1);
      break;
    }
    case 'SRU': {
      ifDef(result, 'subscript', source.data.subscript || 'n');
      ifDef(
        result,
        'connectivity',
        source.data.connectivity.toUpperCase() || 'HT',
      );
      break;
    }
    case 'COP': {
      ifDef(
        result,
        'subtype',
        source.data.subtype ? source.data.subtype.toUpperCase() : undefined,
      );
      ifDef(
        result,
        'connectivity',
        source.data.connectivity.toUpperCase() || 'HT',
      );
      break;
    }
    case 'SUP': {
      ifDef(result, 'name', source.data.name || '');
      ifDef(result, 'expanded', source.data.expanded);
      ifDef(result, 'id', source.id);
      ifDef(result, 'class', source.data.class);
      ifDef(
        result,
        'attachmentPoints',
        sortAttachmentPoints(
          source.getAttachmentPoints().map(sgroupAttachmentPointToKet),
          options,
        ),
        [],
      );
      break;
    }
    case 'DAT': {
      const data = source.data;
      ifDef(result, 'placement', data.absolute, true);
      ifDef(result, 'display', data.attached, false);
      ifDef(result, 'context', data.context);
      ifDef(result, 'fieldName', data.fieldName);
      ifDef(result, 'fieldData', data.fieldValue);
      ifDef(result, 'bonds', SGroup.getBonds(struct, source));
      if (options?.dataSGroupLabelPositions) {
        const position = dataSGroupLabelPositionToKet(struct, source);
        ifDef(result, 'x', position?.x);
        ifDef(result, 'y', position?.y);
      }
      break;
    }
    case 'GEN':
    case 'queryComponent':
    default: {
      break;
    }
  }

  return result;
}

function sortAttachmentPoints(
  attachmentPoints: KetSGroupAttachmentPointNode[],
  options?: MoleculeToKetOptions,
): KetSGroupAttachmentPointNode[] {
  if (!options?.attachmentPointsWithoutLeavingAtomFirst) {
    return attachmentPoints;
  }
  const hasLeavingAtom = (point: KetSGroupAttachmentPointNode) =>
    typeof point.leavingAtom === 'number';
  return [
    ...attachmentPoints.filter((point) => !hasLeavingAtom(point)),
    ...attachmentPoints.filter(hasLeavingAtom),
  ];
}

function sgroupAttachmentPointToKet(
  source: SGroupAttachmentPoint,
): KetSGroupAttachmentPointNode {
  const result: KetSGroupAttachmentPointNode = {};

  ifDef(result, 'attachmentAtom', source.atomId);
  ifDef(result, 'leavingAtom', source.leaveAtomId);
  ifDef(
    result,
    'attachmentId',
    isNumber(source.attachmentPointNumber)
      ? source.attachmentPointNumber.toString()
      : source.attachmentId,
  );

  return result;
}
