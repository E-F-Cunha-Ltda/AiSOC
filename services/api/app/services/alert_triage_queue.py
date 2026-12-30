"""Queue a directly submitted alert for auto-triage.

``POST /api/v1/alerts/submit`` writes the alert straight to Postgres and
deliberately bypasses the Kafka detect/correlate/fuse pipeline.  That is what
makes the direct-write path fast, but it also means the alert never reaches
``aisoc.alerts.fused`` — the topic the auto-triage worker consumes.

When a submitter asks for triage (``auto_triage=true``), this module records
the same fused-alert envelope the worker expects in the existing
``fusion_alert_outbox`` table, inside the submit transaction.  The fusion
relay claims and publishes that row.  The marker
``triage_requested_by=alerts_submit`` tells the relay that there is no inline
fusion retry to wait for, so the row is immediately claimable instead of
sitting behind the retry grace period.

No verdict, score or MITRE technique is invented here.  The queue only asks
the existing auto-triage workflow to look at the alert; what it writes is
still the worker's own output and remains subject to its grounding and
closure gates.
"""

from __future__ import annotations

import json
from datetime import UTC, datetime
from typing import Any

from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.models.alert import Alert

#: Marker read by ``services/fusion/app/services/alert_outbox.py``.
TRIAGE_REQUESTED_BY = "alerts_submit"

_ENQUEUE_SQL = text(
    """
    INSERT INTO fusion_alert_outbox
        (tenant_id, alert_id, topic, dedupe_key, payload, attempts, last_error)
    VALUES
        (
            CAST(:tenant_id AS uuid),
            CAST(:alert_id AS uuid),
            :topic,
            :dedupe_key,
            CAST(:payload AS jsonb),
            0,
            NULL
        )
    ON CONFLICT (tenant_id, alert_id) DO UPDATE
       SET topic = EXCLUDED.topic,
           dedupe_key = EXCLUDED.dedupe_key,
           payload = EXCLUDED.payload,
           attempts = 0,
           last_error = NULL,
           claimed_until = NULL,
           last_attempt_at = NULL,
           created_at = now()
    """
)


def _isoformat(value: datetime | None) -> str | None:
    return value.isoformat() if value is not None else None


def build_submitted_alert_envelope(alert: Alert) -> dict[str, Any]:
    """Build the fused-alert-shaped message consumed by the triage worker.

    The worker reads ``alert`` and ``alert_row_id`` through ``build_state``.
    The rest of the fields mirror ``RawAlert``/``FusedAlert`` so the message
    stays readable to the other consumers of ``aisoc.alerts.fused`` and no
    later schema mapping has to guess where a submitted alert came from.
    """

    alert_id = str(alert.id)
    tenant_id = str(alert.tenant_id)
    raw_event = alert.raw_event if isinstance(alert.raw_event, dict) else {}
    hosts = [str(host) for host in (alert.affected_hosts or []) if host]
    users = [str(user) for user in (alert.affected_users or []) if user]
    ips = [str(ip) for ip in (alert.affected_ips or []) if ip]
    source = alert.connector_type or str(raw_event.get("connector_type") or "").strip() or "manual"

    return {
        "id": alert_id,
        "tenant_id": tenant_id,
        "alert_row_id": alert_id,
        "fusion_decision": "new_alert",
        "persist_outcome": "inserted",
        "triage_requested_by": TRIAGE_REQUESTED_BY,
        # Submitted alerts are triaged for context only.  The URL monitor
        # owns their lifecycle, so a benign/FP verdict must not auto-resolve
        # the row (which would make the next scan create it again).
        "triage_only": True,
        "alert": {
            "id": alert_id,
            "tenant_id": tenant_id,
            "source": source,
            "title": alert.title,
            "description": alert.description or "",
            "severity": alert.severity,
            "status": alert.status,
            "src_ip": ips[0] if ips else None,
            "hostname": hosts[0] if hosts else None,
            "username": users[0] if users else None,
            "mitre_tactics": list(alert.mitre_tactics or []),
            "mitre_techniques": list(alert.mitre_techniques or []),
            "raw_event": raw_event,
            "tags": list(alert.tags or []),
            "connector_id": str(alert.connector_id) if alert.connector_id is not None else None,
            "connector_type": alert.connector_type,
            "source_event_ids": list(alert.source_event_ids or []),
            "rule_id": alert.rule_id,
            "rule_name": alert.rule_name,
            "created_at": _isoformat(alert.created_at),
            "event_time": _isoformat(alert.event_time),
        },
        "confidence_label": alert.confidence_label,
        "confidence_score": (float(alert.confidence) / 100.0 if isinstance(alert.confidence, (int, float)) else None),
        "confidence_rationale": list(alert.confidence_rationale or []),
        "narrative": alert.narrative,
        "fused_at": datetime.now(UTC).isoformat(),
    }


async def enqueue_submitted_alert_triage(db: AsyncSession, alert: Alert) -> None:
    """Record the triage notification in the submit transaction."""

    envelope = build_submitted_alert_envelope(alert)
    await db.execute(
        _ENQUEUE_SQL,
        {
            "tenant_id": str(alert.tenant_id),
            "alert_id": str(alert.id),
            "topic": settings.KAFKA_TOPIC_ALERTS_FUSED,
            "dedupe_key": str(alert.id),
            "payload": json.dumps(envelope, default=str, separators=(",", ":")),
        },
    )
