import { Ketcher } from 'ketcher-core';

declare global {
  var ketcher: Window['ketcher'];

  interface Window {
    ketcher: Ketcher;
    isPolymerEditorTurnedOn: boolean;
    _ketcher_isAutozoomDisabled?: boolean;
  }
}
