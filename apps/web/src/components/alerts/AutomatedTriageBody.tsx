'use client';

import type { Alert } from '@/lib/api';
import { useLocale } from '@/components/i18n/LocaleProvider';

/**
 * The verdict the auto-triage worker wrote onto the alert row.
 *
 * Rendered verbatim. The `LLM auto-triage verdict:` prefix is how a reader
 * tells the model's own text from the deterministic fallback's, and
 * groundedness is "not assessed" rather than 0 when no score exists.
 */
export function AutomatedTriageBody({ alert }: { alert: Alert }) {
  const { t } = useLocale();
  const verdict = alert.disposition ?? null;
  const rationale = (alert.aiSummary ?? '').trim();
  const hasRun = Boolean(verdict || rationale || typeof alert.aiScore === 'number');

  if (!hasRun) {
    return (
      <p className="text-xs text-gray-500">
        {t('alerts.triage.notTriaged')}
      </p>
    );
  }

  const rawVerdict: string | null = verdict;
  const verdictLabel = (() => {
    switch (rawVerdict) {
      case 'true_positive':
        return t('alerts.verdict.truePositive').toLowerCase();
      case 'false_positive':
        return t('alerts.verdict.falsePositive').toLowerCase();
      case 'benign':
        return t('alerts.verdict.benign').toLowerCase();
      case 'escalate':
        return t('alerts.verdict.escalate').toLowerCase();
      default:
        return rawVerdict ? rawVerdict.replace(/_/g, ' ') : null;
    }
  })();

  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2 flex-wrap">
        {verdict && (
          <span className="text-xs px-2 py-0.5 rounded border border-gray-700 bg-gray-800/60 text-gray-200">
            {verdictLabel}
          </span>
        )}
        {typeof alert.aiScore === 'number' && (
          <span className="text-xs text-gray-400">
            {t('alerts.triage.confidence', { score: Math.round(alert.aiScore * 100) })}
          </span>
        )}
        <span className="text-xs text-gray-500">
          {t('alerts.triage.groundedness', {
            value:
              typeof alert.triageGroundedness === 'number'
                ? `${Math.round(alert.triageGroundedness * 100)}%`
                : t('alerts.triage.notAssessed'),
          })}
        </span>
      </div>
      {rationale && (
        <p className="text-xs text-gray-300 leading-relaxed whitespace-pre-wrap">{rationale}</p>
      )}
      {alert.triageUngrounded && alert.triageUngrounded.length > 0 && (
        <p className="text-xs text-amber-400">
          {t('alerts.triage.ungrounded', { items: alert.triageUngrounded.join(', ') })}
        </p>
      )}
    </div>
  );
}
