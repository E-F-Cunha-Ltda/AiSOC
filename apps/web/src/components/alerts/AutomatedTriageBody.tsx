'use client';

import type { Alert } from '@/lib/api';

/**
 * The verdict the auto-triage worker wrote onto the alert row.
 *
 * Rendered verbatim. The `LLM auto-triage verdict:` prefix is how a reader
 * tells the model's own text from the deterministic fallback's, and
 * groundedness is "not assessed" rather than 0 when no score exists.
 */
export function AutomatedTriageBody({ alert }: { alert: Alert }) {
  const verdict = alert.disposition ?? null;
  const rationale = (alert.aiSummary ?? '').trim();
  const hasRun = Boolean(verdict || rationale || typeof alert.aiScore === 'number');

  if (!hasRun) {
    return (
      <p className="text-xs text-gray-500">
        Not triaged yet. Queued alerts are picked up by the triage agent; if this stays empty,
        check the agents service.
      </p>
    );
  }

  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2 flex-wrap">
        {verdict && (
          <span className="text-xs px-2 py-0.5 rounded border border-gray-700 bg-gray-800/60 text-gray-200">
            {verdict.replace(/_/g, ' ')}
          </span>
        )}
        {typeof alert.aiScore === 'number' && (
          <span className="text-xs text-gray-400">
            confidence {Math.round(alert.aiScore * 100)}/100
          </span>
        )}
        <span className="text-xs text-gray-500">
          groundedness{' '}
          {typeof alert.triageGroundedness === 'number'
            ? `${Math.round(alert.triageGroundedness * 100)}%`
            : 'not assessed'}
        </span>
      </div>
      {rationale && (
        <p className="text-xs text-gray-300 leading-relaxed whitespace-pre-wrap">{rationale}</p>
      )}
      {alert.triageUngrounded && alert.triageUngrounded.length > 0 && (
        <p className="text-xs text-amber-400">
          Cited but not present in the evidence: {alert.triageUngrounded.join(', ')}
        </p>
      )}
    </div>
  );
}
