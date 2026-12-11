import type { CalendarEvent } from '../types';
import { addCalendarDays, eventDateTime, previousTradingDay, nextTradingDay } from './calendar';

export type ActivePhase = 'before' | 'during' | 'after';
export type AssetRelation = 'direct' | 'broad' | 'none';
export interface PhaseWindow {
  event: CalendarEvent;
  phase: ActivePhase;
  /** The visible portion of the window inside the requested inclusive range. */
  start: string;
  end: string;
  /** Original, untrimmed window endpoints. */
  windowStart: string;
  windowEnd: string;
}
const phases: ActivePhase[] = ['before', 'during', 'after'];
const phaseNames: Record<ActivePhase, string> = { before: 'T−N 提前观察', during: 'T₀ 事件执行', after: 'T+N 事后验证' };
const certaintyNames = { official: '官方日程', calculated: '规则推算', inferred: '研究假设', user: '手动录入' };
function isDate(date: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(date) && Number.isFinite(Date.parse(`${date}T00:00:00Z`)) && new Date(`${date}T00:00:00Z`).toISOString().slice(0, 10) === date;
}
function assertRange(start: string, end: string): void {
  if (!isDate(start) || !isDate(end) || start > end) throw new RangeError('日期范围无效。');
}
export function phaseWindows(event: CalendarEvent, start: string, end: string): PhaseWindow[] {
  assertRange(start, end);
  return phases.flatMap(phase => {
    const window = event.stages[phase];
    if (window.start > end || window.end < start) return [];
    return [{ event, phase, start: window.start < start ? start : window.start, end: window.end > end ? end : window.end, windowStart: window.start, windowEnd: window.end }];
  });
}
export function intersectsEvent(event: CalendarEvent, start: string, end: string): boolean {
  return phaseWindows(event, start, end).length > 0;
}

/** Tags are relevance hints, not observed capital flows. Broad calendar events
 * remain broad even when their symbols include the selected index or ETF. */
export function getAssetRelation(event: CalendarEvent, symbol: string): AssetRelation {
  const selected = symbol.trim().toUpperCase();
  if (!selected) return 'none';
  const exact = event.symbols.some(item => item.toUpperCase() === selected);
  // A confirmed membership notice binds its named additions/deletions directly.
  // Benchmark tags remain broad; unrelated companies do not inherit membership.
  if (event.category === 'institutional' && event.indexChange) {
    const members = [...event.indexChange.additions, ...event.indexChange.deletions];
    if (members.some(member => member.ticker.toUpperCase() === selected)) return 'direct';
    return exact ? 'broad' : 'none';
  }
  if (event.category === 'custom' || event.category === 'corporate') return exact ? 'direct' : 'none';
  if (event.category === 'macro' || event.category === 'institutional') return 'broad';
  if (event.category === 'derivatives') return 'broad';
  return exact ? 'direct' : 'none';
}

