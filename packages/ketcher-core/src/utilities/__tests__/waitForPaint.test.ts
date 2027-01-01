import { vi } from 'vitest';
import { waitForPaint } from '../waitForPaint';

describe('waitForPaint', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['requestAnimationFrame', 'setTimeout'] });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('resolves only after an animation frame and a timer queued from it', async () => {
    const resolved = vi.fn();
    void waitForPaint().then(resolved);

    await Promise.resolve();
    expect(resolved).not.toHaveBeenCalled();

    // The frame callback runs, but the timer it queued has not fired yet.
    vi.advanceTimersToNextFrame();
    await Promise.resolve();
    expect(resolved).not.toHaveBeenCalled();

    await vi.runAllTimersAsync();
    expect(resolved).toHaveBeenCalledTimes(1);
  });
});
