'use client';

import type { CSSProperties } from 'react';
import type { CalendarEvent } from '@/types';
import { formatEventTime, getEventPhase, getMarketSession } from '@/lib/calendar';
import { visibleCalendarDays, compactEventTitle } from '@/lib/calendar-layout';
import { getEventPriority } from '@/lib/event-priority';
import { getResearchImportance } from '@/lib/importance-level';
import { groupCalendarCells } from '@/lib/calendar-cell-groups';
import { corporateSessionLabel } from '@/lib/corporate-events';
import { indexMembershipCompactLabel } from '@/lib/index-membership';
import type { EventUpdateInfo } from '@/lib/event-updates';
import NewCircleBadge from './new-circle-badge';

type Props = {
  month: string;
  selectedDate: string;
  today: string;
  week?: boolean;
  timezone?: string;
  selectedEventId?: string;
  getDayEvents: (date: string) => CalendarEvent[];
  getEventUpdate?: (event: CalendarEvent) => EventUpdateInfo | null;
  onSelectDate: (date: string) => void;
  onOpenEvent: (event: CalendarEvent, date: string) => void;
  onMore: (date: string) => void;
};

const FOCUS_SET = new Set(['ANT', 'SPCX', 'TSLA']);

function shortTime(event: CalendarEvent, timezone: string): string {
  if (event.indexChange) return '收盘生效';
  if (event.time) {
    try {
      const full = formatEventTime(event.date, event.time, timezone);
      const cleaned = timezone === 'America/New_York' ? full.replace(/^\d{2}\/\d{2}\s*/, '') : full;
      return cleaned.replace(/\s*ET$/i, '');
    } catch {
      return '';
    }
  }
  if (event.corporate) {
    const label = corporateSessionLabel(event);
    if (label.includes('盘后')) return '盘后';
    if (label.includes('盘前') || label.includes('晨间')) return '盘前';
    return '';
  }
  return '';
}

function cleanCalendarChipTitle(rawTitle: string, ticker: string): string {
  let text = rawTitle;
  if (ticker) {
    text = text
      .replace(new RegExp(`^${ticker}\\s*(?:\\([^)]+\\))?\\s*(?:·\\s*)?`, 'i'), '')
      .replace(/^8-K\s*·\s*/i, '')
      .replace(/^高管真金白银增持\s*·\s*/, '高管增持 · ');
  }
  text = text
    .replace(/^美国/, '')
    .replace(/^众议院\s*·\s*/, '众院 · ')
    .replace(/^参议院\s*·\s*/, '参院 · ')
    .replace(/^FAA\/FCC 商业航天\s*·\s*/, '航天监管 · ')
    .replace(/^NHTSA 自动驾驶(?:征询截止)?\s*·\s*/, '智驾法规 · ')
    .trim();
  return text || rawTitle;
}

