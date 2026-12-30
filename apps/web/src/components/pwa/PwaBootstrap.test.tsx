import { act, render, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  register: vi.fn(),
  cleanup: vi.fn(),
}));

vi.mock('@/lib/pwa', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/pwa')>();
  return {
    ...actual,
    registerServiceWorker: mocks.register,
    cleanupLegacyServiceWorkers: mocks.cleanup,
  };
});

import { PwaBootstrap } from './PwaBootstrap';

describe('PwaBootstrap', () => {
  const originalPath = window.location.pathname;

  beforeEach(() => {
    vi.clearAllMocks();
    mocks.cleanup.mockResolvedValue(undefined);
    mocks.register.mockResolvedValue({ addEventListener: vi.fn() });
    vi.stubEnv('NEXT_PUBLIC_ENABLE_SW_IN_DEV', 'true');
  });

  afterEach(() => {
    window.history.replaceState({}, '', originalPath);
    vi.unstubAllEnvs();
  });

  it('registers the worker only on the Responder route, with /responder scope', async () => {
    window.history.replaceState({}, '', '/responder');
    render(<PwaBootstrap />);

    await waitFor(() => {
      expect(mocks.register).toHaveBeenCalledWith('/sw.js', '/responder');
    });
    expect(mocks.cleanup).toHaveBeenCalledTimes(1);
  });

  it('never registers the worker on the alert detail of the console/embed', async () => {
    window.history.replaceState(
      {},
      '',
      '/alerts/9ade51fc-0b02-421f-a2a2-ba4bb8eb3711',
    );
    render(<PwaBootstrap />);

    await act(async () => {
      await Promise.resolve();
    });

    expect(mocks.cleanup).toHaveBeenCalledWith();
    expect(mocks.register).not.toHaveBeenCalled();
  });

  it('never registers the worker on the desktop console', async () => {
    window.history.replaceState({}, '', '/dashboard');
    render(<PwaBootstrap />);

    await act(async () => {
      await Promise.resolve();
    });

    expect(mocks.register).not.toHaveBeenCalled();
  });
});
