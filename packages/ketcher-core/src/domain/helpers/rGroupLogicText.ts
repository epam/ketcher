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

import type { RGroup } from 'domain/entities/rgroup';

/**
 * Builds the occurrence/RestH/logic-condition text shown next to an R-group
 * definition's brackets (e.g. "IF R1>0 (RestH)\nTHEN R2"), from its
 * `range`/`resth`/`ifthen` fields. Matches micromolecules mode's own
 * formatting (see `application/render/restruct/rergroup.ts`).
 */
export function getRGroupLogicText(
  rgroupNumber: number | null,
  rgroup: Pick<RGroup, 'range' | 'resth' | 'ifthen'>,
): string {
  const ifThen = rgroup.ifthen > 0 ? 'IF ' : '';

  const hasRangeOperator =
    rgroup.range.startsWith('>') ||
    rgroup.range.startsWith('<') ||
    rgroup.range.startsWith('=');

  let range: string;
  if (rgroup.range.length > 0) {
    range = hasRangeOperator ? rgroup.range : '=' + rgroup.range;
  } else {
    range = '>0';
  }

  const restH = rgroup.resth ? ' (RestH)' : '';
  const nextRg = rgroup.ifthen > 0 ? '\nTHEN R' + rgroup.ifthen.toString() : '';

  return `${ifThen}R${String(rgroupNumber)}${range}${restH}${nextRg}`;
}
