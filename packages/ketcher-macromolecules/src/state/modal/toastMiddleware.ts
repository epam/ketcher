import { Middleware } from '@reduxjs/toolkit';
import { closeErrorTooltip, openErrorTooltip } from './modalSlice';

const TOAST_DURATION_MS = 6000;

export const toastMiddleware: Middleware = (store) => {
  const timers = new Map<string, ReturnType<typeof setTimeout>>();

  const clearTimer = (text: string) => {
    clearTimeout(timers.get(text));
    timers.delete(text);
  };

  return (next) => (action) => {
    const result = next(action);

    if (openErrorTooltip.match(action) && !timers.has(action.payload)) {
      const text = action.payload;
      timers.set(
        text,
        setTimeout(() => {
          store.dispatch(closeErrorTooltip(text));
        }, TOAST_DURATION_MS),
      );
    }

    if (closeErrorTooltip.match(action)) {
      const closedTexts = action.payload
        ? [action.payload]
        : [...timers.keys()];
      closedTexts.forEach(clearTimer);
    }

    return result;
  };
};
