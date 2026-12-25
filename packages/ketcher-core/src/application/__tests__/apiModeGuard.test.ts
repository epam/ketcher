import {
  resetEditorInstance,
  setEditorInstance,
} from '../editor/editorSingleton';
import { assertApiModeAllowed } from '../apiModeGuard';

const ERROR_MESSAGE = 'Only available in the required mode';

describe('assertApiModeAllowed', () => {
  const originalFlag = globalThis.isPolymerEditorTurnedOn;

  afterEach(() => {
    resetEditorInstance();
    globalThis.isPolymerEditorTurnedOn = originalFlag;
  });

  it('passes for macro-only guard when macro mode is active', () => {
    globalThis.isPolymerEditorTurnedOn = true;

    expect(() => assertApiModeAllowed(ERROR_MESSAGE)).not.toThrow();
  });

  it('fails for macro-only guard when macro mode is inactive', () => {
    globalThis.isPolymerEditorTurnedOn = false;

    expect(() => assertApiModeAllowed(ERROR_MESSAGE)).toThrow(ERROR_MESSAGE);
  });

  it('passes for a sequence-only guard when sequence layout mode is active', () => {
    globalThis.isPolymerEditorTurnedOn = true;
    setEditorInstance({
      mode: { modeName: 'sequence-layout-mode' },
    } as never);

    expect(() =>
      assertApiModeAllowed(ERROR_MESSAGE, ['sequence-layout-mode']),
    ).not.toThrow();
  });

  it('fails for a sequence-only guard when snake layout mode is active', () => {
    globalThis.isPolymerEditorTurnedOn = true;
    setEditorInstance({
      mode: { modeName: 'snake-layout-mode' },
    } as never);

    expect(() =>
      assertApiModeAllowed(ERROR_MESSAGE, ['sequence-layout-mode']),
    ).toThrow(ERROR_MESSAGE);
  });

  it('passes for a snake-or-sequence guard in either layout mode', () => {
    globalThis.isPolymerEditorTurnedOn = true;

    setEditorInstance({
      mode: { modeName: 'snake-layout-mode' },
    } as never);
    expect(() =>
      assertApiModeAllowed(ERROR_MESSAGE, [
        'snake-layout-mode',
        'sequence-layout-mode',
      ]),
    ).not.toThrow();

    setEditorInstance({
      mode: { modeName: 'sequence-layout-mode' },
    } as never);
    expect(() =>
      assertApiModeAllowed(ERROR_MESSAGE, [
        'snake-layout-mode',
        'sequence-layout-mode',
      ]),
    ).not.toThrow();
  });

  it('fails for a snake-or-sequence guard when flex layout mode is active', () => {
    globalThis.isPolymerEditorTurnedOn = true;
    setEditorInstance({
      mode: { modeName: 'flex-layout-mode' },
    } as never);

    expect(() =>
      assertApiModeAllowed(ERROR_MESSAGE, [
        'snake-layout-mode',
        'sequence-layout-mode',
      ]),
    ).toThrow(ERROR_MESSAGE);
  });

  it('fails a layout-mode guard when macro mode is inactive, even without an editor instance', () => {
    globalThis.isPolymerEditorTurnedOn = false;

    expect(() =>
      assertApiModeAllowed(ERROR_MESSAGE, ['sequence-layout-mode']),
    ).toThrow(ERROR_MESSAGE);
  });
});
