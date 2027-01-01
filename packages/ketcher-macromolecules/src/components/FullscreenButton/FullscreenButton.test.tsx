import { vi } from 'vitest';

import { fireEvent, render, screen } from '@testing-library/react';

import { FullscreenButton } from '.';

vi.mock('ketcher-react', () => ({
  IconButton: ({
    onClick,
    iconName,
    title,
    testId,
  }: {
    onClick: () => void;
    iconName: string;
    title?: string;
    testId: string;
  }) => (
    <button
      data-icon-name={iconName}
      data-testid={testId}
      title={title}
      onClick={onClick}
    />
  ),
}));

describe('FullscreenButton component', () => {
  const mockExitFullscreen = vi.fn();
  const mockRequestFullscreen = vi.fn();
  let fullscreenElement: Element | null = null;

  beforeEach(() => {
    fullscreenElement = null;

    Object.defineProperty(document, 'fullscreenElement', {
      configurable: true,
      get: () => fullscreenElement,
    });

    Object.defineProperty(document, 'exitFullscreen', {
      configurable: true,
      value: mockExitFullscreen,
    });

    Object.defineProperty(document.documentElement, 'requestFullscreen', {
      configurable: true,
      value: mockRequestFullscreen,
    });
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  it('should request fullscreen for the whole page, as F11 does (#13063)', () => {
    render(<FullscreenButton />);

    fireEvent.click(screen.getByTestId('fullscreen-mode-button'));

    expect(mockRequestFullscreen).toHaveBeenCalledTimes(1);
    expect(mockRequestFullscreen.mock.contexts[0]).toBe(
      document.documentElement,
    );
  });

  it('should show the Fullscreen mode tooltip (#4170)', () => {
    render(<FullscreenButton />);

    expect(screen.getByTestId('fullscreen-mode-button')).toHaveAttribute(
      'title',
      'buttons.fullscreen',
    );
  });

  it('should sync button state with document fullscreen changes', () => {
    render(<FullscreenButton />);

    const button = screen.getByTestId('fullscreen-mode-button');

    expect(button).toHaveAttribute('data-icon-name', 'fullscreen-enter');

    fullscreenElement = document.createElement('div');
    fireEvent(document, new Event('fullscreenchange'));

    expect(button).toHaveAttribute('data-icon-name', 'fullscreen-exit');
  });

  it('should exit fullscreen when document is already in fullscreen mode', () => {
    render(<FullscreenButton />);

    fullscreenElement = document.createElement('div');
    fireEvent(document, new Event('fullscreenchange'));
    fireEvent.click(screen.getByTestId('fullscreen-mode-button'));

    expect(mockExitFullscreen).toHaveBeenCalledTimes(1);
    expect(mockRequestFullscreen).not.toHaveBeenCalled();
  });
});
