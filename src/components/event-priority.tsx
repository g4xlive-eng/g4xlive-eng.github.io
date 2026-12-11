import type { CalendarEvent } from '@/types';
import { getEventPriority } from '@/lib/event-priority';
import ImportanceStars from './importance-stars';

export { getEventPriority } from '@/lib/event-priority';

export function EventPriority({ event, referenceDate, compact = false }: { event: CalendarEvent; referenceDate: string; compact?: boolean }) {
  const value = getEventPriority(event, referenceDate);
  const tone = value.urgency >= 90 ? 'urgent' : value.urgency >= 65 ? 'near' : value.urgency > 0 ? 'planned' : 'review';
  return <div className={`event-priority ${compact ? 'is-compact' : ''}`} title={value.reason}>
    <div className="priority-topline">
      <div className="star-rating" aria-label={`研究重要性${value.stars}星，满分5星，不代表收益概率`}>
        <span className="priority-field-label">重要性</span>
        <ImportanceStars stars={value.stars} compact={compact} />
      </div>
      <span className={`urgency-label ${tone}`}>{value.label}</span>
    </div>
    <div className="urgency-row">
      <span className="priority-field-label">时间紧迫度</span>
      <div className={`urgency-track ${tone}`} role="progressbar" aria-label={`${value.label}，时间紧迫度，仅表示时间临近，不是风险概率`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={value.urgency} aria-valuetext={`${value.urgency}/100，仅为时间临近分档`}><span style={{ width: `${value.urgency}%` }} /></div>
      <strong className="urgency-value">{value.urgency}<span>/100</span></strong>
    </div>
    {!compact && <p className="priority-definition">星级为研究重要性；进度条为时间临近程度，均不代表涨跌概率。</p>}
  </div>;
}
