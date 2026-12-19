# ketcher-standalone

> Self-contained Ketcher bundle: ships Indigo WASM and requires no backend server.

## Responsibility

Provides a `StandaloneStructService` implementation that runs the Indigo cheminformatics engine entirely in the browser via WebAssembly. This enables Ketcher to work offline without a backend HTTP service.

## Public Interfaces

- Default export from `src/index.ts` — factory function (or provider) that creates a standalone-configured `Ketcher` instance
- `StandaloneStructService` (internal) — implementation of `StructService` from `ketcher-core`

## Internal Structure

| Path                                                                            | Purpose                                                                           |
| ------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| `src/index.ts`                                                                  | Entry: re-exports infrastructure/services                                         |
| `src/infrastructure/services/index.ts`                                          | Exports `StandaloneStructService(Provider)`                                       |
| `src/infrastructure/services/struct/standaloneStructService.ts`                 | HTTP-free `StructService` impl; imports worker via `_indigo-worker-import-alias_` |
| `src/infrastructure/services/struct/standaloneStructServiceProvider.ts`         | `StructServiceProvider` (mode: `'standalone'`)                                    |
| `src/infrastructure/services/struct/indigoWorker.ts`                            | Web worker; imports Indigo via `_indigo-ketcher-import-alias_`                    |
| `src/infrastructure/services/struct/indigoWorker.types.ts`                      | Command / message types                                                           |
| `src/infrastructure/services/struct/constants.ts`                               | Init event names (render vs no-render)                                            |
| `src/infrastructure/services/struct/indigoWorkerImports/useViteInlineWorker.ts` | Blob-inlined worker strategy (CJS-capable)                                        |
| `src/infrastructure/services/struct/indigoWorkerImports/useNativeWorkerUrl.ts`  | Separate-chunk worker strategy (ESM only)                                         |

Build config lives at package root: `vite.config.mjs` (six-variant config),
`scripts/build.mjs` (one-process variant orchestration), `tsconfig.build.json`
(declaration emit), and `package.json` (`build`/`start` scripts + `exports` map).

## How It Works

1. On import, loads the Indigo WASM binary (compiled from C++ Indigo toolkit).
2. Registers a `StandaloneStructService` that satisfies the `StructService` interface.
3. All format conversions, aromatize/dearomatize, layout, calculate, check operations are performed locally in WASM — no HTTP requests.

## Build Setup

The package is built with **Vite 8** (`vite.config.mjs`). The `build` script calls
`scripts/build.mjs`, which invokes Vite's programmatic build API sequentially for all six variants
in one Node process. The script selects each variant through two environment variables:

- `INDIGO_MODULE_NAME` — selects which entry from `VARIANTS` to build (defaults to `base64`).
- `SEPARATE_INDIGO_RENDER` — inlined via Vite's `define` into `process.env.SEPARATE_INDIGO_RENDER`; when `true` the render module is loaded separately (the "NoRender" variants).

Every variant shares one config and differs only in **output dir/format**, which
**indigo-ketcher package** it aliases, and **how the Indigo worker is loaded**. Declarations are
emitted once by `tsc -p tsconfig.build.json` and copied into all six output directories.

### Two Alias Seams

The config swaps two placeholder imports per build via Vite's `resolve.alias`:

- `_indigo-ketcher-import-alias_` (used in `indigoWorker.ts`) → resolved to one of the `indigo-ketcher` sub-packages: `indigo-ketcher`, `indigo-ketcher/binaryWasm`, `indigo-ketcher/jsNoRender`, or `indigo-ketcher/binaryWasmNoRender`.
- `_indigo-worker-import-alias_` (used in `standaloneStructService.ts`) → resolved to one of two worker-loading strategies in `src/.../indigoWorkerImports/`:
  - `useViteInlineWorker.ts` — imports the worker with Vite's `?worker&inline`, embedding it as a Blob. **Can** produce CJS output.
  - `useNativeWorkerUrl.ts` — uses `new Worker(new URL(...), { type: 'module' })`, which Vite emits as a separate chunk. **Cannot** produce CJS output (ESM-only).

  Both shims are named for the mechanism they use, not for a plugin. `_indigo-worker-import-alias_` must stay an ambient declaration (`indigoWorkerAlias.d.ts`) — mapping it to a concrete file through tsconfig `paths` makes TypeScript resolve it too, silently overriding the build-time alias and forcing every variant onto the same shim.

### The Six Build Types

| `INDIGO_MODULE_NAME`     | `SEPARATE_INDIGO_RENDER` | Output dir                | Format | indigo-ketcher alias                | Worker loader                            | WASM delivery                                   |
| ------------------------ | ------------------------ | ------------------------- | ------ | ----------------------------------- | ---------------------------------------- | ----------------------------------------------- |
| `base64` (default)       | —                        | `dist`                    | ESM    | `indigo-ketcher`                    | `useViteInlineWorker` (`?worker&inline`) | WASM inlined as base64                          |
| `base64Cjs`              | —                        | `dist/cjs`                | CJS    | `indigo-ketcher`                    | `useViteInlineWorker`                    | WASM inlined as base64                          |
| `wasm`                   | —                        | `dist/binaryWasm`         | ESM    | `indigo-ketcher/binaryWasm`         | `useNativeWorkerUrl`                     | separate `.wasm` emitted as a build asset       |
| `base64WithoutRender`    | `true`                   | `dist/jsNoRender`         | ESM    | `indigo-ketcher/jsNoRender`         | `useViteInlineWorker`                    | WASM inlined as base64, render module split out |
| `base64WithoutRenderCjs` | `true`                   | `dist/cjs/jsNoRender`     | CJS    | `indigo-ketcher/jsNoRender`         | `useViteInlineWorker`                    | WASM inlined as base64, render module split out |
| `wasmWithoutRender`      | `true`                   | `dist/binaryWasmNoRender` | ESM    | `indigo-ketcher/binaryWasmNoRender` | `useNativeWorkerUrl`                     | separate `.wasm` asset, render module split out |

