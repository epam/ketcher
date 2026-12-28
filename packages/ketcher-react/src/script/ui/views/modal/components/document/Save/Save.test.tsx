import { vi } from 'vitest';

import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import Save from '.';
import { renderSaveDialog, renderWithMockContext } from './Save.test.utils';

describe('Save Dialog should be rendered correctly', () => {
  it('should render opened file format dropdown when the closed dropdown is clicked', async () => {
    const view = renderWithMockContext(
      <Save onOk={vi.fn()} onCancel={vi.fn()} />,
    );

    await userEvent.click(screen.getByText('MDL Molfile V2000'));
    await screen.findByText('MDL Molfile V3000');

    expect(view).toMatchSnapshot();
  });
});

describe('Save Dialog default format', () => {
  const molfileError = new Error(
    'molfile saver: Unknown cannot be written in MDL Molfile format.',
  );

  it('opens on MDL Molfile V2000 when the structure can be written in it', async () => {
    const convert = vi.fn().mockResolvedValue({ struct: 'MOLFILE' });
    const { errorHandler } = renderSaveDialog(
      <Save onOk={vi.fn()} onCancel={vi.fn()} />,
      { convert },
    );

    await screen.findByDisplayValue('MOLFILE');

    expect(screen.getByText('MDL Molfile V2000')).toBeInTheDocument();
    expect(convert).toHaveBeenCalledTimes(1);
    expect(errorHandler).not.toHaveBeenCalled();
  });

  it('opens on KET without an error when the structure cannot be written as a molfile', async () => {
    const convert = vi.fn().mockRejectedValue(molfileError);
    const { errorHandler } = renderSaveDialog(
      <Save onOk={vi.fn()} onCancel={vi.fn()} />,
      { convert },
    );

    await screen.findByText('Ket Format');

    expect(
      screen.getByTestId<HTMLTextAreaElement>('preview-area').value,
    ).toContain('"ket_version"');
    expect(screen.getByTestId('save-button')).toBeEnabled();
    expect(errorHandler).not.toHaveBeenCalled();
  });

  it('shows the error when the user picks the molfile format after the fallback', async () => {
    const convert = vi.fn().mockRejectedValue(molfileError);
    const { errorHandler } = renderSaveDialog(
      <Save onOk={vi.fn()} onCancel={vi.fn()} />,
      { convert },
    );
    await screen.findByText('Ket Format');

    await userEvent.click(screen.getByText('Ket Format'));
    await userEvent.click(await screen.findByText('MDL Molfile V2000'));

    await waitFor(() =>
      expect(errorHandler).toHaveBeenCalledWith(
        expect.stringContaining(molfileError.message),
      ),
    );
  });
});
