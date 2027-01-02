import { configureStore } from '@reduxjs/toolkit';
import {
  closeErrorTooltip,
  modalReducer,
  openErrorTooltip,
} from './modalSlice';
import { toastMiddleware } from './toastMiddleware';

const createStore = () =>
  configureStore({
    reducer: modalReducer,
    middleware: (getDefaultMiddleware) =>
      getDefaultMiddleware().concat(toastMiddleware),
  });

describe('toastMiddleware', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('does not let a manually closed toast timer close a reopened toast', () => {
    const store = createStore();
    const text = 'Unable to establish a bond';

    store.dispatch(openErrorTooltip(text));
    vi.advanceTimersByTime(1000);
    store.dispatch(closeErrorTooltip(text));
    store.dispatch(openErrorTooltip(text));

    vi.advanceTimersByTime(5000);
    expect(store.getState().errorTooltips).toEqual([text]);

    vi.advanceTimersByTime(1000);
    expect(store.getState().errorTooltips).toEqual([]);
  });

  it('closes only the toast associated with an expired timer', () => {
    const store = createStore();

    store.dispatch(openErrorTooltip('First error'));
    vi.advanceTimersByTime(1000);
    store.dispatch(openErrorTooltip('Second error'));

    vi.advanceTimersByTime(5000);
    expect(store.getState().errorTooltips).toEqual(['Second error']);

    vi.advanceTimersByTime(1000);
    expect(store.getState().errorTooltips).toEqual([]);
  });
});