Two dimensions drive these six variants:

1. **WASM delivery** — _base64_ (WASM inlined into the JS bundle, larger JS but no extra fetch) vs _binaryWasm_ (separate `.wasm` fetched at runtime).
2. **Render bundling** — _default_ (Indigo render bundled in) vs _NoRender_ (`SEPARATE_INDIGO_RENDER=true`, the Indigo render engine is loaded separately to shrink the initial bundle). The NoRender path emits `STRUCT_SERVICE_NO_RENDER_INITIALIZED_EVENT` instead of `STRUCT_SERVICE_INITIALIZED_EVENT` on init (see `standaloneStructService.ts`).

CJS output only exists for the base64 variants: the binaryWasm ones load their worker with `new Worker(new URL(..., import.meta.url))`, which has no CJS equivalent.

### Build gotchas

Each of these has a regression behind it. The `build-variants.mjs` and `vite.config.mjs` comments hold the detail.

- `build.lib` is required. Without it Vite builds an app and tree-shakes the whole public API away.
- `base: './'` is required. The bundles are consumed from `node_modules`, so the default `/` would emit `/assets/...` worker and `.wasm` URLs that resolve only from a site root.
- The worker plugin is registered under `worker.plugins`, not `plugins`: Vite bundles workers through a separate pipeline, and the Indigo import lives entirely inside the worker graph.
- The binaryWasm variants must ship a real `.wasm` file. In library mode Vite inlines every asset it rewrites, so `noInlineWasmPlugin` tags the Indigo glue's `new URL('<name>.wasm', import.meta.url)` with `?no-inline`. Each binaryWasm variant then ships `assets/indigoWorker.js` and one `assets/indigo-ketcher[-norender]-<version>.wasm`.
- Rolldown emits the worker and `.wasm` references as a computed `new URL(new URL(...).href, ...)`. Consumer bundlers (webpack 5, Vite) recognise only the literal form and otherwise drop the file, which 404s at runtime. `literalWorkerUrlPlugin` rewrites them to the literal form and fails the build when it finds zero worker or zero `.wasm` references; that means Rolldown changed its output shape, or Vite re-inlined the `.wasm` (~16 MB).
- The base64 variants embed the worker as a Blob, so `dropInlineWorkerMapsPlugin` removes worker source maps that would resolve against a `blob:` URL.
- `scripts/build.mjs` changes directory to the package root because Rolldown writes cwd-relative paths into `//#region` comments, and `dist` must not depend on the caller's cwd.
- Declarations are copied into every variant directory because TypeScript with `moduleResolution: node10` ignores `exports` and resolves `ketcher-standalone/dist/binaryWasm` by path.

### Package Entry Points (`package.json` `exports`)

- `.` → `dist/main.js` (ESM) / `dist/cjs/main.js` (CJS) — the default base64 build.
- `./dist/binaryWasm` → `dist/binaryWasm/main.js` (ESM only), through `import` and through `default`, so a bundler's `require()` reaches the same ESM file.
- `./dist/jsNoRender` → `dist/jsNoRender/main.js` (ESM) / `dist/cjs/jsNoRender/main.js` (CJS).
- `./dist/binaryWasmNoRender` → `dist/binaryWasmNoRender/main.js` (ESM only), through `import` and through `default`, as for `./dist/binaryWasm`.

### Dev Workflow

- `npm run build` — production; runs all six variants sequentially (`NODE_ENV=production`, no source maps).
- `npm run start` — development watch mode; builds only the default `base64` variant (`NODE_ENV=development`) and runs `tsc --watch --noEmit` alongside Vite.

## Dependencies

- `ketcher-core` (StructService interface)
- Indigo WASM (bundled binary)

## Dependents

- End-user applications that need offline/standalone operation
- `example/` (uses standalone for the demo build)

## Assumptions & Constraints

- When using standalone mode, the `StructService.convert()` and similar calls are synchronous in the Indigo WASM sense but are wrapped in Promises to match the `StructService` async interface.
- Each `StandaloneStructService` owns one Indigo worker: `getIndigoWorker()` in both worker shims returns a new worker on every call, and `destroy()` terminates only the service's own worker. Do not cache the worker in a shim. The service reads worker replies through one `onmessage` slot, so two services on one worker lose each other's replies (the first fails with `info operation timeout after 30000ms`), and `destroy()` of one stops the other. Two editors on one page, or React `StrictMode`, create two services. Each service therefore loads its own Indigo WASM. The worker lives until `destroy()` terminates it, and `destroy()` also cancels the timers of calls still waiting for a reply, so a destroyed service never rejects a call later. A pending call of a destroyed service stays unsettled.
- Concurrent `convert` calls carry per-service request IDs through the worker; each response and timeout belongs to exactly one call, even when inputs match. Other commands are routed by command type.
- WASM binary size is significant. Choose a build variant accordingly: base64 variants inline the WASM (no extra fetch, larger JS); binaryWasm variants ship a separate `.wasm`. NoRender variants reduce initial bundle size by splitting out the Indigo render engine.
- Adding/removing a build variant requires changes in two coordinated places: `VARIANTS` in `build-variants.mjs` (`scripts/build.mjs` iterates it) and the `exports` map in `package.json`.
