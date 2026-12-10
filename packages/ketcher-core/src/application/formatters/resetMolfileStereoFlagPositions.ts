/****************************************************************************
 * Copyright 2021 EPAM Systems
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 * http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 ***************************************************************************/

import type { Struct } from 'domain/entities/struct';

/**
 * A V2000 molfile has no position for the stereo flag of a fragment, so the
 * flag is drawn at its default place above the fragment. The KET reader fixes
 * that place before the structure is rescaled to the bond length of the
 * editor. The fixed place is then rescaled with the atoms and the flag moves
 * away from the fragment, unless the bonds of the file already have that
 * length.
 */
export function resetMolfileStereoFlagPositions(struct: Struct): void {
  struct.frags.forEach((fragment) => {
    if (fragment) {
      fragment.stereoFlagPosition = undefined;
    }
  });
}
