import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { describe, expect, it, vi } from 'vitest';

const sourceCandidates = [
  path.resolve(process.cwd(), 'public/sw.js'),
  path.resolve(process.cwd(), 'apps/web/public/sw.js'),
];
const source = readFileSync(
  sourceCandidates.find((candidate) => existsSync(candidate)) ?? sourceCandidates[0],
  'utf8',
);

type FetchHandler = (event: {
  request: { method: string; mode: string; url: string };
  respondWith: (response: Promise<Response>) => void;
}) => void;

function loadWorker(scope = 'https://aisoc.test/responder') {
  let fetchHandler: FetchHandler | undefined;
  const caches = {
    open: vi.fn(),
    match: vi.fn().mockResolvedValue(undefined),
    keys: vi.fn().mockResolvedValue([]),
    delete: vi.fn(),
  };
  const fetchMock = vi.fn();
  const self = {
    addEventListener: (type: string, handler: FetchHandler) => {
      if (type === 'fetch') fetchHandler = handler;
    },
    location: new URL(scope),
    registration: { scope },
    skipWaiting: vi.fn().mockResolvedValue(undefined),
    clients: { matchAll: vi.fn().mockResolvedValue([]), claim: vi.fn() },
  };

  vm.runInNewContext(
    source,
    {
      self,
      caches,
      fetch: fetchMock,
      URL,
      Response,
      console,
      Promise,
      Set,
      Map,
      JSON,
      Date,
      setTimeout,
      clearTimeout,
    },
    { filename: 'public/sw.js' },
  );

  if (!fetchHandler) throw new Error('sw.js did not register a fetch handler');
  return { fetchHandler, caches, fetch: fetchMock };
}

function dispatchNavigation(
  worker: ReturnType<typeof loadWorker>,
  url: string,
) {
  let response: Promise<Response> | undefined;
  let intercepted = false;
  worker.fetchHandler({
    request: { method: 'GET', mode: 'navigate', url },
    respondWith: (value: Promise<Response>) => {
      intercepted = true;
      response = value;
    },
  });
  return { intercepted, response };
}

describe('AiSOC service worker navigation scope', () => {
  it('does not intercept a navigation outside /responder (the embedded alert)', () => {
    const worker = loadWorker('https://aisoc.test/responder');

    const { intercepted } = dispatchNavigation(
      worker,
      'https://aisoc.test/alerts/9ade51fc-0b02-421f-a2a2-ba4bb8eb3711',
    );

    expect(intercepted).toBe(false);
  });

  it('serves the responder offline fallback only on in-scope responder pages', async () => {
    const worker = loadWorker('https://aisoc.test/responder');
    worker.fetch.mockRejectedValue(new TypeError('network down'));

    const { intercepted, response } = dispatchNavigation(
      worker,
      'https://aisoc.test/responder/cases/1',
    );

    expect(intercepted).toBe(true);
    const result = await response!;
    expect(result.status).toBe(503);
    expect(await result.text()).toContain('AiSOC is offline.');
  });

  it('serves the network response when the responder page is online', async () => {
    const worker = loadWorker('https://aisoc.test/responder');
    worker.fetch.mockResolvedValue(
      new Response('<html>ok</html>', { status: 200 }),
    );

    const { response } = dispatchNavigation(
      worker,
      'https://aisoc.test/responder',
    );

    const result = await response!;
    expect(result.status).toBe(200);
    expect(await result.text()).toContain('ok');
  });
});
