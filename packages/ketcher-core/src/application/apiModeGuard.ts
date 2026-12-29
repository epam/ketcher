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

import type { LayoutMode } from './editor';
import { provideEditorInstance } from './editor/editorSingleton';

/**
Throws `errorMessage` unless macromolecules mode is active and, when
`requiredLayoutModes` is given, the current layout mode is one of them.
Shared by every API call that is restricted to macromolecules mode or to a
subset of its layout modes, so each call's required mode(s) and
caller-facing message stay in one auditable place.
*/
export function assertApiModeAllowed(
  errorMessage: string,
  requiredLayoutModes?: readonly LayoutMode[],
): void {
  if (!globalThis.isPolymerEditorTurnedOn) {
    throw new Error(errorMessage);
  }

  if (!requiredLayoutModes || requiredLayoutModes.length === 0) {
    return;
  }

  const currentLayoutMode = provideEditorInstance()?.mode.modeName;
  if (!currentLayoutMode || !requiredLayoutModes.includes(currentLayoutMode)) {
    throw new Error(errorMessage);
  }
}
