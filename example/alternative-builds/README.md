# Alternative builds of the example application

**Vite is Ketcher's official build system.** The example application is built with
[`example/vite.config.js`](../vite.config.js) (`npm run build` from the repository root). Nothing
in this folder is part of that build, and none of these commands run in the normal build pipeline.

This folder shows that the same example application also builds with other bundlers. It
answers [#7977](https://github.com/epam/ketcher/issues/7977):

| Build                 | Bundler           | TypeScript/JSX compiler      | JS minifier | Config                                                     | Output                |
| --------------------- | ----------------- | ---------------------------- | ----------- | ---------------------------------------------------------- | --------------------- |
| **Vite (official)**   | Vite 8 (Rolldown) | Vite (built in)              | Vite        | [`../vite.config.js`](../vite.config.js)                   | `example/dist/<mode>` |
| Rollup (alternative)  | Rollup 4          | `@rollup/plugin-typescript`  | Terser      | [`rollup/rollup.config.mjs`](rollup/rollup.config.mjs)     | `dist/rollup`         |
| Webpack (alternative) | webpack 5         | `ts-loader` (transpile only) | Terser      | [`webpack/webpack.config.mjs`](webpack/webpack.config.mjs) | `dist/webpack`        |
| SWC (alternative)     | **webpack 5**     | **SWC** (`swc-loader`)       | **SWC**     | [`swc/webpack.config.mjs`](swc/webpack.config.mjs)         | `dist/swc`            |
| Rspack (alternative)  | Rspack 2          | SWC (`builtin:swc-loader`)   | SWC         | [`rspack/rspack.config.mjs`](rspack/rspack.config.mjs)     | `dist/rspack`         |
| Next.js (alternative) | Turbopack         | Next.js (SWC)                | Next.js     | [`nextjs/next.config.mjs`](nextjs/next.config.mjs)         | `dist/nextjs`         |

Every build bundles the **same, unchanged** `example/src` and copies `example/public` and
`example/serve.json`. The bundler builds render the page templates (`example/public/*.html`); the
Next.js build renders its pages from [`nextjs/app`](nextjs/app) instead. No application code is
duplicated.

The [`Alternative builds`](../../.github/workflows/alternative-builds.yml) workflow checks every
approach on every pull request to `master` and `release/**`. Each runs as its own job,
`Build and smoke (<bundler>)`.

## SWC: a compiler, not a bundler

SWC compiles **one file at a time**: it turns TypeScript and JSX into JavaScript and can minify
JavaScript. A production build of this application needs more than that, and SWC alone does none
of it:

- resolve `node_modules` and the `ketcher-*` packages, and link the modules into bundles;
- split the dynamic `import()` of `ketcher-macromolecules` and Miew into chunks;
- extract the CSS;
- emit the Indigo worker and its `.wasm` file, which `ketcher-standalone/dist/binaryWasm` loads with
  `new URL(..., import.meta.url)`;
- write the HTML pages.

SWC's own bundler (`spack`/swcpack) is deprecated and not maintained. So the SWC build uses
**webpack as the bundler**, and SWC does all the JavaScript processing:

| Step                                                  | Done by                                                        |
| ----------------------------------------------------- | -------------------------------------------------------------- |
| TypeScript + JSX → JavaScript                         | SWC: `swc-loader`, options in [`swc/.swcrc`](swc/.swcrc)       |
| Minification of every emitted chunk                   | SWC: `TerserPlugin.swcMinify`                                  |
| Module resolution, chunks, CSS, worker, `.wasm`, HTML | webpack ([`shared/webpack.base.mjs`](shared/webpack.base.mjs)) |

The SWC and Webpack builds use the same bundling. They differ only in the compiler and the
minifier.

[Rspack](https://rspack.dev) does the same in one tool: it takes webpack's configuration and has SWC
built in. The Rspack build reuses [`shared/webpack.base.mjs`](shared/webpack.base.mjs) with Rspack's
own plugins: `builtin:swc-loader` with the options in [`swc/.swcrc`](swc/.swcrc), and
`SwcJsMinimizerRspackPlugin`. It emits the Indigo worker and `.wasm` without plugins, as webpack
does.

## Next.js with Turbopack

The Next.js build shows Ketcher in a Next.js 16 application. `next build` bundles with Turbopack by
default since Next.js 16. [`nextjs/build.mjs`](nextjs/build.mjs) runs the preflight checks, runs
`next build`, then copies `example/public` and `example/serve.json` into the output.

- **Static export.** `output: 'export'` writes one HTML file per route in
  [`nextjs/app`](nextjs/app): `index.html`, `popup.html`, `duo.html`, `closable.html`. They are
  served and smoke-tested like the other builds.
- **Client only.** Each page loads its component from `example/src` with
  `next/dynamic` and `ssr: false`, so Next.js prerenders only the `Loading...` fallback and the
  editor mounts in the browser. Rendering Ketcher on the server fails the build: on the server
  `paper` (a dependency of `ketcher-core` and `ketcher-react`) loads its Node build, which requires
  `jsdom`. Server rendering is checked by [`example-ssr`](../../example-ssr), which marks `paper` as
  a server external package and uses the default `ketcher-standalone` entry. This build uses
  `ketcher-standalone/dist/binaryWasm`, whose worker and `.wasm` Turbopack emits as separate files.
- **Turbopack root.** `turbopack.root` is the repository root: Turbopack resolves no file outside
  its root, and `example/src`, `packages/*/dist` and the root `node_modules` are all outside
  `nextjs/`.
- **`ketcher-core` alias.** Turbopack applies the `paths` of the nearest `tsconfig.json` to every
  file, including files in `packages/*/dist`. `packages/ketcher-react/tsconfig.json` maps
  `ketcher-core` to its sources, so the config aliases `ketcher-core` back to its `dist/`. Only this
  monorepo needs the alias: the published packages contain no `tsconfig.json`.
- **`process.env`.** Next.js inlines the values from [`shared/env.mjs`](shared/env.mjs) through
  its `env` option, and sets `NODE_ENV` itself.

## How the builds consume Ketcher

The official Vite build compiles the four packages from **source**, through aliases. The alternative
builds bundle the packages' **built `dist/` output**, the same way a downstream application uses the
published packages. So they need no Less, SVG, raw-text or path-alias setup; the package builds
already did that.

Each build bundler handles the following:

| Input                                                                                                                           | Rollup                                                                                                              | Webpack / SWC / Rspack                                                      |
| ------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------- |
| `example/src` TypeScript/TSX                                                                                                    | `@rollup/plugin-typescript`                                                                                         | `ts-loader` / `swc-loader` / `builtin:swc-loader`                           |
| CommonJS dependencies, and the guarded `require("raphael")` in `ketcher-core`'s ESM output                                      | `@rollup/plugin-commonjs` (`transformMixedEsModules`)                                                               | native                                                                      |
| Plain CSS (`ketcher-react/dist/index.css`, `ketcher-macromolecules/dist/index.css`, `react-contexify`, `example/src/index.css`) | [`rollup/css-extract-plugin.mjs`](rollup/css-extract-plugin.mjs): PostCSS + `postcss-import`, extracted to one file | `css-loader` + `mini-css-extract-plugin` (Rspack: `CssExtractRspackPlugin`) |
| Dynamic `import()`                                                                                                              | native code splitting (ES modules)                                                                                  | native chunks                                                               |
| Indigo worker + `.wasm`                                                                                                         | [`rollup/indigo-assets-plugin.mjs`](rollup/indigo-assets-plugin.mjs)                                                | native (worker chunk + asset module)                                        |
| `process.env.*` in `example/src`                                                                                                | `@rollup/plugin-replace`                                                                                            | `DefinePlugin`                                                              |
| HTML pages, `example/public`, `serve.json`                                                                                      | [`shared/html.mjs`](shared/html.mjs)                                                                                | [`shared/html.mjs`](shared/html.mjs)                                        |

The `process.env` values are the ones the official Vite production build uses
([`shared/env.mjs`](shared/env.mjs)):

- `MODE` is `standalone` by default. `MODE=remote` builds remote mode, which CI does not check
  because it needs an Indigo service.
- `PUBLIC_URL` and `REACT_APP_API_PATH` come from the shell.

### Dependencies

This folder is an **isolated npm project**. It has its own `package.json` and `package-lock.json`
and is **not** an npm workspace. Its `node_modules` holds bundler tooling only, pinned to exact
versions. React, React DOM, the `ketcher-*` packages and every other runtime dependency come from
the **repository root** install:

- `example/src` resolves `example/node_modules`, then the root `node_modules`.
- The packages' `dist/` files resolve from their real paths: `packages/<name>/node_modules`, then
  the root `node_modules`.

This folder's `node_modules` is not on either path. [`shared/preflight.mjs`](shared/preflight.mjs)
runs before every build. It fails the build if the packages are not built, or if `react` or
`react-dom` resolve to more than one copy or to anywhere but the root `node_modules`. A second React
copy would break the editor at runtime with "Invalid hook call".

`next` lists `react` and `react-dom` as peer dependencies, and npm 7 and newer install missing peers.
This folder's [`.npmrc`](.npmrc) sets `legacy-peer-deps=true`, so `npm ci` installs no React here
and Next.js uses the root copy.

`typescript` and `postcss` are pinned to the root's versions. `typescript` is a peer dependency of
`ts-loader` and `@rollup/plugin-typescript`; without the pin npm would install its latest version here.
`postcss` is used directly by the Rollup CSS plugin and is a peer dependency of `postcss-import`;
`css-loader` shares the same single copy.

**Dependency updates are manual.** The repository's
[`.github/dependabot.yml`](../../.github/dependabot.yml) has a single entry, for `github-actions`.
It has no `npm` entry, so Dependabot opens no version-update pull requests for **any** npm lockfile
in the repository: neither the root `package-lock.json` nor this folder's. Automated updates for
this folder would need a new `package-ecosystem: npm` entry with `directory: /example/alternative-builds`.

Security alerts are separate from that file. If Dependabot alerts are enabled in the repository
settings, GitHub's dependency graph scans every `package-lock.json` in the repository, this one
included. To check this folder by hand, run `npm audit` in it. CI's `npm audit` step in `ci.yml`
covers the root lockfile only.

## Running

From the repository root:

```sh
npm ci                                  # root install: React, ketcher-* links, serve, Playwright
npm run build:packages                  # the alternative builds consume packages/*/dist

npm ci --prefix example/alternative-builds          # bundler tooling only
npm run build:rollup  --prefix example/alternative-builds
npm run build:webpack --prefix example/alternative-builds
npm run build:swc     --prefix example/alternative-builds
npm run build:rspack  --prefix example/alternative-builds
npm run build:nextjs  --prefix example/alternative-builds
```

To open a build locally, run `npm run serve:rollup --prefix example/alternative-builds`. That serves
on `127.0.0.1:4011`; `serve:webpack` uses 4012, `serve:swc` 4013, `serve:rspack` 4014 and
`serve:nextjs` 4015. Each output folder contains the
example's `serve.json`, so `serve` applies the same rewrites as for the Vite build.

### Browser smoke test

[`ketcher-autotests/playwright.build-smoke.config.ts`](../../ketcher-autotests/playwright.build-smoke.config.ts)
serves the build named by `BUILD_DIR` (relative to the repository root) on port 4010, or
`SMOKE_PORT`. It runs
[`ketcher-autotests/build-smoke/`](../../ketcher-autotests/build-smoke/) in Chromium. The test
checks these things:

- Ketcher initializes and the editor canvas is visible, with no uncaught page errors.
- Kekulé benzene, after **Aromatize**, has the SMILES `c1ccccc1`. That operation runs in Indigo
  inside the WebAssembly worker.
- The worker starts.
- The `.wasm` file is served with HTTP 200 and `application/wasm`.
- Indigo in the worker renders benzene to PNG and to SVG.
- The `popup` page starts Ketcher inside a dialog.
- The `duo` page starts two editors, and each one reaches Indigo.
- The `closable` page mounts Ketcher with a molecule, unmounts it, and mounts it again with Indigo
  working.

```sh
cd ketcher-autotests
npx playwright install chromium
BUILD_DIR=example/alternative-builds/dist/rollup npx playwright test -c playwright.build-smoke.config.ts
BUILD_DIR=example/dist/standalone npx playwright test -c playwright.build-smoke.config.ts   # Vite
```

## Known differences from the Vite build

- **CSS order.** The packages' stylesheets come from their `dist/index.css`, so the cascade follows
  each package's compiled file, as for any downstream consumer. The Vite build follows the source
  module graph instead. Webpack reports a `mini-css-extract-plugin` "Conflicting order" warning
  between `react-contexify` and `ketcher-react` CSS: in the `duo` page's chunks the two stylesheets
  cannot keep the order the other pages give them. The warning is left visible on purpose. The
  Rollup build writes one stylesheet: statically imported CSS first, in import order, then the CSS
  of dynamically imported chunks (`ketcher-macromolecules/dist/index.css`). That is the order in
  which Vite and webpack apply them.
- **CSS is not minified** in the Rollup, Webpack, SWC and Rspack builds. No CSS minifier is added
  as a dependency: the webpack builds have none, and the Rollup build's own CSS plugin only inlines
  `@import`s. Next.js minifies CSS itself.
- **Turbopack warning.** Turbopack warns `Module not found: Can't resolve '.'` for
  `new URL(".", _scriptName)` in the Emscripten-generated Indigo worker. That line computes the
  worker's own directory at runtime and refers to no file, so the warning is left as it is.
- **Chunking.** Only the Vite build sets chunk groups and size limits. The alternatives use their
  bundlers' default splitting.
- **ketcher-core's `__require` helper.** `ketcher-core`'s published `dist/` contains Rolldown's
  `__require` runtime helper, which is exported but never called. Webpack warns that it cannot
  analyse it. The webpack configs ignore only that exact warning in that one module
  ([`shared/webpack.base.mjs`](shared/webpack.base.mjs)).
- **Template literals in SWC output.** SWC's minifier keeps template-literal contents as they are
  written, so the embedded `monomers.ket` data keeps its line breaks. Terser escapes them.

## Adding or changing a page

[`shared/pages.mjs`](shared/pages.mjs) lists the four pages (`index`, `popup`, `duo`, `closable`).
The list mirrors `htmlPages` in `example/vite.config.js`. Change both together. The Next.js build
has one route per page in [`nextjs/app`](nextjs/app): add or remove it there too.
