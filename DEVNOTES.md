## Prerequisites

- Stable [Node.js](https://nodejs.org) version >= 24.20.0
- Stable [npm](https://npmjs.com) version >= 7

# NOTES

The project switched from using yarn to using npm for managing packages.
If you want to convert your current codebase from yarn to npm you can follow the instructions below.

Remove current node_modules from all directories:

```
rm -rf node_modules
rm -rf ./packages/ketcher-core/node_modules
rm -rf ./packages/ketcher-react/node_modules
rm -rf ./packages/ketcher-standalone/node_modules
rm -rf ./packages/ketcher-macromolecules/node_modules
rm -rf ./example/node_modules
rm -rf ./demo/node_modules
```

Remove yarn.lock:

```
rm yarn.lock
```

Install all packages with npm:

```
npm install
```

_NOTE!_ this command should only be run from root directory

Build the project:

```
npm run build
```

### Dependency patches

The root `postinstall` applies dependency patches with
`patch-package --error-on-fail`, and `prepare` installs Git hooks. Keep install
scripts enabled so that dependency patches are applied; an incompatible patch
fails the installation rather than silently losing a fix.

`patches/miew+0.13.0.patch` fixes rendering of aromatic bonds outside fully
aromatic rings in the Miew 3D viewer (#12382). It patches both the ES module and
CommonJS/UMD entry points without changing bond types or orders. The root pins
`miew` to `0.13.0` so the transitive dependency of `miew-react` resolves to the
patched copy. The patch applies to this workspace, not to independent consumers
installing the published Ketcher packages.

After updating Miew, check whether the upstream version includes the fix. Remove
the patch and root pin if it does; otherwise port and regenerate the patch with
`npx patch-package miew`. Run the bundle-level regression tests:

```sh
node --test scripts/miew-aromatic-bonds.test.mjs
```

## Build instructions

The latest version of Ketcher has been splitted into two packages: component library (see /packages/ketcher-react folder) and React ready-to-run application (see /example folder).

### Create production build

To create production build of ready-to-run application execute the following command from root directory:

```sh
npm install
npm run build
```

The following parameters are used by default:

```sh
API_PATH='/v2'
PUBLIC_URL='./'
```

If you want to change these parameters you can build application by using the following command:

```sh
npx cross-env API_PATH='{your_api_path_here}' PUBLIC_URL='{your_public_url_here}' npm run build
```

To serve results of build locally run the following command from root directory:

```sh
npm run serve:remote
  or
npm run serve:standalone
  or
npm run serve
```

### Development

The latest version of Ketcher is based on npm workspaces. So before starting development it is necessary to run the following command from root directory:

```sh
npm install
```

Then start a Vite dev server in example:

```sh
cd example

# Standalone
npm run dev:standalone

# Or remote
npm run dev:remote
```

**NB!** Vite is used for both development and production builds. The dev server
serves the workspace sources directly, while a production build goes through
Rolldown with aggressive code splitting, so behaviour can still differ between
the two. Before opening a PR, check your change against a production build as
well (see [Verifying a production build](#verifying-a-production-build) below).

To develop against the libraries with rebuilds on change, start them separately.
ketcher-core must be started first.

#### Build ketcher-core package

```sh
cd packages/ketcher-core
npm start
```

#### Build ketcher-react package

```sh
cd packages/ketcher-react
npm start
```

#### Build ketcher-standalone package

```sh
cd packages/ketcher-standalone
npm start
```

#### Build example application

```sh
cd example
npm run dev:standalone
  or
npm run dev:remote
```

#### Verifying a production build

`start:standalone` and `start:remote` are aliases of the `dev:*` scripts above,
so they run the same dev server. To exercise the production output - minified,
Rolldown-split and served as static files - build it and serve it:

```sh
cd example

# Standalone, served on http://127.0.0.1:4002
npm run build:standalone
npm run serve:standalone

# Or remote, served on http://127.0.0.1:4001
npm run build:remote
npm run serve:remote
```

## Indigo service

Ketcher uses Indigo Service for server operations.
You may pass it as a property while Editor component is used or just add api_path query parameter:

```sh
<Editor staticResourcesUrl={process.env.PUBLIC_URL} apiPath={insert link to Indigo service here} />
  or
http://127.0.0.1:5173/?api_path={insert link to Indigo service here}
```

You can find the instruction for service installation
[here](https://lifescience.opensource.epam.com/indigo/service/index.html).

## Additional commands

### Start unit tests

```sh
npm run test:unit
  or
npm run test:watch
```

### Start prettier

```sh
prettier
  or
prettier:write
```

### Start eslint

```sh
test:lint
```

### Start stylelint

```sh
npm run stylelint
  or
npm run stylelint:fix
```

### Start all tests and formatting

```sh
npm test
```

### Git hooks

`npm install` sets up the hooks with husky. They check only the files you change:

- `pre-commit` runs lint-staged on the staged files: Prettier, ESLint, and stylelint (`.lintstagedrc.json`).
- `pre-push` runs the Vitest tests related to the files your branch changes against `origin/master`, one run per package (`lint-staged.pre-push.mjs`).

A new git worktree gets the hooks when you run `npm install` or `npx husky` in it.

## Simple server

Place this docker-compose.yml file at the root of your repository

```sh
version: '3'
services:
  nginx:
    image: nginx:1.17.10-alpine
    ports:
      - 8080:80
    volumes:
      - ./nginx:/etc/nginx/conf.d:ro
      - ./ketcher:/srv/www:ro
    links:
      - indigo_service
    depends_on:
      - indigo_service

  indigo_service:
    image: epmlsop/indigo_service
    environment:
      - PYTHONPATH=${INDIGO_SERVICE_PYTHONPATH:-/srv/indigo-python}
      - INDIGO_UWSGI_RUN_PARAMETERS=--plugin python3 --py-autoreload=1
      - PYTHONDONTWRITEBYTECODE=1
    ports:
      - 8002:8002
    command: supervisord -n
```

Copy Ketcher files under ketcher/ folder
Add this file under nginx/defaut.conf

```sh
server {
  listen 80;
  keepalive_timeout 5;

  # The following configuration are related to the indigo service
  # see here https://lifescience.opensource.epam.com/indigo/service/index.html
  location / {
    root /srv/www;
    index ketcher.html;
    try_files $uri $uri/ @indigoservice;
  }

  location @indigoservice {
    # Should be set 'always' to transfer our lovely HTTP500 errors
    # Headers could be also set by Flasgger in service/config.py
    add_header 'Access-Control-Allow-Origin' '*' always;
    add_header 'Access-Control-Allow-Methods' 'POST, GET, PUT, DELETE, OPTIONS' always;
    add_header 'Access-Control-Allow-Headers' 'Accept, Content-Type' always;
    add_header 'Access-Control-Max-Age' '86400' always;
    include uwsgi_params;
    uwsgi_pass indigo_service:8002;
  }
}
```

Run

```sh
docker-compose up -d
```

Service with Ketcher will be run under localhost:8080/ketcher.html

## Custom Buttons

Custom buttons enable developers who embed Ketcher into their applications to extend its functionality by implementing custom workflows using existing Ketcher APIs. To add custom buttons to the Ketcher top toolbar, follow these steps:

1. **Provide an Array of Custom Buttons to the Editor Component**

   Pass an array of custom buttons to the `<Editor>` component using the `customButtons` prop:

    ```jsx
    <Editor customButtons={array_of_custom_buttons_here} />
    ```

   Each custom button should follow this schema:

    ```ts
    {
      id: string,       // unique identifier of the button
      title: string,    // optional button tooltip
      imageLink: string // absolute link to the image icon
    }
    ```

   Once added, all the buttons will appear on the top toolbar.

2. **Subscribe to the `'CUSTOM_BUTTON_PRESSED'` Event on the Ketcher Bus**

   Subscribe to the event using the following code:

    ```js
    ketcher.eventBus.on('CUSTOM_BUTTON_PRESSED', (id: string) => {
      // Your custom logic here
    });
    ```

   This function receives a single parameter, `id`, which is the identifier of the pressed button. The function is invoked each time a user presses one of the custom buttons. It is up to the developer to use Ketcher APIs to implement the custom workflow logic.

### Limitations

Currently, custom buttons have a slightly different visual appearance compared to native buttons. Since images are used via links, it is not possible to change the color of the icons based on user actions like hovering.
