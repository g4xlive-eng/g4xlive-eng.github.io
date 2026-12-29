import { addCalendarDays } from './calendar';
import type { ScheduleChange } from './official-sync';

export type EventChangeKind = 'added' | 'updated' | 'rescheduled' | 'cancelled';

export interface CatalystChangeLike {
  eventId: string;
  kind: EventChangeKind;
  at: string;
  oldDate?: string;
  newDate?: string;
}

export interface EventUpdateInfo {
  kind: EventChangeKind;
  label: string;
  at: string;
  dateET: string;
  tooltip: string;
  oldDate?: string;
  newDate?: string;
}

export interface UpdatableEventLike {
  id: string;
  date: string;
  providerEventId?: string;
  ruleId?: string;
  kind?: string;
  updatedAt?: string;
  changeKind?: EventChangeKind;
  verifiedAt?: string;
  previousDate?: string;
}

const KIND_LABELS: Record<EventChangeKind, string> = {
  added: '新收录',
  updated: '新进展',
  rescheduled: '新改期',
  cancelled: '新取消',
};

const etDateFmt = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/New_York',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

export function toEasternDateKey(isoOrDate: string | null | undefined): string | null {
  if (!isoOrDate || typeof isoOrDate !== 'string') return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(isoOrDate)) return isoOrDate;
  const d = new Date(isoOrDate);
  if (!Number.isFinite(d.getTime())) return null;
  return etDateFmt.format(d);
}

function buildTooltip(kind: EventChangeKind, syncDateET: string, oldDate?: string, newDate?: string): string {
  const shortSync = syncDateET.slice(5);
  if (kind === 'rescheduled' && oldDate && newDate && oldDate !== newDate) {
    return `${KIND_LABELS[kind]}：由 ${oldDate} 调整至 ${newDate}（美东 ${shortSync} 同步）`;
  }
  return `${KIND_LABELS[kind]} · 美东 ${shortSync} 云端巡检更新`;
}

export function buildEventUpdateIndex({
  officialChanges = [],
  catalystChanges = [],
  today,
  windowDays = 7,
}: {
  officialChanges?: ScheduleChange[];
  catalystChanges?: CatalystChangeLike[];
  today: string;
  windowDays?: number;
}): Map<string, EventUpdateInfo> {
  const map = new Map<string, EventUpdateInfo>();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(today)) return map;
  const cutoff = addCalendarDays(today, -windowDays);

  const register = (
    key: string,
    kind: EventChangeKind,
    at: string,
    eventDate?: string,
    oldDate?: string,
    newDate?: string
  ) => {
    const syncDateET = toEasternDateKey(at);
    if (!syncDateET || syncDateET < cutoff) return;
    if (eventDate && eventDate < addCalendarDays(today, -21) && kind !== 'rescheduled' && kind !== 'cancelled') {
      return;
    }
    const prev = map.get(key);
    if (prev && prev.at >= at) return;
    map.set(key, {
      kind,
      label: KIND_LABELS[kind] || '新更新',
      at,
      dateET: syncDateET,
      oldDate,
      newDate,
      tooltip: buildTooltip(kind, syncDateET, oldDate, newDate),
    });
  };

  for (const ch of officialChanges) {
    register(ch.eventId, ch.kind, ch.at, ch.newDate, ch.oldDate, ch.newDate);
    register(`official-${ch.eventId}`, ch.kind, ch.at, ch.newDate, ch.oldDate, ch.newDate);
  }
  for (const ch of catalystChanges) {
    register(ch.eventId, ch.kind, ch.at, ch.newDate, ch.oldDate, ch.newDate);
  }

  return map;
}

export function resolveEventUpdate(
  event: UpdatableEventLike | null | undefined,
  today: string,
  updateIndex?: Map<string, EventUpdateInfo>,
  windowDays = 7
): EventUpdateInfo | null {
  if (!event || !/^\d{4}-\d{2}-\d{2}$/.test(today)) return null;
  const cutoff = addCalendarDays(today, -windowDays);
  const minEventDate = addCalendarDays(today, -21);

  if (event.updatedAt) {
    const syncDateET = toEasternDateKey(event.updatedAt);
    const kind: EventChangeKind = event.changeKind || 'updated';
    if (
      syncDateET &&
      syncDateET >= cutoff &&
      (event.date >= minEventDate || kind === 'rescheduled' || kind === 'cancelled')
    ) {
      return {
        kind,
        label: KIND_LABELS[kind] || '新更新',
        at: event.updatedAt,
        dateET: syncDateET,
        oldDate: event.previousDate,
        newDate: event.date,
        tooltip: buildTooltip(kind, syncDateET, event.previousDate, event.date),
      };
    }
  }

  const fromIndex =
    updateIndex?.get(event.id) ||
    (event.providerEventId ? updateIndex?.get(event.providerEventId) : undefined);
  if (fromIndex) {
    if (event.date >= minEventDate || fromIndex.kind === 'rescheduled' || fromIndex.kind === 'cancelled') {
      return fromIndex;
    }
  }

  // Fallback for freshly published SEC / regulatory disclosures within trailing 5 days
  const isCatalyst = Boolean(event.ruleId?.startsWith('catalyst-') || event.kind);
  if (isCatalyst && event.date <= today && event.date >= addCalendarDays(today, -5)) {
    const syncDateET = toEasternDateKey(event.verifiedAt) || event.date;
    return {
      kind: 'added',
      label: '新披露',
      at: event.verifiedAt || event.date,
      dateET: syncDateET,
      newDate: event.date,
      tooltip: `近期新披露 · 事件日 ${event.date}`,
    };
  }

  return null;
}