export default function MonthCalendar({
  month,
  selectedDate,
  today,
  week,
  timezone = 'America/New_York',
  selectedEventId,
  getDayEvents,
  getEventUpdate,
  onSelectDate,
  onOpenEvent,
  onMore,
}: Props) {
  const days = visibleCalendarDays(month, selectedDate, week);
  const visibleCount = week ? 8 : 4;

  return (
    <section className={`ft-calendar ${week ? 'is-week-view' : ''}`} aria-label={`${month.slice(0, 7)}${week ? '周历' : '月历'}`}>
      <div className="ft-weekdays" aria-hidden="true">
        {['周日 SUN', '周一 MON', '周二 TUE', '周三 WED', '周四 THU', '周五 FRI', '周六 SAT'].map((name, index) => (
          <span key={name} className={index === 0 || index === 6 ? 'is-weekend' : ''}>
            {name}
          </span>
        ))}
      </div>

      <div className="ft-month-grid" style={{ '--week-count': days.length / 7 } as CSSProperties}>
        {days.map((day, index) => {
          const market = getMarketSession(day);
          const events = getDayEvents(day);
          const groups = groupCalendarCells(events);
          const weekend = index % 7 === 0 || index % 7 === 6;
          const outside = day.slice(0, 7) !== month.slice(0, 7);
          const isPast = day < today;
          const isToday = day === today;
          const isSelected = day === selectedDate;
          const remaining = groups.length - visibleCount;
          const hiddenUpdate =
            remaining > 0 && getEventUpdate
              ? groups
                  .slice(visibleCount)
                  .flatMap(g => g.members)
                  .map(m => getEventUpdate(m))
                  .find(Boolean) || null
              : null;

          return (
            <article
              key={day}
              className={[
                'ft-day',
                outside ? 'is-outside' : '',
                weekend ? 'is-weekend' : '',
                isPast ? 'is-past' : 'is-future',
                isToday ? 'is-today' : '',
                isSelected ? 'is-selected' : '',
              ]
                .filter(Boolean)
                .join(' ')}
              onClick={() => onSelectDate(day)}
            >
              <header className="ft-day-head">
                <button
                  type="button"
                  className="ft-day-num"
                  aria-label={`${day}，${events.length}个事件`}
                  aria-current={isToday ? 'date' : undefined}
                  aria-pressed={isSelected}
                  onClick={e => {
                    e.stopPropagation();
                    onSelectDate(day);
                  }}
                >
                  <span>{Number(day.slice(-2))}</span>
                  {isToday && <em>今日</em>}
                </button>

                {market.holiday && !weekend ? (
                  <span className="ft-market-badge holiday">{market.holiday}</span>
                ) : market.earlyClose ? (
                  <span className="ft-market-badge early">13:00 提前收盘</span>
                ) : remaining > 0 ? (
                  <button
                    type="button"
                    className="ft-more-pill"
                    aria-label={`${day}查看全部${events.length}个事件`}
                    onClick={e => {
                      e.stopPropagation();
                      onMore(day);
                    }}
                  >
                    +{remaining} 项
                    {hiddenUpdate && <NewCircleBadge info={hiddenUpdate} compact />}
                  </button>
                ) : null}
              </header>

              <div className="ft-day-events">
                {groups.slice(0, visibleCount).map(({ event, members }) => {
                  const priority = getEventPriority(event, today);
                  const importance = getResearchImportance(event, today);
                  const phase = getEventPhase(event, day);
                  const isWindow = event.date !== day;
                  const grouped = members.length > 1;
                  const isInsider = event.ruleId === 'catalyst-insider';
                  const isSeasonal = Boolean(
                    event.ruleId?.startsWith('seasonal-') ||
                      event.id.startsWith('seasonal-seven-') ||
                      event.id.startsWith('yearend-tax-') ||
                      event.id.startsWith('fund-tax-window-') ||
                      event.id.startsWith('pension-rebalance-')
                  );
                  const seasonalBadge = isSeasonal
                    ? event.ruleId === 'seasonal-desk-return' ||
                      event.ruleId === 'seasonal-holiday-flow' ||
                      event.ruleId === 'seasonal-summer-doldrums'
                      ? '主力'
                      : event.ruleId?.startsWith('seasonal-buyback')
                      ? '回购'
                      : '季节'
                    : '';
                  const primarySymbol = isSeasonal
                    ? ''
                    : event.symbols.find(s => FOCUS_SET.has(s)) ||
                      (event.category === 'corporate' ? event.symbols[0] || '' : '');
                  const isFocusTicker = primarySymbol ? FOCUS_SET.has(primarySymbol) : false;
                  const updateInfo = getEventUpdate
                    ? members.map(m => getEventUpdate(m)).find(Boolean) || getEventUpdate(event)
                    : null;

                  const rawTitle = grouped
                    ? event.title.replace(/财报公布|财报材料|财报电话会与指引|财报电话会与消费指引|财报电话会/g, '财报 / 电话会')
                    : event.title;
                  const baseCompact = event.indexChange
                    ? indexMembershipCompactLabel(event)
                    : event.corporate
                    ? compactEventTitle(rawTitle.split(' · ')[0])
                    : isSeasonal
                    ? rawTitle.replace(/^华尔街/, '')
                    : rawTitle;
                  const displayTitle = cleanCalendarChipTitle(baseCompact, primarySymbol);
                  const timeLabel = isWindow ? '观察窗' : shortTime(event, timezone);
                  const activeChip = members.some(m => selectedEventId === m.id);

                  const toneClass = isInsider
                    ? 'tone-insider'
                    : isSeasonal
                    ? 'tone-seasonal'
                    : importance.stars >= 5
                    ? 'tone-s5'
                    : importance.stars === 4
                    ? 'tone-s4'
                    : importance.stars === 3
                    ? 'tone-s3'
                    : 'tone-s2';

                  return (
                    <button
                      key={event.id}
                      type="button"
                      className={[
                        'ft-chip',
                        toneClass,
                        `cat-${event.category}`,
                        isSeasonal ? 'is-seasonal' : '',
                        isFocusTicker ? 'is-focus-stock' : '',
                        isWindow ? 'is-window' : '',
                        updateInfo ? 'is-updated' : '',
                        activeChip ? 'is-selected' : '',
                      ]
                        .filter(Boolean)
                        .join(' ')}
                      title={`${rawTitle}${updateInfo ? ` · 【${updateInfo.tooltip}】` : ''}${timeLabel ? ` · ${timeLabel}` : ''} · ${importance.stars}星 (${importance.label}) · ${priority.label}`}
                      aria-label={`${rawTitle}${updateInfo ? '，有新更新' : ''}，${day}，${importance.stars}星`}
                      onClick={e => {
                        e.stopPropagation();
                        onOpenEvent(event, day);
                      }}
                    >
                      <span className="ft-chip-row">
                        {isInsider && <b className="ft-chip-tag insider">增持</b>}
                        {seasonalBadge && <b className="ft-chip-tag seasonal">{seasonalBadge}</b>}
                        {primarySymbol && (
                          <b className={`ft-chip-symbol ${isFocusTicker ? 'focus' : ''}`}>
                            {primarySymbol}
                          </b>
                        )}
                        <span className="ft-chip-title">
                          {isWindow ? `${phase === 'before' ? '前瞻: ' : '复核: '}` : ''}
                          {displayTitle}
                        </span>
                        {updateInfo && <NewCircleBadge info={updateInfo} compact />}
                        {timeLabel && <time className="ft-chip-time">{timeLabel}</time>}
                        {importance.stars >= 4 && (
                          <span className={`ft-chip-star s${importance.stars}`}>
                            {importance.stars}★
                          </span>
                        )}
                      </span>
                    </button>
                  );
                })}
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}
