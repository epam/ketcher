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

// The four HTML pages of the example application. Mirrors `htmlPages` in
// example/vite.config.js (the official build): keep both lists in step when a
// page is added or removed.

import { resolve } from 'node:path';
import { EXAMPLE_PUBLIC, EXAMPLE_SRC } from './paths.mjs';

export const PAGES = [
  { name: 'index', entry: 'index.tsx', template: 'index.html' },
  { name: 'popup', entry: 'popupIndex.tsx', template: 'popup.html' },
  { name: 'duo', entry: 'duoIndex.tsx', template: 'duo.html' },
  { name: 'closable', entry: 'closableIndex.tsx', template: 'closable.html' },
].map((page) => ({
  ...page,
  entry: resolve(EXAMPLE_SRC, page.entry),
  template: resolve(EXAMPLE_PUBLIC, page.template),
  fileName: page.template,
}));

/** `{ index: '/abs/example/src/index.tsx', ... }` - the bundler entry map. */
export const ENTRIES = Object.fromEntries(
  PAGES.map((page) => [page.name, page.entry]),
);
