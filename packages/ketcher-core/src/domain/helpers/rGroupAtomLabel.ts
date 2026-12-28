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

/**
 * Builds the label text for an R-group placeholder atom (e.g. "R1", or
 * "R1R4" when the atom is a placeholder for more than one R-group) from its
 * `rglabel` bitmask, where bit `n` set means the atom stands in for R-group
 * number `n + 1`. Matches the notation micromolecules mode already renders
 * for the same atom (see `application/render/restruct/reatom.ts`).
 */
export function getRGroupAtomLabel(rglabel: number): string {
  let text = '';
  for (let rgi = 0; rgi < 32; rgi++) {
    if (rglabel & (1 << rgi)) {
      text += 'R' + (rgi + 1).toString();
    }
  }
  return text;
}
