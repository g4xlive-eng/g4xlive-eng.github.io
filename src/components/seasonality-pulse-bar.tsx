'use client';

import { ArrowRight, CalendarDays, Compass, Sparkles, Users } from 'lucide-react';
import type { CalendarEvent } from '@/types';
import {
  generateSeasonalityEvents,
  getSeasonalContext,
  MONTH_SEASONALITY_PROFILES,
  type SeasonalCalendarEvent,
} from '@/lib/seasonality-events';
import { resolveEventUpdate, type EventUpdateInfo, type UpdatableEventLike } from '@/lib/event-updates';
import ImportanceStars from './importance-stars';
import NewCircleBadge from './new-circle-badge';

export function SeasonalityPulseBar({
  today,
  viewedMonth,
  isSeasonalityFilterActive,
  updateIndex,
  onOpenEvent,
  onToggleSeasonalityFilter,
  onOpenAtlas,
}: {
  today: string;
  viewedMonth: string;
  isSeasonalityFilterActive: boolean;
  updateIndex?: Map<string, EventUpdateInfo>;
  onOpenEvent: (event: CalendarEvent, date?: string) => void;
  onToggleSeasonalityFilter: () => void;
  onOpenAtlas: () => void;
}) {
  const ctx = getSeasonalContext(today, viewedMonth);
  const { activeRegime, nextDeskMilestone, daysToNextMilestone, viewedMonthProfile } = ctx;
  const activeUpdate = activeRegime
    ? resolveEventUpdate(activeRegime as UpdatableEventLike, today, updateIndex)
    : null;
  const nextUpdate = nextDeskMilestone
    ? resolveEventUpdate(nextDeskMilestone as UpdatableEventLike, today, updateIndex)
    : null;

  return (
    <section className="ft-seasonal-bar" aria-label="美股季节性与主力席位脉搏">
      <div className="ft-seasonal-row">
        {activeRegime && (
          <button
            type="button"
            className="ft-seasonal-segment current"
            onClick={() => onOpenEvent(activeRegime, activeRegime.date)}
            title={`点击查看当前季节性窗口详情：${activeRegime.title}`}
          >
            <span className="ft-seasonal-kicker current">
              <Compass size={13} />
              当前季节特征
            </span>
            <strong>{activeRegime.title}</strong>
            {activeUpdate && <NewCircleBadge info={activeUpdate} compact />}
          </button>
        )}

        {nextDeskMilestone && (
          <button
            type="button"
            className="ft-seasonal-segment next"
            onClick={() => onOpenEvent(nextDeskMilestone, nextDeskMilestone.date)}
            title={`点击直达 ${nextDeskMilestone.date}：${nextDeskMilestone.title}`}
          >
            <span className="ft-seasonal-kicker next">
              <Users size={13} />
              下一主力节点
              {daysToNextMilestone !== null && daysToNextMilestone >= 0 ? ` · ${daysToNextMilestone}交易日后` : ''}
            </span>
            <time>{nextDeskMilestone.date}</time>
            <strong>{nextDeskMilestone.title}</strong>
            {nextUpdate && <NewCircleBadge info={nextUpdate} compact />}
            <span className="ft-seasonal-star">{nextDeskMilestone.importance || 4}★</span>
            <ArrowRight size={13} />
          </button>
        )}

        <div className="ft-seasonal-actions">
          <span className="ft-seasonal-month-hint" title={viewedMonthProfile.summary}>
            <b>{viewedMonthProfile.month}月底色：</b>
            {viewedMonthProfile.deskState}
          </span>
          <button
            type="button"
            className={`ft-seasonal-btn ${isSeasonalityFilterActive ? 'is-active' : ''}`}
            aria-pressed={isSeasonalityFilterActive}
            onClick={onToggleSeasonalityFilter}
          >
            {isSeasonalityFilterActive ? '已筛季节主力' : '只看季节主力'}
          </button>
          <button type="button" className="ft-seasonal-btn atlas" onClick={onOpenAtlas}>
            <Sparkles size={13} />
            全年季节图谱
          </button>
        </div>
      </div>
    </section>
  );
}

