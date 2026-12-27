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

// Extracts every imported stylesheet into one CSS file. Rollup has no CSS
// support of its own; this replaces rollup-plugin-postcss, which is no longer
// maintained and pulls in vulnerable dependencies (cssnano 5 -> svgo 2).
//
// The stylesheets are plain global CSS: the packages ship compiled
// dist/index.css files, so no CSS Modules, Less or url() rewriting is needed.
// Each one is run through PostCSS with postcss-import only, which inlines
// example/src/index.css's `@import '@csstools/normalize.css'`.
//
// The JavaScript side of a CSS import becomes an empty module. The HTML page
// links the single extracted file, so all CSS is applied up front.
//
// Order (the cascade): stylesheets imported statically come first, in import
// order (depth-first from each entry, in input order); stylesheets reached
// only through a dynamic import() follow, in the order those imports are
// found. That is the order in which Vite and webpack apply them, since a
// dynamically imported chunk's CSS loads with that chunk, after the initial
// CSS.
//
// The CSS is not minified: no dependency for that is added, and the webpack
// alternative builds do not minify CSS either.

import postcss from 'postcss';
import postcssImport from 'postcss-import';

const isStylesheet = (id) => /\.css$/i.test(id);

/**
 * @param {object} options
 * @param {string} options.fileName output path of the extracted stylesheet
 * @param {string[]} options.entryNames input names, in the order whose CSS
 *   comes first
 */
export const cssExtractPlugin = ({ fileName, entryNames }) => {
  const processor = postcss([postcssImport()]);
  const stylesheets = new Map();

  return {
    name: 'ketcher-css-extract',

    async transform(code, id) {
      if (!isStylesheet(id)) return null;

      const result = await processor.process(code, { from: id, map: false });
      for (const message of result.messages) {
        if (message.type === 'dependency') this.addWatchFile(message.file);
      }
      for (const warning of result.warnings()) {
        this.warn(`${id}: ${warning.toString()}`);
      }
      stylesheets.set(id, result.css);

      return { code: '', map: { mappings: '' } };
    },

    generateBundle(_options, bundle) {
      if (stylesheets.size === 0) return;

      const ordered = [];
      const seen = new Set();
      const dynamicImports = [];
      const visitStatic = (id) => {
        if (seen.has(id)) return;
        seen.add(id);
        if (stylesheets.has(id)) ordered.push(id);
        const info = this.getModuleInfo(id);
        if (!info) return;
        info.importedIds.forEach(visitStatic);
        dynamicImports.push(...info.dynamicallyImportedIds);
      };

      const entryChunks = Object.values(bundle)
        .filter((output) => output.type === 'chunk' && output.isEntry)
        .sort(
          (a, b) => entryNames.indexOf(a.name) - entryNames.indexOf(b.name),
        );
      for (const chunk of entryChunks) {
        visitStatic(chunk.facadeModuleId);
      }
      // A dynamically imported module can itself import dynamically, so the
      // list grows while it is walked; an array iterator reads the current
      // length on every step, so modules added during the walk are visited.
      for (const id of dynamicImports) {
        visitStatic(id);
      }

      const unreached = [...stylesheets.keys()].filter(
        (id) => !ordered.includes(id),
      );
      if (unreached.length > 0) {
        this.error(
          `Stylesheets not reachable from any entry: ${unreached.join(', ')}`,
        );
      }

      this.emitFile({
        type: 'asset',
        fileName,
        source: ordered.map((id) => stylesheets.get(id)).join('\n'),
      });
    },
  };
};
