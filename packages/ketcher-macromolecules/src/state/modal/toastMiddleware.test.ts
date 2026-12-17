import { vi } from 'vitest';
import { configureAppStore } from 'state/store';
import {
  closeErrorTooltip,
  openErrorTooltip,
  selectErrorTooltips,
} from './modalSlice';

describe('toastMiddleware', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('closes a toast after 6 seconds', () => {
    const store = configureAppStore();

    store.dispatch(openErrorTooltip('error'));
    vi.advanceTimersByTime(5999);
    expect(selectErrorTooltips(store.getState())).toEqual(['error']);

    vi.advanceTimersByTime(1);
    expect(selectErrorTooltips(store.getState())).toEqual([]);
  });

  it.each([
    ['one toast is closed', closeErrorTooltip('error')],
    ['all toasts are closed', closeErrorTooltip()],
  ])('gives a reopened toast its full 6 seconds after %s', (_, closeAction) => {
    const store = configureAppStore();

    store.dispatch(openErrorTooltip('error'));
    vi.advanceTimersByTime(1000);
    store.dispatch(closeAction);
    vi.advanceTimersByTime(4000);
    store.dispatch(openErrorTooltip('error'));

    vi.advanceTimersByTime(5999);
    expect(selectErrorTooltips(store.getState())).toEqual(['error']);

    vi.advanceTimersByTime(1);
    expect(selectErrorTooltips(store.getState())).toEqual([]);
  });

  it('gives a reopened toast its full 6 seconds after repeated errors', () => {
    const store = configureAppStore();

    store.dispatch(openErrorTooltip('error'));
    vi.advanceTimersByTime(3000);
    store.dispatch(openErrorTooltip('error'));
    vi.advanceTimersByTime(3000);
    expect(selectErrorTooltips(store.getState())).toEqual([]);

    store.dispatch(openErrorTooltip('error'));
    vi.advanceTimersByTime(5999);
    expect(selectErrorTooltips(store.getState())).toEqual(['error']);
  });
});
