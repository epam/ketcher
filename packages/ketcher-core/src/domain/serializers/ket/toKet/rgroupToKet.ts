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

import type { Struct } from 'domain/entities/struct';
import { ifDef } from 'utilities';
import { type MoleculeToKetOptions, moleculeToKet } from './moleculeToKet';

export function rgroupToKet(
  struct: Struct,
  data,
  options?: MoleculeToKetOptions,
) {
  const rlogic = rgroupLogicToKet(data.rgnumber, data.rgroup);
  const fragmentIds = [...struct.frags.keys()];

  if (options?.rgroupMembersAsFragments === false || fragmentIds.length < 2) {
    return {
      rlogic,
      ...moleculeToKet(struct, undefined, options),
      type: 'rgroup',
    };
  }

  // Each fragment is one member of the R-group. Written together they would
  // be read as a single member made of several parts.
  const rest: Partial<ReturnType<typeof moleculeToKet>> = {
    ...moleculeToKet(struct, undefined, options),
  };
  delete rest.atoms;
  delete rest.bonds;
  delete rest.sgroups;
  delete rest.type;

  return {
    rlogic,
    fragments: fragmentIds.map((fragmentId) => {
      const { atoms, bonds, sgroups } = moleculeToKet(
        struct.clone(struct.getFragmentIds(fragmentId)),
        undefined,
        options,
      );
      return {
        atoms,
        ...(bonds && { bonds }),
        ...(sgroups && { sgroups }),
      };
    }),
    ...rest,
    type: 'rgroup',
  };
}

function rgroupLogicToKet(rgnumber, rglogic) {
  const result = {};

  ifDef(result, 'number', rgnumber);
  ifDef(result, 'range', rglogic.range, '');
  ifDef(result, 'resth', rglogic.resth, false);
  ifDef(result, 'ifthen', rglogic.ifthen, 0);

  return result;
}