export function SeasonalityAtlasPanel({
  year,
  today,
  updateIndex,
  onChangeYear,
  onOpenEvent,
}: {
  year: number;
  today: string;
  updateIndex?: Map<string, EventUpdateInfo>;
  onChangeYear: (year: number) => void;
  onOpenEvent: (event: CalendarEvent) => void;
}) {
  const targetYear = year >= 2025 && year <= 2030 ? year : 2027;
  const events = generateSeasonalityEvents(targetYear);
  const eventsByMonth = new Map<number, SeasonalCalendarEvent[]>();
  for (const ev of events) {
    const m = Number(ev.date.slice(5, 7));
    eventsByMonth.set(m, [...(eventsByMonth.get(m) || []), ev]);
  }

  return (
    <section className="sa-panel" aria-labelledby="sa-heading">
      <header className="sa-header">
        <div>
          <span className="eyebrow">INSTITUTIONAL FLOW &amp; SEASONALITY ATLAS</span>
          <h1 id="sa-heading">美股全年季节性特征与主力资金节律图谱（{targetYear}）</h1>
          <p>
            系统化追踪华尔街主力交易会员放假与返场（如 1 月初新年开局与 9 月劳动节后返场）、季度财报前企业股票回购静默/解禁、税务流动性抽水及税损回补窗口。所有节点均按 NYSE 实际交易日推算，点击任意条目可直接定位到事件日历。
          </p>
        </div>
        <div className="sa-year-tabs" role="group" aria-label="选择年份">
          {[2026, 2027, 2028].map(y => (
            <button
              key={y}
              type="button"
              className={targetYear === y ? 'is-active' : ''}
              onClick={() => onChangeYear(y)}
            >
              {y} 年
            </button>
          ))}
        </div>
      </header>

      <div className="sa-months-grid">
        {MONTH_SEASONALITY_PROFILES.map(profile => {
          const monthItems = eventsByMonth.get(profile.month) || [];
          const isCurrentMonth =
            Number(today.slice(0, 4)) === targetYear && Number(today.slice(5, 7)) === profile.month;
          return (
            <article
              key={profile.month}
              className={`sa-month-card ${isCurrentMonth ? 'is-current-month' : ''}`}
            >
              <header className="sa-month-head">
                <div>
                  <span className="sa-month-num">{String(profile.month).padStart(2, '0')}月</span>
                  <h2>{profile.name}</h2>
                </div>
                <span className="sa-desk-badge">{profile.deskState}</span>
              </header>
              <p className="sa-month-summary">{profile.summary}</p>
              <p className="sa-month-risk">
                <strong>风险与验证边界：</strong>
                {profile.keyRisk}
              </p>

              {monthItems.length > 0 && (
                <div className="sa-month-events">
                  {monthItems.map(ev => {
                    const up = resolveEventUpdate(ev as UpdatableEventLike, today, updateIndex);
                    return (
                      <button
                        key={ev.id}
                        type="button"
                        className="sa-event-btn"
                        onClick={() => onOpenEvent(ev)}
                      >
                        <div className="sa-event-top">
                          <span className={`sa-tag tag-${ev.seasonalTag || '季节特征'}`}>
                            {ev.seasonalTag || '季节特征'}
                          </span>
                          <time>
                            <CalendarDays size={13} />
                            {ev.date}
                            {ev.time ? ` ${ev.time} ET` : ''}
                          </time>
                          <ImportanceStars stars={ev.importance || 4} compact />
                        </div>
                        <div className="sa-event-title">
                          <strong>
                            {ev.title}
                            {up && <> <NewCircleBadge info={up} compact /></>}
                          </strong>
                          <span className="sa-jump">
                            在日历查看 <ArrowRight size={13} />
                          </span>
                        </div>
                        <small>
                          观察窗口：{ev.stages.during.start} — {ev.stages.during.end}
                        </small>
                      </button>
                    );
                  })}
                </div>
              )}
            </article>
          );
        })}
      </div>
    </section>
  );
}
