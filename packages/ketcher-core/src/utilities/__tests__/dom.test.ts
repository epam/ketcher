import { vi } from 'vitest';
import {
  guardForMacromoleculesEditor,
  guardForMicromoleculesEditor,
} from '../dom';

describe('guardForMacromoleculesEditor', () => {
  const originalValue = globalThis.isPolymerEditorTurnedOn;

  afterEach(() => {
    globalThis.isPolymerEditorTurnedOn = originalValue;
  });

  it('calls the handler when the macromolecules editor is active', () => {
    globalThis.isPolymerEditorTurnedOn = true;
    const handler = vi.fn();
    const guarded = guardForMacromoleculesEditor(handler);

    guarded('arg1', 'arg2');

    expect(handler).toHaveBeenCalledTimes(1);
    expect(handler).toHaveBeenCalledWith('arg1', 'arg2');
  });

  it('does not call the handler when the macromolecules editor is inactive', () => {
    globalThis.isPolymerEditorTurnedOn = false;
    const handler = vi.fn();
    const guarded = guardForMacromoleculesEditor(handler);

    guarded('arg1');

    expect(handler).not.toHaveBeenCalled();
  });

  it('returns the handler return value when active', () => {
    globalThis.isPolymerEditorTurnedOn = true;
    const handler = vi.fn().mockReturnValue('result');
    const guarded = guardForMacromoleculesEditor(handler);

    const result = guarded();

    expect(result).toBe('result');
  });

  it('returns undefined when inactive', () => {
    globalThis.isPolymerEditorTurnedOn = false;
    const handler = vi.fn().mockReturnValue('result');
    const guarded = guardForMacromoleculesEditor(handler);

    const result = guarded();

    expect(result).toBeUndefined();
  });
});

describe('guardForMicromoleculesEditor', () => {
  const originalValue = globalThis.isPolymerEditorTurnedOn;

  afterEach(() => {
    globalThis.isPolymerEditorTurnedOn = originalValue;
  });

  it('calls the handler when the micromolecules editor is active', () => {
    globalThis.isPolymerEditorTurnedOn = false;
    const handler = vi.fn();
    const guarded = guardForMicromoleculesEditor(handler);

    guarded('arg1', 'arg2');

    expect(handler).toHaveBeenCalledTimes(1);
    expect(handler).toHaveBeenCalledWith('arg1', 'arg2');
  });

  it('does not call the handler when the micromolecules editor is inactive', () => {
    globalThis.isPolymerEditorTurnedOn = true;
    const handler = vi.fn();
    const guarded = guardForMicromoleculesEditor(handler);

    guarded('arg1');

    expect(handler).not.toHaveBeenCalled();
  });

  it('returns the handler return value when active', () => {
    globalThis.isPolymerEditorTurnedOn = false;
    const handler = vi.fn().mockReturnValue('result');
    const guarded = guardForMicromoleculesEditor(handler);

    const result = guarded();

    expect(result).toBe('result');
  });

  it('returns undefined when inactive', () => {
    globalThis.isPolymerEditorTurnedOn = true;
    const handler = vi.fn().mockReturnValue('result');
    const guarded = guardForMicromoleculesEditor(handler);

    const result = guarded();

    expect(result).toBeUndefined();
  });
});
