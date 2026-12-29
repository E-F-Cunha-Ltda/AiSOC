import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('./api', () => ({ responderApi: {} }));

import {
  cleanupLegacyServiceWorkers,
  getResponderServiceWorkerRegistration,
  shouldRegisterServiceWorker,
} from './pwa';

function registration(scope: string, removed = true) {
  return { scope, unregister: vi.fn().mockResolvedValue(removed) };
}

function installBrowser(registrations: ReturnType<typeof registration>[]) {
  const serviceWorker = {
    getRegistrations: vi.fn().mockResolvedValue(registrations),
    getRegistration: vi.fn().mockResolvedValue(registrations[0] ?? null),
  };
  vi.stubGlobal('navigator', { userAgent: 'sw-test', serviceWorker });
  return serviceWorker;
}

function installCaches() {
  const caches = {
    keys: vi
      .fn()
      .mockResolvedValue(['aisoc-shell-v1.0.0', 'aisoc-runtime-v1.0.0', 'unrelated']),
    delete: vi.fn().mockResolvedValue(true),
  };
  vi.stubGlobal('caches', caches);
  return caches;
}

describe('Responder service worker scope', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it.each([
    ['/responder', false, true, false, true],
    ['/responder/cases/abc', false, true, false, true],
    ['/responder', true, true, false, false],
    ['/alerts/9ade51fc-0b02-421f-a2a2-ba4bb8eb3711', false, true, false, false],
    ['/dashboard', false, true, false, false],
    ['/responder', false, false, false, false],
    ['/responder', false, false, true, true],
    ['/', false, true, false, false],
  ])(
    'pathname=%s embedded=%s production=%s enabledInDev=%s -> %s',
    (pathname, embedded, production, enabledInDev, expected) => {
      expect(
        shouldRegisterServiceWorker({
          pathname,
          embedded,
          production,
          enabledInDev,
        }),
      ).toBe(expected);
    },
  );

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('unregisters the legacy root-scope worker and clears its caches, keeping /responder', async () => {
    const root = registration('https://aisoc.test/');
    const responder = registration('https://aisoc.test/responder');
    installBrowser([root, responder]);
    const caches = installCaches();

    await cleanupLegacyServiceWorkers();

    expect(root.unregister).toHaveBeenCalledTimes(1);
    expect(responder.unregister).not.toHaveBeenCalled();
    expect(caches.delete).toHaveBeenCalledWith('aisoc-shell-v1.0.0');
    expect(caches.delete).toHaveBeenCalledWith('aisoc-runtime-v1.0.0');
    expect(caches.delete).not.toHaveBeenCalledWith('unrelated');
  });

  it('keeps the responder registration and cache when there is no legacy worker', async () => {
    const responder = registration('https://aisoc.test/responder');
    installBrowser([responder]);
    const caches = installCaches();

    await cleanupLegacyServiceWorkers();

    expect(responder.unregister).not.toHaveBeenCalled();
    expect(caches.delete).not.toHaveBeenCalled();
  });

  it('clears cached alert payloads when requested without touching responder registration', async () => {
    const responder = registration('https://aisoc.test/responder');
    installBrowser([responder]);
    const caches = installCaches();

    await cleanupLegacyServiceWorkers({ clearCaches: true });

    expect(responder.unregister).not.toHaveBeenCalled();
    expect(caches.delete).toHaveBeenCalledWith('aisoc-runtime-v1.0.0');
  });

  it('removes every worker and cache on the shared embedded origin', async () => {
    const root = registration('https://embed.test/');
    const responder = registration('https://embed.test/responder');
    installBrowser([root, responder]);
    const caches = installCaches();

    await cleanupLegacyServiceWorkers({ clearCaches: true, unregisterAll: true });

    expect(root.unregister).toHaveBeenCalledTimes(1);
    expect(responder.unregister).toHaveBeenCalledTimes(1);
    expect(caches.delete).toHaveBeenCalledWith('aisoc-shell-v1.0.0');
    expect(caches.delete).toHaveBeenCalledWith('aisoc-runtime-v1.0.0');
  });

  it('resolves the responder registration by scope, independent of the current page', async () => {
    const responder = registration('https://aisoc.test/responder');
    const serviceWorker = installBrowser([responder]);

    expect(await getResponderServiceWorkerRegistration()).toBe(responder);
    expect(serviceWorker.getRegistration).toHaveBeenCalledWith('/responder');
  });
});