export interface CalendarExportOptions {
  start: string;
  end: string;
  mode: 'anchors' | 'stages' | 'all';
  /** Relative to each node's DTSTART. Omit to export without an alarm. */
  alarmMinutes?: number;
}
const escapeIcsText = (text: string) => text.replace(/\\/g, '\\\\').replace(/\r\n|\r|\n/g, '\\n').replace(/;/g, '\\;').replace(/,/g, '\\,');
const compactDate = (date: string) => date.replace(/-/g, '');
const utcStamp = (instant: Date) => instant.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
export function foldIcsLines(lines: string[]): string {
  const encoder = new TextEncoder();
  return lines.map(line => {
    let result = '', length = 0;
    for (const character of line) {
      const bytes = encoder.encode(character).length;
      if (length + bytes > 75) { result += '\r\n '; length = 1; }
      result += character;
      length += bytes;
    }
    return result;
  }).join('\r\n') + '\r\n';
}
export function eventsToICS(events: readonly CalendarEvent[], options: CalendarExportOptions): string {
  const { start, end, mode, alarmMinutes } = options;
  assertRange(start, end);
  if (!['anchors', 'stages', 'all'].includes(mode)) throw new RangeError('导出类型无效。');
  if (alarmMinutes !== undefined && (!Number.isInteger(alarmMinutes) || alarmMinutes < 0 || alarmMinutes > 10_080)) throw new RangeError('提醒提前量应为0至10080之间的整数分钟。');
  const stamp = utcStamp(new Date());
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//ICMF//Research Calendar//ZH', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', 'X-WR-CALNAME:ICMF 机构周期研究日历'];
  const seen = new Set<string>();
  function append(event: CalendarEvent, phase: ActivePhase, anchor: boolean) {
    const window = event.stages[phase];
    const uid = `${encodeURIComponent(event.id)}-${anchor ? 'anchor' : `phase-${phase}`}@icmf.local`;
    if (seen.has(uid)) return;
    seen.add(uid);
    const title = anchor ? event.title : `${phaseNames[phase]} · ${event.title}`;
    const description = `${certaintyNames[event.certainty]}。${event.description}\n${phaseNames[phase]}：${window.start} 至 ${window.end}\n${window.description}\n${window.checks.map(text => `□ ${text}`).join('\n')}\n来源：${event.source.name}${event.source.url ? ` ${event.source.url}` : ''}\n日程与观察条件不代表买卖指令。`;
    lines.push('BEGIN:VEVENT', `UID:${uid}`, `DTSTAMP:${stamp}`);
    const timed = event.time && (anchor || phase === 'during' && window.start === window.end && window.start === event.date);
    if (timed) {
      lines.push(`DTSTART:${utcStamp(eventDateTime(event.date, event.time!))}`);
    } else {
      const first = anchor ? event.date : window.start;
      const last = anchor ? event.date : window.end;
      lines.push(`DTSTART;VALUE=DATE:${compactDate(first)}`, `DTEND;VALUE=DATE:${compactDate(addCalendarDays(last, 1))}`);
    }
    lines.push(`SUMMARY:${escapeIcsText(title)}`, `DESCRIPTION:${escapeIcsText(description)}`, 'TRANSP:TRANSPARENT');
    if (/^https:\/\/[^\r\n]+$/.test(event.source.url)) lines.push(`URL:${event.source.url}`);
    if (alarmMinutes !== undefined) lines.push('BEGIN:VALARM', `TRIGGER:${alarmMinutes ? `-PT${alarmMinutes}M` : 'PT0M'}`, 'ACTION:DISPLAY', `DESCRIPTION:${escapeIcsText(title)}`, 'END:VALARM');
    lines.push('END:VEVENT');
  }
  for (const event of events) {
    const anchorVisible = event.date >= start && event.date <= end;
    if ((mode === 'anchors' || mode === 'all') && anchorVisible) append(event, 'during', true);
    if (mode !== 'anchors') for (const window of phaseWindows(event, start, end)) {
      const duplicateAnchor = mode === 'all' && window.phase === 'during' && anchorVisible && window.windowStart === event.date && window.windowEnd === event.date;
      if (!duplicateAnchor) append(event, window.phase, false);
    }
  }
  lines.push('END:VCALENDAR');
  return foldIcsLines(lines);
}

export interface ResearchReminder {
  id: string;
  eventId: string;
  event: CalendarEvent;
  kind: 'stage' | 'event-soon' | 'review';
  phase: ActivePhase;
  triggerDate: string;
  title: string;
  description: string;
}
export interface ReminderSettings {
  /** Catch up only recent nodes; stable IDs allow the caller to deduplicate. */
  lookbackDays?: number;
  includeLowImpact?: boolean;
  reviewedIds?: readonly string[];
}
export function deriveReminders(events: readonly CalendarEvent[], today: string, settings: ReminderSettings = {}): ResearchReminder[] {
  assertRange(today, today);
  const lookbackDays = settings.lookbackDays ?? 3;
  if (!Number.isInteger(lookbackDays) || lookbackDays < 0 || lookbackDays > 90) throw new RangeError('提醒追补范围应为0至90天。');
  const oldest = addCalendarDays(today, -lookbackDays);
  const reviewed = new Set(settings.reviewedIds || []);
  const result = new Map<string, ResearchReminder>();
  function add(event: CalendarEvent, phase: ActivePhase, kind: ResearchReminder['kind'], triggerDate: string, title: string, description: string) {
    if (triggerDate < oldest || triggerDate > today) return;
    const id = `${event.id}:${kind}:${phase}:${triggerDate}`;
    if (!result.has(id)) result.set(id, { id, eventId: event.id, event, kind, phase, triggerDate, title, description });
  }
  for (const event of events) {
    if (event.impact === 'low' && !settings.includeLowImpact) continue;
    for (const phase of phases) {
      const window = event.stages[phase];
      add(event, phase, 'stage', window.start, `进入${phaseNames[phase]} · ${event.title}`, `${window.start}—${window.end}。${window.description} 此为日历节点，不代表盘面条件已触发。`);
    }
    add(event, 'before', 'event-soon', previousTradingDay(event.date), `事件前一交易日提醒 · ${event.title}`, `事件日 ${event.date}${event.time ? ` ${event.time} ET` : ''}。请再次核对官方日程与观察条件。`);
    if (!reviewed.has(event.id)) add(event, 'after', 'review', nextTradingDay(event.stages.after.end), `待复盘 · ${event.title}`, `事后观察窗口已于 ${event.stages.after.end} 结束。请记录证据、结果及假设是否失效。`);
  }
  return [...result.values()].sort((a, b) => b.triggerDate.localeCompare(a.triggerDate) || a.event.date.localeCompare(b.event.date) || a.id.localeCompare(b.id));
}
