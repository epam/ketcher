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

// HTML pages and static files, generated the same way for every alternative
// bundler so that only the bundling itself differs between them. The
// templates are example/public/*.html, the same files the Vite build uses.

import { copyFileSync, cpSync, mkdirSync, readFileSync } from 'node:fs';
import { basename, dirname, resolve } from 'node:path';
import {
  EXAMPLE_PUBLIC,
  EXAMPLE_SERVE_CONFIG,
  PACKAGES_ROOT,
} from './paths.mjs';
import { PAGES } from './pages.mjs';
import { PUBLIC_PATH, PUBLIC_URL } from './env.mjs';

const KETCHER_VERSION = JSON.parse(
  readFileSync(resolve(PACKAGES_ROOT, 'ketcher-react/package.json'), 'utf8'),
).version;

// Same tag the Vite build injects (example/vite.config.js, globalHtmlTags).
// HACK: https://github.com/bevacqua/dragula/issues/602#issuecomment-1109840139
const GLOBAL_SHIM = '<script>var global = global || window</script>';

const TEMPLATE_FILE_NAMES = new Set(PAGES.map((page) => page.fileName));

/**
 * Renders one page template.
 *
 * @param {object} options
 * @param {string} options.template absolute path of the example/public template
 * @param {string} options.bundlerLabel shown in the page title, e.g. "Rollup"
 * @param {string[]} options.styles stylesheet URLs, in order
 * @param {{ src: string, module: boolean }[]} options.scripts script URLs, in order
 */
export const renderPage = ({ template, bundlerLabel, styles, scripts }) => {
  const headTags = styles
    .map((href) => `    <link rel="stylesheet" href="${href}" />`)
    .join('\n');
  const bodyTags = [
    `    ${GLOBAL_SHIM}`,
    ...scripts.map(({ src, module }) =>
      module
        ? `    <script type="module" src="${src}"></script>`
        : `    <script defer src="${src}"></script>`,
    ),
  ].join('\n');

  return (
    readFileSync(template, 'utf8')
      // Vite resolves these public-file links against its `base`, so an empty
      // PUBLIC_URL still produces root-relative URLs such as /favicon.ico.
      .replaceAll('%PUBLIC_URL%/', PUBLIC_PATH)
      .replaceAll('%PUBLIC_URL%', PUBLIC_URL)
      .replaceAll('@@version', `${KETCHER_VERSION} (${bundlerLabel})`)
      .replace('</head>', `${headTags}\n  </head>`)
      .replace('</body>', `${bodyTags}\n  </body>`)
  );
};

/**
 * Copies example/public (except the page templates, which are rendered) and
 * example/serve.json into the output directory, as the Vite build does with
 * its public directory and CopyServeConfigPlugin.
 */
export const copyStaticFiles = (outDir) => {
  mkdirSync(outDir, { recursive: true });
  cpSync(EXAMPLE_PUBLIC, outDir, {
    recursive: true,
    filter: (source) =>
      !(
        dirname(source) === EXAMPLE_PUBLIC &&
        TEMPLATE_FILE_NAMES.has(basename(source))
      ),
  });
  copyFileSync(EXAMPLE_SERVE_CONFIG, resolve(outDir, 'serve.json'));
};
