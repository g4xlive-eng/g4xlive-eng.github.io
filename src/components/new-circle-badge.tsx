'use client';

import type { EventUpdateInfo } from '@/lib/event-updates';

export default function NewCircleBadge({
  info,
  compact = false,
  showDetail = false,
}: {
  info: EventUpdateInfo | null | undefined;
  compact?: boolean;
  showDetail?: boolean;
}) {
  if (!info) return null;
  return (
    <span className="ft-new-badge-wrap" title={info.tooltip}>
      <span
        className={`ft-new-circle ${compact ? 'is-compact' : ''} kind-${info.kind}`}
        aria-label={`有更新：${info.tooltip}`}
      >
        新
      </span>
      {showDetail && (
        <em className="ft-new-detail-label">
          {info.label} · {info.dateET.slice(5)}
        </em>
      )}
    </span>
  );
}
