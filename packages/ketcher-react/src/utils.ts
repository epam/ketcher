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

export const isTouchDevice =
  typeof globalThis.window !== 'undefined' &&
  ('ontouchstart' in globalThis || navigator.maxTouchPoints > 0);

/**
Determines the appropriate HTML element for fullscreen mode based on the current DOM structure.

Priority order:
1. Element with [data-ketcher-fullscreen-container] attribute (explicit user customization)
2. documentElement when the editor is inside a modal dialog (popup mode): the
   page goes fullscreen, as with F11, and the dialog keeps its size (#13063)
3. Parent of [data-ketcher-editor] element, when it is not body or html
   (#root in standalone mode, the host's container in embedded mode)
4. Fallback to #root or documentElement

@returns {HTMLElement} The element to be used for fullscreen mode
*/
export const getFullscreenElement = (): HTMLElement => {
  const ketcherRoot = document.querySelector(
    '.Ketcher-root, .Ketcher-polymer-editor-root',
  ) as HTMLElement;

  if (ketcherRoot) {
    const markedContainer = ketcherRoot.closest(
      '[data-ketcher-fullscreen-container]',
    );
    if (markedContainer) {
      return markedContainer as HTMLElement;
    }

    if (ketcherRoot.closest('dialog, [role="dialog"]')) {
      return document.documentElement;
    }

    const editorRoot = ketcherRoot.closest('[data-ketcher-editor]');
    if (editorRoot) {
      const editorParent = editorRoot.parentElement;

      if (
        editorParent &&
        editorParent !== document.body &&
        editorParent !== document.documentElement
      ) {
        return editorParent;
      }

      const rootElement = editorRoot.closest('#root');
      if (rootElement) {
        return rootElement as HTMLElement;
      }
    }

    const rootById = document.getElementById('root');
    if (rootById) {
      return rootById;
    }
  }

  return document.getElementById('root') || document.documentElement;
};
