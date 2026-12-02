import { StrictMode, useEffect, useState } from 'react';
import { Editor } from 'ketcher-react';
import { Ketcher, StructServiceProvider } from 'ketcher-core';

import 'ketcher-react/dist/index.css';

import { getStructServiceProvider } from './utils';
import {
  getHiddenButtonsConfig,
  isMacromoleculesEditorDisabled,
  getDisabledFunctionalityConfig,
} from './utils/editorUrlConfig';
import { safePostMessage } from './utils/safePostMessage';

const App = () => {
  const hiddenButtonsConfig = getHiddenButtonsConfig();
  const disableMacromoleculesEditor = isMacromoleculesEditorDisabled();
  const disabledFunctionalityConfig = getDisabledFunctionalityConfig();

  const [structServiceProvider, setStructServiceProvider] =
    useState<StructServiceProvider>();
  useEffect(() => {
    void (async () => {
      setStructServiceProvider(await getStructServiceProvider());
    })();
  }, []);

  if (!structServiceProvider) {
    return <div>Loading...</div>;
  }

  return (
    <StrictMode>
      <Editor
        errorHandler={() => {}}
        buttons={hiddenButtonsConfig}
        disableMacromoleculesEditor={disableMacromoleculesEditor}
        disabledFunctionality={disabledFunctionalityConfig}
        staticResourcesUrl={process.env.PUBLIC_URL}
        structServiceProvider={structServiceProvider}
        onInit={(ketcher: Ketcher) => {
          globalThis.window.ketcher = ketcher;
          safePostMessage({
            eventType: 'init',
          });
          globalThis.scrollTo(0, 0);
        }}
      />
    </StrictMode>
  );
};

export default App;
