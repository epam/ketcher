import { Middleware } from '@reduxjs/toolkit';
import { closeErrorTooltip, openErrorTooltip } from './modalSlice';

const TOAST_DURATION_MS = 6000;

export const toastMiddleware: Middleware = (store) => {
  const timeoutIds = new Map<string, ReturnType<typeof setTimeout>>();

  return (next) => (action) => {
    const result = next(action);

    if (openErrorTooltip.match(action)) {
      const text = action.payload;
      const previousTimeoutId = timeoutIds.get(text);

      if (previousTimeoutId !== undefined) {
        clearTimeout(previousTimeoutId);
      }

      const timeoutId = setTimeout(() => {
        if (timeoutIds.get(text) !== timeoutId) {
          return;
        }

        timeoutIds.delete(text);
        store.dispatch(closeErrorTooltip(text));
      }, TOAST_DURATION_MS);

      timeoutIds.set(text, timeoutId);
    }

    if (closeErrorTooltip.match(action)) {
      const text = action.payload;

      if (text) {
        const timeoutId = timeoutIds.get(text);

        if (timeoutId !== undefined) {
          clearTimeout(timeoutId);
          timeoutIds.delete(text);
        }
      } else {
        timeoutIds.forEach(clearTimeout);
        timeoutIds.clear();
      }
    }

    return result;
  };
};
