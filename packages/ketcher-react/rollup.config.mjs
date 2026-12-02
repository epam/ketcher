import autoprefixer from 'autoprefixer';
import babel from '@rollup/plugin-babel';
import { execSync } from 'node:child_process';
import { createRequire } from 'node:module';
import cleanup from 'rollup-plugin-cleanup';
import commonjs from '@rollup/plugin-commonjs';
import copy from 'rollup-plugin-copy';
import del from 'rollup-plugin-delete';
import { config as loadEnv } from 'dotenv';
import json from '@rollup/plugin-json';
import nodeResolve from '@rollup/plugin-node-resolve';
import path from 'node:path';
import peerDepsExternal from 'rollup-plugin-peer-deps-external';
import { readFileSync } from 'node:fs';
import postcss from 'rollup-plugin-postcss';
import replace from '@rollup/plugin-replace';
import strip from '@rollup/plugin-strip';
import svgr from '@svgr/rollup';
import typescript from 'rollup-plugin-typescript2';
import { fileURLToPath } from 'node:url';
import { license } from '../../license-banner.mjs';
import { string } from 'rollup-plugin-string';

// Loads a repo-root .env file, if present, without overriding variables
// already set in the shell (dotenv's default: existing process.env values
// win). This lets a consumer set KETCHER_MULTI_LANGUAGE_BUILD=true in a
// local .env instead of exporting it before every build invocation — see
// packages/ketcher-react/src/locales/README.md for the full flag docs.
loadEnv({
  path: path.resolve(
    fileURLToPath(new URL('.', import.meta.url)),
    '../../.env',
  ),
});

const svgrPlugin = svgr.default ?? svgr;
const babelPlugin = babel.default ?? babel;
const nodeResolvePlugin = nodeResolve.default ?? nodeResolve;

// rollup-plugin-postcss resolves `less` relative to its own location, which
// picks up the hoisted less@4 at the repo root. less@4 returns the source map
// as the string "null" when sourceMap is enabled, and the plugin crashes on it.
// Load the less version declared by this package instead (resolved from this
// file's directory, so it gets packages/ketcher-react/node_modules/less).
const requireFromPackage = createRequire(import.meta.url);
const less = requireFromPackage('less');

const lessLoader = {
  name: 'less',
  test: /\.less$/,
  process({ code }) {
    return (async () => {
      const output = await less.render(code, {
        filename: this.id,
        sourceMap: this.sourceMap ? {} : undefined,
      });

      if (output.imports) {
        output.imports.forEach((dep) => this.dependencies.add(dep));
      }

      const map = output.map ? JSON.parse(output.map) : undefined;
      if (map?.sources) {
        map.sources = map.sources.map((source) =>
          path.relative(process.cwd(), source),
        );
      }

      return { code: output.css, map };
    })();
  },
};

const mode = {
  PRODUCTION: 'production',
  DEVELOPMENT: 'development',
};

const extensions = ['.js', '.jsx', '.ts', '.tsx'];
const isProduction = process.env.NODE_ENV === mode.PRODUCTION;
const includePattern = 'src/**/*';

const pkg = JSON.parse(
  readFileSync(new URL('./package.json', import.meta.url), 'utf8'),
);

const getTagName = () => {
  try {
    return execSync('git describe --tags --abbrev=0', { encoding: 'utf8' });
  } catch (error) {
    console.error(error);
    return 'master';
  }
};

export const valuesToReplace = {
  'process.env.NODE_ENV': JSON.stringify(
    isProduction ? mode.PRODUCTION : mode.DEVELOPMENT,
  ),
  'process.env.VERSION': JSON.stringify(pkg.version),
  'process.env.BUILD_DATE': JSON.stringify(
    new Date().toISOString().slice(0, 19),
  ),
  // TODO: add logic to init BUILD_NUMBER
  'process.env.BUILD_NUMBER': JSON.stringify(undefined),
  'process.env.HELP_LINK': JSON.stringify(getTagName()),
  'process.env.INDIGO_VERSION': JSON.stringify(
    process.env.INDIGO_VERSION || '',
  ),
  'process.env.INDIGO_MACHINE': JSON.stringify(
    process.env.INDIGO_MACHINE || '',
  ),
  'process.env.KETCHER_MULTI_LANGUAGE_BUILD': JSON.stringify(
    process.env.KETCHER_MULTI_LANGUAGE_BUILD === 'true' ? 'true' : 'false',
  ),
};

const config = {
  input: pkg.source,
  output: [
    {
      dir: 'dist/cjs',
      exports: 'named',
      format: 'cjs',
      banner: license,
    },
    {
      dir: 'dist',
      exports: 'named',
      format: 'es',
      banner: license,
    },
  ],
  plugins: [
    del({
      targets: 'dist/*',
      runOnce: true,
    }),
    postcss({
      plugins: [autoprefixer({ grid: 'autoplace' })],
      extract: 'index.css',
      minimize: isProduction,
      sourceMap: true,
      include: [includePattern, '../ketcher-macromolecules/dist/index.css'],
      loaders: [lessLoader],
    }),
    svgrPlugin({ include: includePattern }),
    peerDepsExternal({ includeDependencies: true }),
    nodeResolvePlugin({ extensions }),
    commonjs(),
    replace({
      include: includePattern,
      preventAssignment: true,
      values: valuesToReplace,
    }),
    json(),
    typescript({
      tsconfig: './tsconfig.build.json',
    }),
    babelPlugin({
      extensions,
      babelHelpers: 'runtime',
      include: includePattern,
    }),
    copy({
      targets: [{ src: 'src/style/*.svg', dest: 'dist' }],
    }),
    cleanup({
      extensions: extensions.map((ext) => ext.replace(/^\./, '')),
      comments: 'none',
      include: includePattern,
    }),
    ...(isProduction ? [strip({ include: includePattern })] : []),
    string({
      include: '**/*.sdf',
    }),
  ],
};

export default config;
