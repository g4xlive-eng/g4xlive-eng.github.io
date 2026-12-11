import type { CalendarEvent } from '../types';

export interface CalendarCellGroup<T extends CalendarEvent = CalendarEvent> {
  event: T;
  members: T[];
}
/** Compact financial release/call nodes only; retain every source event elsewhere. */
export function groupCalendarCells<T extends CalendarEvent>(events: T[]): CalendarCellGroup<T>[] {
  const groups: CalendarCellGroup<T>[] = [];
  const financial = new Map<string, CalendarCellGroup<T>>();
  for (const event of events) {
    const info = event.corporate;
    const key = info?.groupId && (info.kind === 'earnings' || info.kind === 'call') ? `${event.date}:${info.groupId}` : undefined;
    if (!key) { groups.push({ event, members: [event] }); continue; }
    const previous = financial.get(key);
    if (previous) {
      previous.members.push(event);
      if (event.corporate?.kind === 'earnings' && previous.event.corporate?.kind === 'call') previous.event = event;
    } else {
      const group = { event, members: [event] };
      financial.set(key, group);
      groups.push(group);
    }
  }
  return groups;
}

