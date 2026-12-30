/**
 * The directly submitted alert's triage result and structured alert data must
 * be visible on the detail page, not only in the queue's rail or the raw tab.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';

const swrState = vi.hoisted(() => ({ data: undefined as unknown, isLoading: false }));

vi.mock('swr', () => ({
  __esModule: true,
  default: () => ({
    data: swrState.data,
    error: undefined,
    isLoading: swrState.isLoading,
    mutate: vi.fn(),
  }),
}));

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn(), back: vi.fn() }),
  usePathname: () => '/alerts/a1',
  useSearchParams: () => new URLSearchParams(),
}));

import { alertsApi } from '@/lib/api';
import { AlertDetailView } from './AlertDetailView';

const API_PAYLOAD = {
  id: 'a1',
  tenant_id: 't1',
  title: '[Sentinela] No CAA record restricts certificate issuance - efcunha.com',
  description: 'The registered domain publishes no CAA record.',
  severity: 'low',
  status: 'triaged',
  connector_type: 'sentinela-url-monitor',
  priority: 30,
  category: 'web_hygiene',
  affected_hosts: ['efcunha.com'],
  affected_users: [],
  affected_ips: [],
  tags: ['sentinela-url', 'host:efcunha.com'],
  event_time: '2026-12-30T20:16:00Z',
  first_seen: '2026-12-30T20:16:00Z',
  last_seen: '2026-12-30T20:16:00Z',
  created_at: '2026-12-30T20:16:00Z',
  updated_at: '2026-12-30T20:17:00Z',
  disposition: 'true_positive',
  ai_score: 0.8,
  ai_summary:
    'LLM auto-triage verdict: true_positive · LLM confidence: 0.80 · Rationale: missing CAA record on efcunha.com.',
  triage_groundedness: 0.75,
  triage_ungrounded: [],
};

async function loadAlert(payload: Record<string, unknown>) {
  vi.stubGlobal(
    'fetch',
    vi.fn(
      async () =>
        new Response(JSON.stringify(payload), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
    ),
  );
  try {
    swrState.data = await alertsApi.get('a1');
  } finally {
    vi.unstubAllGlobals();
  }
}

beforeEach(async () => {
  swrState.isLoading = false;
  await loadAlert(API_PAYLOAD);
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('AlertDetailView — directly submitted alert', () => {
  it('renders the auto-triage verdict and real alert fields from the API envelope', () => {
    render(<AlertDetailView alertId="a1" />);

    expect(screen.getByText('Automated triage')).toBeInTheDocument();
    expect(screen.getByText('true positive')).toBeInTheDocument();
    expect(screen.getByText(/confidence 80\/100/)).toBeInTheDocument();
    expect(screen.getByText(/groundedness 75%/)).toBeInTheDocument();
    expect(screen.getByText(/LLM auto-triage verdict: true_positive/)).toBeInTheDocument();
    expect(screen.getByText('web_hygiene')).toBeInTheDocument();
    expect(screen.getByText('efcunha.com')).toBeInTheDocument();
    expect(screen.getByText('Event time')).toBeInTheDocument();
    expect(screen.getByText('First seen')).toBeInTheDocument();
    expect(screen.getByText('Last seen')).toBeInTheDocument();
  });

  it('says it is not triaged yet instead of inventing a verdict', async () => {
    const {
      disposition: _disposition,
      ai_score: _aiScore,
      ai_summary: _aiSummary,
      triage_groundedness: _groundedness,
      ...untriaged
    } = API_PAYLOAD;
    await loadAlert(untriaged);

    render(<AlertDetailView alertId="a1" />);

    expect(screen.getByText(/Not triaged yet/i)).toBeInTheDocument();
    expect(screen.queryByText(/confidence 80\/100/)).toBeNull();
  });
});
