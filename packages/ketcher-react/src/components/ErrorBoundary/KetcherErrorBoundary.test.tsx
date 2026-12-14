import { vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { KetcherLogger } from 'ketcher-core';
import i18n from 'src/i18n/i18n';
import { KetcherErrorBoundary } from './KetcherErrorBoundary';

const Thrower = (): JSX.Element => {
  throw new Error('render failed');
};

describe('KetcherErrorBoundary', () => {
  beforeEach(() => {
    // React logs caught render errors to the console; keep test output clean.
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.spyOn(KetcherLogger, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('renders children when nothing throws', () => {
    render(
      <KetcherErrorBoundary scope="test">
        <span>content</span>
      </KetcherErrorBoundary>,
    );

    expect(screen.getByText('content')).toBeInTheDocument();
  });

  it('shows the translated fallback after a render error', () => {
    render(
      <KetcherErrorBoundary scope="test">
        <Thrower />
      </KetcherErrorBoundary>,
    );

    expect(screen.getByRole('alert')).toBeInTheDocument();
    expect(
      screen.getByText(i18n.t('components:errorBoundary.title')),
    ).toBeInTheDocument();
    expect(screen.getByText('The editor stopped working')).toBeInTheDocument();
  });

  it('calls onError once with the error message and logs it', () => {
    const onError = vi.fn();

    render(
      <KetcherErrorBoundary scope="test" onError={onError}>
        <Thrower />
      </KetcherErrorBoundary>,
    );

    expect(onError).toHaveBeenCalledTimes(1);
    expect(onError).toHaveBeenCalledWith('render failed');
    expect(KetcherLogger.error).toHaveBeenCalledWith(
      'KetcherErrorBoundary::test',
      expect.any(Error),
    );
  });

  it('works without an onError handler', () => {
    expect(() =>
      render(
        <KetcherErrorBoundary scope="test">
          <Thrower />
        </KetcherErrorBoundary>,
      ),
    ).not.toThrow();
    expect(screen.getByTestId('ketcher-error-fallback')).toBeInTheDocument();
  });

  it('still renders the fallback when onError throws', () => {
    const onError = vi.fn(() => {
      throw new Error('handler failed');
    });

    render(
      <KetcherErrorBoundary scope="test" onError={onError}>
        <Thrower />
      </KetcherErrorBoundary>,
    );

    expect(screen.getByTestId('ketcher-error-fallback')).toBeInTheDocument();
    expect(KetcherLogger.error).toHaveBeenCalledWith(
      'KetcherErrorBoundary::test::onError',
      expect.any(Error),
    );
  });

  it('renders a custom fallback, including null', () => {
    const { container } = render(
      <KetcherErrorBoundary scope="test" fallback={null}>
        <Thrower />
      </KetcherErrorBoundary>,
    );

    expect(container).toBeEmptyDOMElement();
  });

  it('runs onCaught after onError, also when onError throws', () => {
    const calls: string[] = [];
    const onError = vi.fn(() => {
      calls.push('onError');
      throw new Error('host handler failed');
    });
    const onCaught = vi.fn(() => calls.push('onCaught'));

    render(
      <KetcherErrorBoundary scope="test" onError={onError} onCaught={onCaught}>
        <Thrower />
      </KetcherErrorBoundary>,
    );

    expect(calls).toEqual(['onError', 'onCaught']);
    expect(KetcherLogger.error).toHaveBeenCalledWith(
      'KetcherErrorBoundary::test::onError',
      expect.any(Error),
    );
  });

  it('logs an onCaught that throws and still renders the fallback', () => {
    const onCaught = vi.fn(() => {
      throw new Error('recovery failed');
    });

    render(
      <KetcherErrorBoundary scope="test" onCaught={onCaught}>
        <Thrower />
      </KetcherErrorBoundary>,
    );

    expect(screen.getByRole('alert')).toBeInTheDocument();
    expect(KetcherLogger.error).toHaveBeenCalledWith(
      'KetcherErrorBoundary::test::onCaught',
      expect.any(Error),
    );
  });

  it('renders its children again when a reset key changes', () => {
    const MaybeThrower = ({ fail }: { fail: boolean }) => {
      if (fail) throw new Error('render failed');
      return <span>recovered</span>;
    };

    const { rerender } = render(
      <KetcherErrorBoundary scope="test" resetKeys={[1]}>
        <MaybeThrower fail />
      </KetcherErrorBoundary>,
    );
    expect(screen.getByRole('alert')).toBeInTheDocument();

    // Same key: the boundary keeps its fallback even though the child is fine.
    rerender(
      <KetcherErrorBoundary scope="test" resetKeys={[1]}>
        <MaybeThrower fail={false} />
      </KetcherErrorBoundary>,
    );
    expect(screen.getByRole('alert')).toBeInTheDocument();

    rerender(
      <KetcherErrorBoundary scope="test" resetKeys={[2]}>
        <MaybeThrower fail={false} />
      </KetcherErrorBoundary>,
    );
    expect(screen.getByText('recovered')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });
});
