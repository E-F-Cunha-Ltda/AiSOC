import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LocaleProvider } from '@/components/i18n/LocaleProvider';
import { AlertDetailView } from './AlertDetailView';
import { ExplainDrawer } from './ExplainDrawer';
import { CreateCaseModal } from './CreateCaseModal';

const api = vi.hoisted(() => ({
  getAlert: vi.fn(),
  updateAlert: vi.fn(),
  explain: vi.fn(),
  explainStream: vi.fn(),
  createCase: vi.fn(),
  investigate: vi.fn(),
  submitOverride: vi.fn(),
  applyRedisposition: vi.fn(),
}));

vi.mock('@/lib/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/api')>();
  return {
    ...actual,
    alertsApi: {
      ...actual.alertsApi,
      get: api.getAlert,
      update: api.updateAlert,
      explain: api.explain,
    },
    agentsApi: { ...actual.agentsApi, explainStream: api.explainStream },
    casesApi: {
      ...actual.casesApi,
      create: api.createCase,
      investigate: api.investigate,
    },
    feedbackApi: {
      submitOverride: api.submitOverride,
      applyRedisposition: api.applyRedisposition,
    },
    computeRedispositionToken: vi.fn(async () => 'fixture-token'),
  };
});

vi.mock('swr', () => ({
  default: (key: unknown) =>
    Array.isArray(key) && key[0] === 'alert'
      ? {
          data: {
            id: 'locale-alert',
            title: 'Alerta de teste',
            description: 'Descrição do alerta',
            severity: 'low',
            status: 'investigating',
            source: 'sentinela-url-monitor',
            tenantId: 'fixture',
            riskScore: 88,
            disposition: 'benign',
            aiScore: 0.88,
            triageGroundedness: 1,
            createdAt: '2026-12-30T20:16:15Z',
            updatedAt: '2026-12-30T20:16:15Z',
            tags: [],
            iocs: [],
            rawEvent: { marker: 'raw-fixture' },
          },
          mutate: vi.fn(),
        }
      : {},
}));

vi.mock('react-hot-toast', () => ({
  default: { success: vi.fn(), error: vi.fn() },
}));
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn() }),
}));
vi.mock('@/components/copilot/ContextualActions', () => ({
  ContextualActions: () => null,
}));

const alert = {
  id: 'locale-alert',
  title: 'Alerta de teste',
  description: 'Descrição do alerta',
  severity: 'low' as const,
  status: 'investigating' as const,
  source: 'sentinela-url-monitor',
  tenantId: 'fixture',
  riskScore: 88,
  disposition: 'benign' as const,
  aiScore: 0.88,
  triageGroundedness: 1,
  createdAt: '2026-12-30T20:16:15Z',
  updatedAt: '2026-12-30T20:16:15Z',
  tags: [],
  iocs: [],
  rawEvent: { marker: 'raw-fixture' },
};

function renderInPortuguese(node: ReactNode) {
  return render(<LocaleProvider>{node}</LocaleProvider>);
}

beforeEach(() => {
  window.localStorage.setItem('aisoc-locale', 'pt');
  vi.clearAllMocks();
  api.explain.mockResolvedValue({
    summary: 'Resumo de teste',
    mitre_techniques: [],
    contributing_events: [{ label: 'severity', value: 'low', annotation: '' }],
    suggested_actions: [],
    rule_lineage: {
      confidence: 'low',
      match_method: 'none',
      rule_id: null,
      rule_name: null,
    },
    historical_fp_rate: {
      fp_rate: 0,
      false_positives: 0,
      sample_size: 2,
      scope: 'category',
      lookback_days: 90,
      notes: 'Amostra de teste',
    },
    llm_used: true,
    llm_source: 'fixture',
    generated_at: '2026-12-30T20:16:15Z',
  });
});

afterEach(() => {
  cleanup();
  window.localStorage.clear();
});

describe('Sentinel alert screens follow the login locale', () => {
  it('renders the alert detail and Explain drawer in Portuguese', async () => {
    renderInPortuguese(<AlertDetailView alertId={alert.id} />);

    expect(await screen.findByRole('button', { name: 'Visão geral' })).toBeVisible();
    expect(screen.getByRole('button', { name: 'Linha do tempo' })).toBeVisible();
    expect(screen.getByRole('button', { name: 'Bruto' })).toBeVisible();
    expect(screen.getByText('Pontuação de risco:')).toBeVisible();
    expect(screen.getAllByText('Em investigação').length).toBeGreaterThan(0);
    expect(screen.getByRole('button', { name: 'Criar caso' })).toBeVisible();
    expect(screen.getByText('Investigação com IA')).toBeVisible();
    expect(screen.getByText('Triagem automatizada')).toBeVisible();
    expect(screen.getByText('Veredito e feedback')).toBeVisible();
    expect(screen.getByText('A IA acertou?')).toBeVisible();
    expect(screen.getByText('Benigno')).toBeVisible();
    expect(screen.getByText(/Sua correção é gravada/)).toBeVisible();
    expect(screen.getByRole('button', { name: 'Registrar correção' })).toBeVisible();
    expect(screen.getByRole('button', { name: 'Iniciar investigação com IA' })).toBeVisible();

    fireEvent.click(screen.getByRole('button', { name: 'Explicar' }));

    const drawer = await screen.findByRole('dialog', { name: 'Explicar alerta' });
    expect(await screen.findByText('O que aconteceu')).toBeVisible();
    expect(screen.getByText('Regra de detecção')).toBeVisible();
    expect(
      screen.getByText(/Nenhuma regra correspondente pôde ser identificada/),
    ).toBeVisible();
    expect(screen.getByText('Taxa histórica de falsos positivos')).toBeVisible();
    expect(screen.getByText('Evidências principais')).toBeVisible();
    expect(screen.getByText('Concluído')).toBeVisible();
    expect(screen.getByText('Estruturado')).toBeVisible();
    expect(screen.getByText(/Resumo gerado por LLM/)).toBeVisible();
    expect(drawer).toBeVisible();
  });

  it('renders the promote-to-case modal in Portuguese', async () => {
    renderInPortuguese(<CreateCaseModal open onClose={vi.fn()} alert={alert} />);

    expect(await screen.findByText('Promover alerta para caso')).toBeVisible();
    expect(screen.getByRole('button', { name: 'Criar novo caso' })).toBeVisible();
    expect(screen.getByRole('button', { name: 'Adicionar a caso existente' })).toBeVisible();
    expect(screen.getByLabelText('Título')).toBeVisible();
    expect(screen.getByText('Descrição', { exact: false })).toBeVisible();
    expect(screen.getByText('(opcional)')).toBeVisible();
    expect(
      screen.getByPlaceholderText('Por que este alerta está sendo promovido?'),
    ).toBeVisible();
    expect(screen.getByLabelText('Severidade')).toBeVisible();
    expect(screen.getByRole('button', { name: 'Cancelar' })).toBeVisible();
    expect(screen.getByRole('button', { name: 'Criar caso' })).toBeVisible();
  });

  it('keeps English as the fallback when the console locale is en', async () => {
    window.localStorage.setItem('aisoc-locale', 'en');
    renderInPortuguese(<ExplainDrawer open onClose={vi.fn()} alert={alert} />);

    expect(await screen.findByText('What happened')).toBeVisible();
    expect(screen.getByRole('dialog', { name: 'Explain alert' })).toBeVisible();
    await waitFor(() => expect(screen.getByText('Key evidence')).toBeVisible());
  });
});
